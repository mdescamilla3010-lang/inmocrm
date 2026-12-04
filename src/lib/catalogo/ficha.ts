import { z } from "zod";

/**
 * Ficha IA de una propiedad: lo que Claude ve en las fotos y lee en la
 * descripción. La usa el agente para buscar por características y contestar
 * preguntas; el dueño la revisa y corrige.
 */
export const FichaIA = z.object({
  resumen: z.string().describe("2 o 3 oraciones para un prospecto: qué es y qué la hace atractiva"),
  espacios: z.array(z.string()).describe("Espacios interiores que se ven o se mencionan, con su detalle (\"cocina integral con isla\")"),
  acabados: z.array(z.string()).describe("Materiales y acabados visibles (\"pisos de porcelanato\", \"cancelería negra\")"),
  exteriores: z.array(z.string()).describe("Jardín, terraza, alberca, estacionamiento, vista, áreas comunes"),
  estado: z.string().describe("Estado de conservación aparente en una frase (\"nueva\", \"buen estado\", \"requiere remodelación\")"),
  etiquetas: z.array(z.string()).describe("Palabras clave cortas en minúsculas para buscar: \"jardín\", \"alberca\", \"roof garden\", \"cocina integral\""),
  no_confirmado: z.array(z.string()).describe("Datos que un prospecto preguntaría y que no se pueden confirmar con fotos ni descripción"),
});
export type FichaIA = z.infer<typeof FichaIA>;

export type DatosPropiedadFicha = {
  titulo: string;
  tipo: string;
  operacion: string;
  precio: number;
  moneda: string;
  colonia: string | null;
  recamaras: number | null;
  banos: number | null;
  m2Construccion: number | null;
  m2Terreno: number | null;
  estacionamientos: number | null;
  amenidades: string[];
  descripcion: string | null;
};

export const SISTEMA_FICHA = [
  "Eres un analista inmobiliario en México. Recibes las fotos y los datos de una propiedad y escribes su ficha en español de México.",
  "Reglas:",
  "- Describe sólo lo que se ve en las fotos o dicen los datos. No inventes medidas, años, precios, colonias ni amenidades.",
  "- Si una foto no deja claro algo, no lo afirmes; si un prospecto lo preguntaría, ponlo en no_confirmado.",
  "- Frases cortas y concretas, sin adjetivos vacíos (\"increíble\", \"espectacular\").",
  "- Etiquetas: entre 5 y 15, en minúsculas, sin repetir, pensadas para lo que la gente busca.",
].join("\n");

/** Texto con los datos capturados; las fotos van como imágenes aparte. */
export function textoDatosPropiedad(d: DatosPropiedadFicha, totalFotos: number): string {
  const linea = (etiqueta: string, valor: unknown) =>
    valor === null || valor === undefined || valor === "" ? null : `${etiqueta}: ${valor}`;
  return [
    `Datos capturados de la propiedad (${totalFotos} foto${totalFotos === 1 ? "" : "s"} adjunta${totalFotos === 1 ? "" : "s"}):`,
    linea("Título", d.titulo),
    linea("Tipo", d.tipo),
    linea("Operación", d.operacion),
    linea("Precio", `${d.precio} ${d.moneda}`),
    linea("Colonia", d.colonia),
    linea("Recámaras", d.recamaras),
    linea("Baños", d.banos),
    linea("m² de construcción", d.m2Construccion),
    linea("m² de terreno", d.m2Terreno),
    linea("Estacionamientos", d.estacionamientos),
    d.amenidades.length ? `Amenidades: ${d.amenidades.join(", ")}` : null,
    linea("Descripción", d.descripcion?.trim()),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Limpia lo que devolvió el modelo: sin vacíos ni duplicados; etiquetas en minúsculas. */
export function normalizarFicha(f: FichaIA): FichaIA {
  const limpiar = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  return {
    resumen: f.resumen.trim(),
    espacios: limpiar(f.espacios),
    acabados: limpiar(f.acabados),
    exteriores: limpiar(f.exteriores),
    estado: f.estado.trim(),
    etiquetas: limpiar(f.etiquetas.map((e) => e.toLowerCase())).slice(0, 20),
    no_confirmado: limpiar(f.no_confirmado),
  };
}

/** Quita acentos y pasa a minúsculas para comparar características. */
export function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Rasgos buscables de una propiedad: etiquetas, espacios, exteriores,
 * acabados de la ficha y amenidades capturadas, ya normalizados.
 */
export function rasgosPropiedad(ficha: FichaIA | null, amenidades: readonly string[]): string[] {
  const partes = [
    ...(ficha?.etiquetas ?? []),
    ...(ficha?.espacios ?? []),
    ...(ficha?.exteriores ?? []),
    ...(ficha?.acabados ?? []),
    ...amenidades,
  ];
  return [...new Set(partes.map(normalizarTexto).filter(Boolean))];
}

/** Características pedidas que la propiedad sí tiene (comparación por texto contenido). */
export function caracteristicasQueCumple(rasgos: readonly string[], pedidas: readonly string[]): string[] {
  return pedidas.filter((p) => {
    const buscada = normalizarTexto(p);
    return buscada.length > 0 && rasgos.some((r) => r.includes(buscada));
  });
}

/** Lee una ficha guardada en la base (jsonb) sin confiar en su forma. */
export function leerFicha(valor: unknown): FichaIA | null {
  const r = FichaIA.safeParse(valor);
  return r.success ? r.data : null;
}
