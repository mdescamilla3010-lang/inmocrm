import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { envPublico, envServidor, requerirEnv } from "@/lib/env";
import { urlPublicaFoto } from "@/lib/propiedades/fotos";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { FichaIA, normalizarFicha, SISTEMA_FICHA, textoDatosPropiedad } from "./ficha";

/** Fotos que se mandan a Claude por propiedad (portada primero). */
const MAX_FOTOS = 8;

type Admin = SupabaseClient<Database>;

let cliente: Anthropic | undefined;

export type ResultadoFicha = "lista" | "omitida" | "sin_datos" | "error";

/** Marca la ficha como "generando" si nadie más la está generando. */
export async function reclamarFicha(admin: Admin, inmobiliariaId: string, propiedadId: string, forzar: boolean) {
  const { data } = await admin.rpc("reclamar_ficha_ia", {
    p_inmobiliaria_id: inmobiliariaId,
    p_propiedad_id: propiedadId,
    p_forzar: forzar,
  });
  return data === true;
}

/**
 * Genera (o regenera) la ficha IA de una propiedad y la guarda.
 * - Sin `forzar`, no toca una ficha que el dueño ya revisó.
 * - Si otra generación de la misma propiedad está en curso, se omite.
 * Usa el cliente de servicio: filtra siempre por inmobiliaria_id.
 */
export async function generarFichaPropiedad(
  admin: Admin,
  inmobiliariaId: string,
  propiedadId: string,
  { forzar = false, reclamada = false }: { forzar?: boolean; reclamada?: boolean } = {},
): Promise<ResultadoFicha> {
  if (!reclamada && !(await reclamarFicha(admin, inmobiliariaId, propiedadId, forzar))) return "omitida";

  const marcar = (cambios: Database["public"]["Tables"]["propiedades"]["Update"]) =>
    admin.from("propiedades").update(cambios).eq("inmobiliaria_id", inmobiliariaId).eq("id", propiedadId);

  try {
    const [{ data: p }, { data: fotos }] = await Promise.all([
      admin
        .from("propiedades")
        .select("titulo, tipo, operacion, precio, moneda, colonia, recamaras, banos, m2_construccion, m2_terreno, estacionamientos, amenidades, descripcion")
        .eq("inmobiliaria_id", inmobiliariaId)
        .eq("id", propiedadId)
        .maybeSingle(),
      admin
        .from("propiedad_fotos")
        .select("ruta_storage")
        .eq("inmobiliaria_id", inmobiliariaId)
        .eq("propiedad_id", propiedadId)
        .order("es_portada", { ascending: false })
        .order("orden")
        .limit(MAX_FOTOS),
    ]);
    if (!p) return "error";
    if (!fotos?.length && !p.descripcion?.trim()) {
      await marcar({ ficha_ia_estado: "pendiente" });
      return "sin_datos";
    }

    const base = envPublico().NEXT_PUBLIC_SUPABASE_URL;
    const env = envServidor();
    cliente ??= new Anthropic({ apiKey: requerirEnv("ANTHROPIC_API_KEY"), maxRetries: 2, timeout: 120_000 });

    const respuesta = await cliente.beta.messages.parse({
      model: env.ANTHROPIC_MODEL,
      max_tokens: 4000,
      output_config: { effort: "medium", format: betaZodOutputFormat(FichaIA) },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SISTEMA_FICHA,
      messages: [
        {
          role: "user",
          content: [
            ...(fotos ?? []).map((f) => ({
              type: "image" as const,
              source: { type: "url" as const, url: urlPublicaFoto(base, f.ruta_storage) },
            })),
            {
              type: "text" as const,
              text: textoDatosPropiedad(
                {
                  titulo: p.titulo,
                  tipo: p.tipo,
                  operacion: p.operacion,
                  precio: Number(p.precio),
                  moneda: p.moneda,
                  colonia: p.colonia,
                  recamaras: p.recamaras,
                  banos: p.banos === null ? null : Number(p.banos),
                  m2Construccion: p.m2_construccion === null ? null : Number(p.m2_construccion),
                  m2Terreno: p.m2_terreno === null ? null : Number(p.m2_terreno),
                  estacionamientos: p.estacionamientos,
                  amenidades: p.amenidades ?? [],
                  descripcion: p.descripcion,
                },
                fotos?.length ?? 0,
              ),
            },
          ],
        },
      ],
    });

    if (respuesta.stop_reason === "refusal" || !respuesta.parsed_output) {
      console.error("[ficha-ia] sin ficha", { propiedadId, stop: respuesta.stop_reason });
      await marcar({ ficha_ia_estado: "error" });
      return "error";
    }

    await marcar({
      ficha_ia: normalizarFicha(respuesta.parsed_output) as Json,
      ficha_ia_estado: "lista",
      ficha_ia_generada_en: new Date().toISOString(),
      ficha_ia_revisada: false,
    });
    return "lista";
  } catch (e) {
    console.error("[ficha-ia] error al generar", propiedadId, e);
    await marcar({ ficha_ia_estado: "error" });
    return "error";
  }
}
