"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { Campo } from "@/components/ui/campo";
import { BUCKET_CONOCIMIENTO, rutaNuevoPdf, validarArchivoPdf } from "@/lib/conocimiento/base";
import { estadoInicial, type EstadoFormulario } from "@/lib/formularios";
import { crearClienteNavegador } from "@/lib/supabase/cliente";

type Accion = (estado: EstadoFormulario, fd: FormData) => Promise<EstadoFormulario>;

export function FormularioEntrada({ agregar }: { agregar: Accion }) {
  const [estado, accion] = useActionState(agregar, estadoInicial);
  const v = estado.valores ?? {};
  const e = estado.errores ?? {};
  return (
    <form key={estado.ok} action={accion} className="space-y-4" noValidate>
      {estado.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      {estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null}
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="mb-1 block font-medium text-slate-700">Tipo</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="tipo" value="pregunta" defaultChecked={(v.tipo ?? "pregunta") === "pregunta"} />
          Pregunta frecuente
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="tipo" value="politica" defaultChecked={v.tipo === "politica"} />
          Política (apartado, enganche, mascotas…)
        </label>
      </fieldset>
      <Campo etiqueta="Pregunta o título" name="titulo" placeholder="¿Cuánto es el apartado?" defaultValue={v.titulo} error={e.titulo} />
      <AreaTexto
        etiqueta="Respuesta"
        name="contenido"
        rows={4}
        placeholder="El apartado es de $20,000 y se descuenta del enganche."
        defaultValue={v.contenido}
        error={e.contenido}
      />
      <BotonEnviar textoEnviando="Guardando…">Agregar</BotonEnviar>
    </form>
  );
}

export function SubirPdf({
  inmobiliariaId,
  registrar,
}: {
  inmobiliariaId: string;
  registrar: (ruta: string, nombre: string) => Promise<{ error?: string }>;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [errores, setErrores] = useState<string[]>([]);

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    const supabase = crearClienteNavegador();
    const problemas: string[] = [];
    for (const [i, archivo] of [...archivos].entries()) {
      setProgreso(`Subiendo ${i + 1} de ${archivos.length}…`);
      const invalido = validarArchivoPdf(archivo);
      if (invalido) {
        problemas.push(`${archivo.name}: ${invalido}`);
        continue;
      }
      const ruta = rutaNuevoPdf(inmobiliariaId, crypto.randomUUID());
      const { error } = await supabase.storage.from(BUCKET_CONOCIMIENTO).upload(ruta, archivo, { contentType: "application/pdf" });
      if (error) {
        problemas.push(`${archivo.name}: no se pudo subir`);
        continue;
      }
      const r = await registrar(ruta, archivo.name);
      if (r.error) problemas.push(`${archivo.name}: ${r.error}`);
    }
    setProgreso(null);
    setErrores(problemas);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 hover:border-marca-600 hover:bg-marca-50 focus-within:border-marca-600">
        <span className="font-medium text-marca-700">Elegir PDF</span>
        <span className="mt-1">Listas de precios, reglamentos, brochures. Hasta 20 MB cada uno.</span>
        <input
          ref={input}
          type="file"
          accept="application/pdf"
          multiple
          className="sr-only"
          disabled={Boolean(progreso)}
          onChange={(ev) => subir(ev.target.files)}
        />
      </label>
      {progreso ? <Aviso tipo="info">{progreso}</Aviso> : null}
      {errores.length ? (
        <Aviso tipo="error">
          {errores.map((x) => (
            <span key={x} className="block">
              {x}
            </span>
          ))}
        </Aviso>
      ) : null}
    </div>
  );
}

export function EditarEntrada({
  titulo,
  contenido,
  guardar,
}: {
  titulo: string;
  contenido: string;
  guardar: Accion;
}) {
  const [estado, accion] = useActionState(guardar, estadoInicial);
  const v = estado.valores ?? {};
  const e = estado.errores ?? {};
  return (
    <form action={accion} className="mt-3 space-y-3" noValidate>
      {estado.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      {estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null}
      <Campo etiqueta="Título" name="titulo" defaultValue={v.titulo ?? titulo} error={e.titulo} />
      <AreaTexto etiqueta="Contenido" name="contenido" rows={8} defaultValue={v.contenido ?? contenido} error={e.contenido} />
      <BotonEnviar textoEnviando="Guardando…">Guardar cambios</BotonEnviar>
    </form>
  );
}
