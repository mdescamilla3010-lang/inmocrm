import type { Database } from "@/lib/supabase/database.types";

export type EtapaOportunidad = Database["public"]["Enums"]["etapa_oportunidad"];

/** Columnas del tablero, en orden. Ganado y perdido son terminales. */
export const ETAPAS: readonly EtapaOportunidad[] = [
  "nuevo",
  "en_conversacion",
  "calificado",
  "cita_agendada",
  "visita_realizada",
  "ganado",
  "perdido",
];

export const ETIQUETA_ETAPA: Record<EtapaOportunidad, string> = {
  nuevo: "Nuevo",
  en_conversacion: "En conversación",
  calificado: "Calificado",
  cita_agendada: "Cita agendada",
  visita_realizada: "Visita realizada",
  ganado: "Ganado",
  perdido: "Perdido",
};

export const ETIQUETA_ORIGEN: Record<string, string> = {
  anuncio: "Llegó por el anuncio",
  interes: "Pidió información",
  cita: "Agendó visita",
  manual: "Agregada por el equipo",
};

export function esEtapa(valor: unknown): valor is EtapaOportunidad {
  return typeof valor === "string" && (ETAPAS as readonly string[]).includes(valor);
}

export function esTerminal(etapa: EtapaOportunidad): boolean {
  return etapa === "ganado" || etapa === "perdido";
}

/**
 * Reparte las tarjetas en las columnas del tablero, cada columna con la más
 * reciente arriba (la que cambió de etapa al último). Toda etapa tiene su
 * columna, aunque quede vacía.
 */
export function agruparPorEtapa<T extends { etapa: EtapaOportunidad; etapa_cambiada_en: string }>(
  tarjetas: readonly T[],
): Record<EtapaOportunidad, T[]> {
  const columnas = Object.fromEntries(ETAPAS.map((e) => [e, [] as T[]])) as Record<EtapaOportunidad, T[]>;
  for (const t of tarjetas) columnas[t.etapa].push(t);
  for (const e of ETAPAS) {
    columnas[e].sort((a, b) => b.etapa_cambiada_en.localeCompare(a.etapa_cambiada_en));
  }
  return columnas;
}

/**
 * Valida un movimiento manual. Perder una tarjeta pide el motivo (sirve para
 * los reportes y para aprender por qué no se cierra).
 */
export function validarMovimiento(
  destino: unknown,
  motivoPerdida?: string | null,
): { ok: true; etapa: EtapaOportunidad; motivo: string | null } | { ok: false; error: string } {
  if (!esEtapa(destino)) return { ok: false, error: "Etapa no válida." };
  const motivo = motivoPerdida?.trim() || null;
  if (destino === "perdido" && !motivo) {
    return { ok: false, error: "Escribe por qué se perdió la oportunidad." };
  }
  return { ok: true, etapa: destino, motivo: destino === "perdido" ? motivo : null };
}
