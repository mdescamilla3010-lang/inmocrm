import { describe, expect, it } from "vitest";
import { armarBaseConocimiento } from "./base";

describe("armarBaseConocimiento", () => {
  const entradas = [
    { tipo: "pregunta" as const, titulo: "¿Aceptan mascotas?", contenido: "Sí, hasta dos por departamento." },
    { tipo: "politica" as const, titulo: "Apartado", contenido: "El apartado es de $20,000 y es reembolsable 7 días." },
    { tipo: "documento" as const, titulo: "Lista de precios", contenido: "Torre A: desde $2.5 MDP." },
    { tipo: "pregunta" as const, titulo: "Vacía", contenido: "   " },
  ];

  it("ordena políticas, preguntas y documentos con encabezados y omite vacías", () => {
    const { texto, incluidas, omitidas } = armarBaseConocimiento(entradas);
    expect(incluidas).toBe(3);
    expect(omitidas).toBe(0);
    expect(texto.indexOf("## Políticas")).toBeLessThan(texto.indexOf("## Preguntas frecuentes"));
    expect(texto.indexOf("## Preguntas frecuentes")).toBeLessThan(texto.indexOf("## Documentos"));
    expect(texto).toContain("### Apartado\nEl apartado es de $20,000");
  });

  it("es estable aunque cambie el orden de entrada (no invalida la caché)", () => {
    expect(armarBaseConocimiento([...entradas].reverse()).texto).toBe(armarBaseConocimiento(entradas).texto);
  });

  it("corta entradas completas cuando no cabe todo y dice cuántas quedaron fuera", () => {
    const { texto, incluidas, omitidas } = armarBaseConocimiento(entradas, 120);
    expect(incluidas).toBe(1);
    expect(omitidas).toBe(2);
    expect(texto).not.toContain("mascotas");
  });

  it("sin entradas devuelve texto vacío", () => {
    expect(armarBaseConocimiento([]).texto).toBe("");
  });
});

describe("archivos PDF", () => {
  const inmo = "0b7b1a8e-1111-4222-8333-444455556666";
  it("valida tipo y tamaño", async () => {
    const { validarArchivoPdf } = await import("./base");
    expect(validarArchivoPdf({ type: "application/pdf", size: 1000 })).toBeNull();
    expect(validarArchivoPdf({ type: "image/png", size: 1000 })).toMatch(/PDF/);
    expect(validarArchivoPdf({ type: "application/pdf", size: 30 * 1024 * 1024 })).toMatch(/20 MB/);
  });

  it("sólo acepta rutas dentro de la carpeta de la inmobiliaria", async () => {
    const { esRutaDeLaInmobiliaria, rutaNuevoPdf } = await import("./base");
    expect(esRutaDeLaInmobiliaria(rutaNuevoPdf(inmo, "abc12345-xyz"), inmo)).toBe(true);
    expect(esRutaDeLaInmobiliaria(`${inmo}/../otra/x.pdf`, inmo)).toBe(false);
    expect(esRutaDeLaInmobiliaria(rutaNuevoPdf("9b7b1a8e-1111-4222-8333-444455556666", "abc12345"), inmo)).toBe(false);
  });

  it("arma un título legible desde el nombre del archivo", async () => {
    const { tituloDesdeArchivo } = await import("./base");
    expect(tituloDesdeArchivo("Lista_de_precios Torre A.PDF")).toBe("Lista de precios Torre A");
    expect(tituloDesdeArchivo(".pdf")).toBe("Documento");
  });
});
