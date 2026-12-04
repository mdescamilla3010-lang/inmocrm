import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { envServidor, requerirEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";
import { BUCKET_CONOCIMIENTO, SISTEMA_TRANSCRIPCION } from "./base";

type Admin = SupabaseClient<Database>;

/** Tope de lo que se guarda (coincide con el check de la tabla). */
const MAX_CARACTERES = 60_000;

let cliente: Anthropic | undefined;

/**
 * Transcribe un PDF de la base de conocimientos con Claude y guarda el texto.
 * Una sola vez al subirlo (o al pedir "volver a leer"); el agente usa el texto.
 */
export async function procesarDocumento(admin: Admin, inmobiliariaId: string, conocimientoId: string): Promise<"lista" | "error"> {
  const marcar = (cambios: Database["public"]["Tables"]["conocimientos"]["Update"]) =>
    admin.from("conocimientos").update(cambios).eq("inmobiliaria_id", inmobiliariaId).eq("id", conocimientoId);

  try {
    const { data: doc } = await admin
      .from("conocimientos")
      .select("archivo_ruta, titulo")
      .eq("inmobiliaria_id", inmobiliariaId)
      .eq("id", conocimientoId)
      .maybeSingle();
    if (!doc?.archivo_ruta) return "error";

    const { data: archivo, error } = await admin.storage.from(BUCKET_CONOCIMIENTO).download(doc.archivo_ruta);
    if (error || !archivo) throw error ?? new Error("PDF no encontrado");
    const base64 = Buffer.from(await archivo.arrayBuffer()).toString("base64");

    cliente ??= new Anthropic({ apiKey: requerirEnv("ANTHROPIC_API_KEY"), maxRetries: 2, timeout: 300_000 });
    const respuesta = await cliente.beta.messages
      .stream({
        model: envServidor().ANTHROPIC_MODEL,
        max_tokens: 32_000,
        output_config: { effort: "low" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: SISTEMA_TRANSCRIPCION,
        messages: [
          {
            role: "user",
            content: [
              { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } },
              { type: "text", text: `Documento: ${doc.titulo}` },
            ],
          },
        ],
      })
      .finalMessage();

    const texto = respuesta.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("\n")
      .trim();
    if (respuesta.stop_reason === "refusal" || !texto) {
      console.error("[conocimiento] sin transcripción", { conocimientoId, stop: respuesta.stop_reason });
      await marcar({ estado: "error" });
      return "error";
    }

    await marcar({ contenido: texto.slice(0, MAX_CARACTERES), estado: "lista" });
    return "lista";
  } catch (e) {
    console.error("[conocimiento] error al leer el PDF", conocimientoId, e);
    await marcar({ estado: "error" });
    return "error";
  }
}
