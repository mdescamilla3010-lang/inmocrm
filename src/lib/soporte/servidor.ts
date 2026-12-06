import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requerirEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";
import { correoUsuarioSoporte, NOMBRE_USUARIO_SOPORTE } from "./acceso";

type Admin = SupabaseClient<Database>;

/** Nombre de la persona de Capta si la cuenta pertenece al equipo de soporte. */
export async function personaDeSoporte(admin: Admin, authId: string): Promise<string | null> {
  const { data } = await admin.from("equipo_soporte").select("nombre").eq("auth_id", authId).maybeSingle();
  return data?.nombre ?? null;
}

/**
 * Devuelve el correo del usuario de soporte de la inmobiliaria y lo crea la
 * primera vez (cuenta de Auth + fila en usuarios con rol dueño, sin leads).
 */
export async function asegurarUsuarioSoporte(admin: Admin, inmobiliariaId: string): Promise<string> {
  const { data: existente } = await admin
    .from("usuarios")
    .select("email")
    .eq("inmobiliaria_id", inmobiliariaId)
    .eq("es_soporte", true)
    .maybeSingle();
  if (existente) return existente.email;

  const email = correoUsuarioSoporte(inmobiliariaId, requerirEnv("SOPORTE_CORREO_BASE"));
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { nombre: NOMBRE_USUARIO_SOPORTE },
  });
  if (error || !data.user) throw new Error(`No se pudo crear el usuario de soporte: ${error?.message ?? "sin usuario"}`);

  const { error: errorInsert } = await admin.from("usuarios").insert({
    id: data.user.id,
    inmobiliaria_id: inmobiliariaId,
    rol: "dueno",
    nombre: NOMBRE_USUARIO_SOPORTE,
    email,
    recibe_leads: false,
    es_soporte: true,
  });
  if (errorInsert) {
    await admin.auth.admin.deleteUser(data.user.id);
    throw new Error(`No se pudo registrar el usuario de soporte: ${errorInsert.message}`);
  }
  return email;
}
