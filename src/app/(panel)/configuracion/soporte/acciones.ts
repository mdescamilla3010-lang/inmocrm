"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { objetoDeFormulario } from "@/lib/auth/esquemas";
import { requerirDueno } from "@/lib/auth/sesion";
import type { EstadoFormulario } from "@/lib/formularios";
import { esquemaAutorizacion, expiraEn } from "@/lib/soporte/acceso";
import { crearClienteServidor } from "@/lib/supabase/server";

const RUTA = "/configuracion/soporte";

export async function autorizarSoporte(_: EstadoFormulario, fd: FormData): Promise<EstadoFormulario> {
  const dueno = await requerirDueno();
  if (dueno.esSoporte) return { error: "Sólo el dueño puede dar acceso a soporte." };
  const valores = objetoDeFormulario(fd);
  const r = esquemaAutorizacion.safeParse(valores);
  if (!r.success) return { error: "Revisa la duración y el motivo.", valores };

  // Cliente con sesión: RLS valida que sea el dueño real de esta inmobiliaria.
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("accesos_soporte").insert({
    inmobiliaria_id: dueno.inmobiliariaId,
    otorgado_por: dueno.id,
    motivo: r.data.motivo,
    expira_en: expiraEn(r.data.horas, new Date()),
  });
  if (error) return { error: "No pudimos dar el acceso. Intenta de nuevo.", valores };

  revalidatePath(RUTA);
  return { ok: "Listo: el equipo de Capta ya puede entrar a ayudarte." };
}

export async function quitarAccesoSoporte(fd: FormData): Promise<void> {
  const dueno = await requerirDueno();
  if (dueno.esSoporte) return;
  const id = z.uuid().safeParse(fd.get("id"));
  if (!id.success) return;

  const supabase = await crearClienteServidor();
  await supabase
    .from("accesos_soporte")
    .update({ revocado_en: new Date().toISOString(), revocado_por: dueno.id })
    .eq("id", id.data)
    .is("revocado_en", null);
  revalidatePath(RUTA);
}
