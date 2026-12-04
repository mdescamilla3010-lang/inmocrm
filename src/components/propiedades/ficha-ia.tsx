"use client";

import { useActionState } from "react";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { Campo } from "@/components/ui/campo";
import type { FichaIA } from "@/lib/catalogo/ficha";
import { estadoInicial, type EstadoFormulario } from "@/lib/formularios";

type Props = {
  ficha: FichaIA | null;
  estado: string;
  revisada: boolean;
  generadaEn: string | null;
  tieneFotos: boolean;
  guardar: (estado: EstadoFormulario, fd: FormData) => Promise<EstadoFormulario>;
  regenerar: () => Promise<void>;
};

export function PanelFichaIA({ ficha, estado, revisada, generadaEn, tieneFotos, guardar, regenerar }: Props) {
  const [resultado, accion] = useActionState(guardar, estadoInicial);
  const e = resultado.errores ?? {};

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Claude revisa las fotos y la descripción y escribe esta ficha. El agente la usa para buscar por características
        (&ldquo;con jardín&rdquo;, &ldquo;con alberca&rdquo;) y para contestar preguntas sin inventar. Revísala y corrígela si algo no es exacto.
      </p>

      {estado === "generando" ? (
        <Aviso tipo="info">Generando la ficha… tarda menos de un minuto. Recarga la página para verla.</Aviso>
      ) : null}
      {estado === "error" ? <Aviso tipo="error">No se pudo generar la ficha. Intenta de nuevo.</Aviso> : null}
      {!ficha && estado === "pendiente" ? (
        <Aviso tipo="info">
          {tieneFotos
            ? "Todavía no hay ficha. Genérala con el botón de abajo."
            : "Sube fotos (o escribe la descripción) y la ficha se genera sola."}
        </Aviso>
      ) : null}

      {ficha ? (
        <form key={generadaEn ?? "manual"} action={accion} className="space-y-4" noValidate>
          {resultado.error ? <Aviso tipo="error">{resultado.error}</Aviso> : null}
          {resultado.ok ? <Aviso tipo="ok">{resultado.ok}</Aviso> : null}
          <p className="text-xs text-slate-500">
            {revisada ? "Revisada por tu equipo." : "Generada por IA, sin revisar."}
            {generadaEn ? ` Última generación: ${new Date(generadaEn).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}.` : ""}
          </p>
          <AreaTexto etiqueta="Resumen" name="resumen" defaultValue={ficha.resumen} error={e.resumen} />
          <div className="grid gap-4 sm:grid-cols-2">
            <AreaTexto etiqueta="Espacios (uno por línea)" name="espacios" rows={5} defaultValue={ficha.espacios.join("\n")} />
            <AreaTexto etiqueta="Exteriores (uno por línea)" name="exteriores" rows={5} defaultValue={ficha.exteriores.join("\n")} />
            <AreaTexto etiqueta="Acabados (uno por línea)" name="acabados" rows={4} defaultValue={ficha.acabados.join("\n")} />
            <AreaTexto
              etiqueta="No confirmado en fotos (uno por línea)"
              name="no_confirmado"
              rows={4}
              defaultValue={ficha.no_confirmado.join("\n")}
            />
          </div>
          <Campo etiqueta="Estado de conservación" name="estado" defaultValue={ficha.estado} />
          <Campo etiqueta="Etiquetas para buscar (separadas por coma)" name="etiquetas" defaultValue={ficha.etiquetas.join(", ")} />
          <BotonEnviar textoEnviando="Guardando…">Guardar ficha</BotonEnviar>
        </form>
      ) : null}

      {tieneFotos && estado !== "generando" ? (
        <form action={regenerar}>
          <BotonEnviar variante="secundario" textoEnviando="Pidiendo ficha…">
            {ficha ? "Volver a generar con IA" : "Generar ficha con IA"}
          </BotonEnviar>
          {ficha && revisada ? (
            <p className="mt-1 text-xs text-slate-500">Al volver a generarla se reemplazan tus correcciones.</p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
