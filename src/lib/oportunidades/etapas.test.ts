import { describe, expect, it } from "vitest";
import { agruparPorEtapa, ETAPAS, esEtapa, esTerminal, validarMovimiento } from "./etapas";

describe("etapas de oportunidad", () => {
  it("el tablero tiene siete columnas en orden", () => {
    expect(ETAPAS).toEqual([
      "nuevo",
      "en_conversacion",
      "calificado",
      "cita_agendada",
      "visita_realizada",
      "ganado",
      "perdido",
    ]);
  });

  it("reconoce etapas válidas y terminales", () => {
    expect(esEtapa("calificado")).toBe(true);
    expect(esEtapa("vendido")).toBe(false);
    expect(esEtapa(3)).toBe(false);
    expect(esTerminal("ganado")).toBe(true);
    expect(esTerminal("perdido")).toBe(true);
    expect(esTerminal("cita_agendada")).toBe(false);
  });
});

describe("agruparPorEtapa", () => {
  it("reparte en columnas con la más reciente arriba y deja columnas vacías", () => {
    const columnas = agruparPorEtapa([
      { id: "a", etapa: "calificado" as const, etapa_cambiada_en: "2026-12-01T10:00:00Z" },
      { id: "b", etapa: "calificado" as const, etapa_cambiada_en: "2026-12-03T10:00:00Z" },
      { id: "c", etapa: "nuevo" as const, etapa_cambiada_en: "2026-12-02T10:00:00Z" },
    ]);
    expect(columnas.calificado.map((t) => t.id)).toEqual(["b", "a"]);
    expect(columnas.nuevo.map((t) => t.id)).toEqual(["c"]);
    expect(columnas.ganado).toEqual([]);
    expect(Object.keys(columnas)).toHaveLength(7);
  });
});

describe("validarMovimiento", () => {
  it("acepta una etapa válida y descarta el motivo si no se pierde", () => {
    expect(validarMovimiento("cita_agendada", "x")).toEqual({ ok: true, etapa: "cita_agendada", motivo: null });
  });

  it("rechaza etapas inventadas", () => {
    expect(validarMovimiento("vendido")).toEqual({ ok: false, error: "Etapa no válida." });
  });

  it("perder exige motivo", () => {
    expect(validarMovimiento("perdido", "  ")).toMatchObject({ ok: false });
    expect(validarMovimiento("perdido", " Compró con otra inmobiliaria ")).toEqual({
      ok: true,
      etapa: "perdido",
      motivo: "Compró con otra inmobiliaria",
    });
  });
});
