"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { erroresPorCampo, objetoDeFormulario } from "@/lib/auth/esquemas";
import { requerirDueno } from "@/lib/auth/sesion";
import { BUCKET_CONOCIMIENTO, esRutaDeLaInmobiliaria, tituloDesdeArchivo } from "@/lib/conocimiento/base";
import { procesarDocumento } from "@/lib/conocimiento/procesar-documento";
import type { EstadoFormulario } from "@/lib/formularios";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { crearClienteServidor } from "@/lib/supabase/server";

const RUTA = "/configuracion/conocimiento";

const esquemaEntrada = z.object({
  tipo: z.enum(["pregunta", "politica"], { message: "Elige el tipo." }),
  titulo: z.string().trim().min(1, "Escribe la pregunta o el título.").max(200, "Máximo 200 caracteres."),
  contenido: z.string().trim().min(1, "Escribe la respuesta.").max(20_000, "Máximo 20,000 caracteres."),
});

/** Agrega una pregunta frecuente o una política. RLS: sólo el dueño escribe. */
export async function agregarEntrada(_: EstadoFormulario, fd: FormData): Promise<EstadoFormulario> {
  const dueno = await requerirDueno();
  const valores = objetoDeFormulario(fd);
  const r = esquemaEntrada.safeParse(valores);
  if (!r.success) return { errores: erroresPorCampo(r.error), valores };
  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("conocimientos")
    .insert({ ...r.data, inmobiliaria_id: dueno.inmobiliariaId, creado_por: dueno.id });
  if (error) return { error: "No se pudo guardar.", valores };
  revalidatePath(RUTA);
  return { ok: "Guardado. El agente ya lo sabe." };
}

const esquemaEdicion = z.object({
  titulo: esquemaEntrada.shape.titulo,
  contenido: z.string().trim().min(1, "No puede quedar vacío.").max(60_000, "Máximo 60,000 caracteres."),
});

/** Edita título y contenido (también el texto transcrito de un PDF). */
export async function editarEntrada(id: string, _: EstadoFormulario, fd: FormData): Promise<EstadoFormulario> {
  await requerirDueno();
  const valores = objetoDeFormulario(fd);
  const r = esquemaEdicion.safeParse(valores);
  if (!r.success) return { errores: erroresPorCampo(r.error), valores };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("conocimientos")
    .update({ ...r.data, estado: "lista" })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { error: "No se pudo guardar.", valores };
  revalidatePath(RUTA);
  return { ok: "Cambios guardados." };
}

export async function cambiarActivo(id: string, activo: boolean) {
  await requerirDueno();
  if (typeof activo !== "boolean") return;
  const supabase = await crearClienteServidor();
  await supabase.from("conocimientos").update({ activo }).eq("id", id);
  revalidatePath(RUTA);
}

export async function borrarEntrada(id: string) {
  await requerirDueno();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("conocimientos").delete().eq("id", id).select("archivo_ruta").maybeSingle();
  if (data?.archivo_ruta) await supabase.storage.from(BUCKET_CONOCIMIENTO).remove([data.archivo_ruta]);
  revalidatePath(RUTA);
}

/** Registra un PDF que el navegador ya subió y lo manda a transcribir. */
export async function registrarDocumento(ruta: string, nombreArchivo: string): Promise<{ error?: string }> {
  const dueno = await requerirDueno();
  if (typeof ruta !== "string" || typeof nombreArchivo !== "string" || !esRutaDeLaInmobiliaria(ruta, dueno.inmobiliariaId)) {
    return { error: "Archivo no válido." };
  }
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("conocimientos")
    .insert({
      inmobiliaria_id: dueno.inmobiliariaId,
      tipo: "documento",
      titulo: tituloDesdeArchivo(nombreArchivo),
      archivo_ruta: ruta,
      archivo_nombre: nombreArchivo.slice(0, 255),
      estado: "procesando",
      creado_por: dueno.id,
    })
    .select("id")
    .single();
  if (error || !data) return { error: "No se pudo registrar el documento." };
  after(() => procesarDocumento(crearClienteAdmin(), dueno.inmobiliariaId, data.id));
  revalidatePath(RUTA);
  return {};
}

/** Vuelve a leer un PDF (por ejemplo, si falló la primera vez). */
export async function releerDocumento(id: string) {
  const dueno = await requerirDueno();
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("conocimientos")
    .update({ estado: "procesando" })
    .eq("id", id)
    .eq("tipo", "documento")
    .select("id")
    .maybeSingle();
  if (!data) return;
  after(() => procesarDocumento(crearClienteAdmin(), dueno.inmobiliariaId, id));
  revalidatePath(RUTA);
}
