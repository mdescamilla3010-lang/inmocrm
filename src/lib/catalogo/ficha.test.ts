import { describe, expect, it } from "vitest";
import {
  caracteristicasQueCumple,
  leerFicha,
  normalizarFicha,
  normalizarTexto,
  rasgosPropiedad,
  textoDatosPropiedad,
  type FichaIA,
} from "./ficha";

const ficha: FichaIA = {
  resumen: " Casa de dos niveles con jardín. ",
  espacios: ["Cocina integral con isla", "cocina integral con isla", " "],
  acabados: ["Pisos de porcelanato"],
  exteriores: ["Jardín amplio", "Roof garden"],
  estado: "Buen estado",
  etiquetas: ["Jardín", "jardín", "Roof Garden"],
  no_confirmado: ["Antigüedad"],
};

describe("normalizarFicha", () => {
  it("quita vacíos, duplicados y deja etiquetas en minúsculas", () => {
    const n = normalizarFicha(ficha);
    expect(n.resumen).toBe("Casa de dos niveles con jardín.");
    expect(n.espacios).toEqual(["Cocina integral con isla", "cocina integral con isla"]);
    expect(n.etiquetas).toEqual(["jardín", "roof garden"]);
  });
});

describe("búsqueda por características", () => {
  const rasgos = rasgosPropiedad(normalizarFicha(ficha), ["Alberca", "Gimnasio"]);

  it("normaliza acentos y mayúsculas", () => {
    expect(normalizarTexto("Jardín AMPLIO")).toBe("jardin amplio");
  });

  it("junta etiquetas, espacios, exteriores, acabados y amenidades", () => {
    expect(rasgos).toContain("jardin");
    expect(rasgos).toContain("cocina integral con isla");
    expect(rasgos).toContain("alberca");
  });

  it("encuentra lo pedido aunque venga con o sin acento", () => {
    expect(caracteristicasQueCumple(rasgos, ["jardin", "Alberca", "elevador", " "])).toEqual(["jardin", "Alberca"]);
  });

  it("sin ficha usa sólo las amenidades capturadas", () => {
    expect(caracteristicasQueCumple(rasgosPropiedad(null, ["Alberca"]), ["alberca", "jardín"])).toEqual(["alberca"]);
  });
});

describe("textoDatosPropiedad", () => {
  it("omite lo que no se capturó", () => {
    const t = textoDatosPropiedad(
      {
        titulo: "Casa A",
        tipo: "casa",
        operacion: "venta",
        precio: 3000000,
        moneda: "MXN",
        colonia: null,
        recamaras: 3,
        banos: null,
        m2Construccion: null,
        m2Terreno: null,
        estacionamientos: null,
        amenidades: [],
        descripcion: "  ",
      },
      1,
    );
    expect(t).toContain("(1 foto adjunta)");
    expect(t).toContain("Recámaras: 3");
    expect(t).not.toContain("Colonia");
    expect(t).not.toContain("Descripción");
  });
});

describe("leerFicha", () => {
  it("acepta una ficha válida y rechaza basura", () => {
    expect(leerFicha(ficha)).not.toBeNull();
    expect(leerFicha({ resumen: 1 })).toBeNull();
    expect(leerFicha(null)).toBeNull();
  });
});
