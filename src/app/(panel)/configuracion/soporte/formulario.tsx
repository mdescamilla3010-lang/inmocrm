"use client";

import { useActionState } from "react";
import { AreaTexto } from "@/components/ui/area-texto";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { estadoInicial, type EstadoFormulario } from "@/lib/formularios";
import { DURACIONES } from "@/lib/soporte/acceso";

type Accion = (estado: EstadoFormulario, fd: FormData) => Promise<EstadoFormulario>;

export function FormularioAutorizacion({ autorizar }: { autorizar: Accion }) {
  const [estado, accion] = useActionState(autorizar, estadoInicial);
  const v = estado.valores ?? {};
  return (
    <form action={accion} className="space-y-4" noValidate>
      {estado.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      <fieldset>
        <legend className="mb-2 block text-sm font-medium text-slate-700">¿Por cuánto tiempo?</legend>
        <div className="flex flex-wrap gap-2">
          {DURACIONES.map((d) => (
            <label
              key={d.horas}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm has-[:checked]:border-marca-600 has-[:checked]:bg-marca-50 has-[:checked]:text-marca-800"
            >
              <input
                type="radio"
                name="horas"
                value={d.horas}
                defaultChecked={(v.horas ?? "72") === String(d.horas)}
                className="accent-marca-700"
              />
              {d.etiqueta}
            </label>
          ))}
        </div>
      </fieldset>
      <AreaTexto
        etiqueta="¿Con qué necesitas ayuda? (opcional)"
        name="motivo"
        rows={2}
        maxLength={500}
        placeholder="Subir mi catálogo y conectar WhatsApp."
        defaultValue={v.motivo}
      />
      <BotonEnviar textoEnviando="Dando acceso…">Dar acceso a soporte</BotonEnviar>
    </form>
  );
}
