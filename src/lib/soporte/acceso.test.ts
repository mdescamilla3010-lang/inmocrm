import { describe, expect, it } from "vitest";
import { accesoVigente, correoUsuarioSoporte, esquemaAutorizacion, expiraEn, tiempoRestante } from "./acceso";

const ahora = new Date("2026-12-05T12:00:00Z");

describe("acceso de soporte", () => {
  it("sólo acepta las duraciones ofrecidas", () => {
    expect(esquemaAutorizacion.safeParse({ horas: "72", motivo: "" }).data).toEqual({ horas: 72, motivo: null });
    expect(esquemaAutorizacion.safeParse({ horas: "500", motivo: "" }).success).toBe(false);
    expect(esquemaAutorizacion.safeParse({ horas: "24", motivo: "x".repeat(501) }).success).toBe(false);
  });

  it("toma la autorización vigente que vence más tarde e ignora vencidas y revocadas", () => {
    const accesos = [
      { id: "vencida", expira_en: "2026-12-05T11:00:00Z", revocado_en: null },
      { id: "revocada", expira_en: "2026-12-09T12:00:00Z", revocado_en: "2026-12-05T10:00:00Z" },
      { id: "corta", expira_en: "2026-12-06T12:00:00Z", revocado_en: null },
      { id: "larga", expira_en: "2026-12-08T12:00:00Z", revocado_en: null },
    ];
    expect(accesoVigente(accesos, ahora)?.id).toBe("larga");
    expect(accesoVigente(accesos.slice(0, 2), ahora)).toBeNull();
  });

  it("calcula el vencimiento y lo describe", () => {
    expect(expiraEn(24, ahora)).toBe("2026-12-06T12:00:00.000Z");
    expect(tiempoRestante("2026-12-05T12:40:00Z", ahora)).toBe("quedan 40 min");
    expect(tiempoRestante("2026-12-06T11:00:00Z", ahora)).toBe("quedan 23 h");
    expect(tiempoRestante("2026-12-12T12:00:00Z", ahora)).toBe("quedan 7 días");
    expect(tiempoRestante("2026-12-01T12:00:00Z", ahora)).toBe("quedan 0 min");
  });

  it("arma un correo único por inmobiliaria sobre el buzón de soporte", () => {
    const id = "5aaaaaaa-0000-4000-8000-000000000000";
    expect(correoUsuarioSoporte(id, "Soporte@Capta.mx")).toBe("soporte+capta-5aaaaaaa0000@capta.mx");
    expect(correoUsuarioSoporte(id, "soporte+x@capta.mx")).toBe("soporte+capta-5aaaaaaa0000@capta.mx");
    expect(() => correoUsuarioSoporte(id, "nada")).toThrow();
  });
});
