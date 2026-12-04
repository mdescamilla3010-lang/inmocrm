/**
 * Base de conocimientos de una inmobiliaria: lo que el agente puede afirmar
 * además del catálogo. Se arma como texto para el prompt de sistema (queda en
 * la caché de prompts: cambia sólo cuando el dueño la edita).
 */
export type TipoConocimiento = "pregunta" | "politica" | "documento";

export type EntradaConocimiento = {
  tipo: TipoConocimiento;
  titulo: string;
  contenido: string;
};

export const ETIQUETA_TIPO_CONOCIMIENTO: Record<TipoConocimiento, string> = {
  pregunta: "Pregunta frecuente",
  politica: "Política",
  documento: "Documento",
};

/** Tope de caracteres que entran al prompt (~10 mil palabras). */
export const LIMITE_BASE = 40_000;

const ORDEN: TipoConocimiento[] = ["politica", "pregunta", "documento"];
const ENCABEZADO: Record<TipoConocimiento, string> = {
  politica: "Políticas",
  pregunta: "Preguntas frecuentes",
  documento: "Documentos",
};

/**
 * Arma el texto en orden estable (políticas, preguntas, documentos; dentro de
 * cada grupo por título) para que la caché no se invalide sin cambios reales.
 * Si no cabe todo, corta entradas completas al final y lo indica.
 */
export function armarBaseConocimiento(
  entradas: readonly EntradaConocimiento[],
  limite = LIMITE_BASE,
): { texto: string; incluidas: number; omitidas: number } {
  const ordenadas = [...entradas]
    .filter((e) => e.titulo.trim() && e.contenido.trim())
    .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || a.titulo.localeCompare(b.titulo, "es"));

  const partes: string[] = [];
  let largo = 0;
  let incluidas = 0;
  let grupoActual: TipoConocimiento | null = null;

  for (const e of ordenadas) {
    const encabezado = e.tipo !== grupoActual ? `## ${ENCABEZADO[e.tipo]}\n\n` : "";
    const bloque = `${encabezado}### ${e.titulo.trim()}\n${e.contenido.trim()}\n\n`;
    if (largo + bloque.length > limite) break;
    partes.push(bloque);
    largo += bloque.length;
    incluidas += 1;
    grupoActual = e.tipo;
  }

  return { texto: partes.join("").trim(), incluidas, omitidas: ordenadas.length - incluidas };
}

// -----------------------------------------------------------------------------
// Documentos PDF
// -----------------------------------------------------------------------------
export const BUCKET_CONOCIMIENTO = "conocimiento";
export const MAX_BYTES_PDF = 20 * 1024 * 1024;

export function validarArchivoPdf(archivo: { type: string; size: number }): string | null {
  if (archivo.type !== "application/pdf") return "Sólo se aceptan archivos PDF.";
  if (archivo.size > MAX_BYTES_PDF) return "El PDF pesa más de 20 MB.";
  return null;
}

/** <inmobiliaria_id>/<aleatorio>.pdf */
export function rutaNuevoPdf(inmobiliariaId: string, aleatorio: string): string {
  return `${inmobiliariaId}/${aleatorio}.pdf`;
}

export function esRutaDeLaInmobiliaria(ruta: string, inmobiliariaId: string): boolean {
  return /^[0-9a-f-]{36}\/[A-Za-z0-9-]{8,64}\.pdf$/.test(ruta) && ruta.startsWith(`${inmobiliariaId}/`);
}

/** "Lista de precios Torre A.pdf" → "Lista de precios Torre A" */
export function tituloDesdeArchivo(nombre: string): string {
  return nombre.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").trim().slice(0, 200) || "Documento";
}

export const SISTEMA_TRANSCRIPCION = [
  "Recibes un documento de una inmobiliaria en México (lista de precios, reglamento, políticas, brochure).",
  "Transcribe la información que sirve para atender a un prospecto: precios, unidades, superficies, condiciones de pago, apartado, enganche, mantenimiento, reglas, fechas de entrega, amenidades y contactos.",
  "Organízala con títulos cortos y viñetas, en español. Conserva cifras y unidades exactas.",
  "No agregues nada que no esté en el documento ni opiniones. Omite avisos legales largos y texto decorativo.",
].join("\n");
