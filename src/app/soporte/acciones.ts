"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { obtenerSesion } from "@/lib/auth/sesion";
import { estaVigente } from "@/lib/soporte/acceso";
import { asegurarUsuarioSoporte, personaDeSoporte } from "@/lib/soporte/servidor";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";

/**
 * Abre en este navegador la sesión del usuario de soporte de la inmobiliaria
 * que dio la autorización. La inmobiliaria sale de la autorización (servidor),
 * nunca del formulario, y la entrada queda en la bitácora que ve el dueño.
 */
export async function entrarComoSoporte(fd: FormData): Promise<void> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const admin = crearClienteAdmin();
  const persona = await personaDeSoporte(admin, sesion.authId);
  if (!persona) redirect("/leads");

  const accesoId = z.uuid().safeParse(fd.get("acceso_id"));
  if (!accesoId.success) redirect("/soporte?error=acceso");
  const { data: acceso } = await admin
    .from("accesos_soporte")
    .select("id, inmobiliaria_id, expira_en, revocado_en")
    .eq("id", accesoId.data)
    .maybeSingle();
  if (!acceso || !estaVigente(acceso, new Date())) redirect("/soporte?error=vencido");

  let tokenHash: string;
  try {
    const email = await asegurarUsuarioSoporte(admin, acceso.inmobiliaria_id);
    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !data.properties?.hashed_token) throw error ?? new Error("sin token");
    tokenHash = data.properties.hashed_token;
  } catch (e) {
    console.error("[soporte] no se pudo preparar la entrada", e);
    redirect("/soporte?error=preparar");
  }

  const { error: errorBitacora } = await admin
    .from("entradas_soporte")
    .insert({ inmobiliaria_id: acceso.inmobiliaria_id, acceso_id: acceso.id, persona });
  // Sin bitácora no se entra: el dueño siempre debe poder ver quién entró.
  if (errorBitacora) redirect("/soporte?error=preparar");

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error) redirect("/soporte?error=preparar");
  redirect("/primeros-pasos");
}
