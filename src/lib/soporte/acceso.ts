import { z } from "zod";

/** Duraciones que puede elegir el dueño (la base limita a 7 días). */
export const DURACIONES = [
  { horas: 24, etiqueta: "24 horas" },
  { horas: 72, etiqueta: "3 días" },
  { horas: 168, etiqueta: "7 días" },
] as const;

export const esquemaAutorizacion = z.object({
  horas: z.coerce
    .number()
    .int()
    .refine((h) => DURACIONES.some((d) => d.horas === h), "Elige una duración"),
  motivo: z
    .string()
    .trim()
    .max(500, "Máximo 500 caracteres")
    .transform((m) => (m ? m : null)),
});

export type Acceso = {
  id: string;
  expira_en: string;
  revocado_en: string | null;
};

export function estaVigente(acceso: Acceso, ahora: Date): boolean {
  return acceso.revocado_en === null && new Date(acceso.expira_en).getTime() > ahora.getTime();
}

/** La autorización vigente que vence más tarde (puede haber varias). */
export function accesoVigente<T extends Acceso>(accesos: readonly T[], ahora: Date): T | null {
  return (
    accesos
      .filter((a) => estaVigente(a, ahora))
      .sort((a, b) => new Date(b.expira_en).getTime() - new Date(a.expira_en).getTime())[0] ?? null
  );
}

export function expiraEn(horas: number, ahora: Date): string {
  return new Date(ahora.getTime() + horas * 3_600_000).toISOString();
}

/** "quedan 23 h", "quedan 3 días", "quedan 40 min". */
export function tiempoRestante(expira: string, ahora: Date): string {
  const minutos = Math.max(0, Math.floor((new Date(expira).getTime() - ahora.getTime()) / 60_000));
  if (minutos < 60) return `quedan ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 48) return `quedan ${horas} h`;
  return `quedan ${Math.floor(horas / 24)} días`;
}

/**
 * Correo del usuario de soporte de una inmobiliaria. Nunca recibe correos (la
 * sesión se abre con un enlace generado en el servidor); sólo debe ser único.
 * Se usa una dirección "+etiqueta" del buzón de soporte configurado.
 */
export function correoUsuarioSoporte(inmobiliariaId: string, base: string): string {
  const [local, dominio] = base.toLowerCase().split("@");
  if (!local || !dominio) throw new Error("SOPORTE_CORREO_BASE no es un correo válido");
  const etiqueta = inmobiliariaId.replace(/-/g, "").slice(0, 12);
  return `${local.split("+")[0]}+capta-${etiqueta}@${dominio}`;
}

export const NOMBRE_USUARIO_SOPORTE = "Soporte Capta";
