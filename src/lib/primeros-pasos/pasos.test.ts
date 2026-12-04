import { describe, expect, it } from "vitest";
import { avance, calcularPasos, type ConteosConfiguracion } from "./pasos";

const vacio: ConteosConfiguracion = {
  usuariosActivos: 1,
  zonas: 0,
  instruccionesAgente: false,
  propiedadesConFotos: 0,
  conocimientosActivos: 0,
  whatsappConectado: false,
  calendariosConectados: 0,
  metaConectado: false,
  leadsDePortales: 0,
};

const completo: ConteosConfiguracion = {
  usuariosActivos: 3,
  zonas: 2,
  instruccionesAgente: true,
  propiedadesConFotos: 5,
  conocimientosActivos: 4,
  whatsappConectado: true,
  calendariosConectados: 2,
  metaConectado: false,
  leadsDePortales: 0,
};

describe("primeros pasos", () => {
  it("una cuenta nueva empieza en 0 y el primer paso es invitar al equipo", () => {
    const a = avance(calcularPasos(vacio));
    expect(a).toMatchObject({ hechos: 0, total: 7, completo: false });
    expect(a.siguiente?.id).toBe("equipo");
  });

  it("los pasos opcionales no cuentan para terminar", () => {
    const a = avance(calcularPasos(completo));
    expect(a).toMatchObject({ hechos: 7, total: 7, completo: true, siguiente: null });
  });

  it("respeta los mínimos de propiedades con fotos y de base de conocimientos", () => {
    const pasos = calcularPasos({ ...completo, propiedadesConFotos: 2, conocimientosActivos: 2 });
    expect(pasos.find((p) => p.id === "propiedades")?.hecho).toBe(false);
    expect(pasos.find((p) => p.id === "conocimiento")?.hecho).toBe(false);
    expect(avance(pasos).siguiente?.id).toBe("propiedades");
  });

  it("marca hechos los opcionales cuando ya hay datos", () => {
    const pasos = calcularPasos({ ...completo, metaConectado: true, leadsDePortales: 1 });
    expect(pasos.filter((p) => p.opcional).every((p) => p.hecho)).toBe(true);
  });
});
