import type { Metadata } from "next";
import Link from "next/link";
import { requerirDueno } from "@/lib/auth/sesion";
import { cargarPrimerosPasos } from "@/lib/primeros-pasos/cargar";
import type { Paso } from "@/lib/primeros-pasos/pasos";
import { crearClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Primeros pasos" };

function Palomita({ hecho }: { hecho: boolean }) {
  return hecho ? (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="11" className="fill-marca-700" />
      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="none" className="stroke-slate-300" strokeWidth="1.5" />
    </svg>
  );
}

function TarjetaPaso({ paso, numero, esSiguiente }: { paso: Paso; numero: number; esSiguiente: boolean }) {
  return (
    <li
      className={`flex gap-4 rounded-xl border bg-white p-4 sm:p-5 ${
        esSiguiente ? "border-marca-600 ring-2 ring-marca-600/15" : "border-slate-200"
      }`}
    >
      <Palomita hecho={paso.hecho} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-slate-500">
          Paso {numero}
          {paso.hecho ? " · Hecho" : esSiguiente ? " · Sigue" : ""}
        </p>
        <h2 className={`mt-0.5 font-semibold ${paso.hecho ? "text-slate-500" : "text-slate-900"}`}>{paso.titulo}</h2>
        <p className="mt-1 text-sm text-slate-600">{paso.porQue}</p>
      </div>
      {paso.hecho ? null : (
        <Link
          href={paso.href}
          className={`shrink-0 self-center rounded-lg px-4 py-2 text-sm font-semibold ${
            esSiguiente ? "bg-marca-700 text-white hover:bg-marca-800" : "border border-slate-300 text-slate-800 hover:bg-slate-50"
          }`}
        >
          {paso.accion}
        </Link>
      )}
    </li>
  );
}

export default async function PaginaPrimerosPasos() {
  const dueno = await requerirDueno();
  const supabase = await crearClienteServidor();
  const { pasos, hechos, total, completo, siguiente } = await cargarPrimerosPasos(supabase, dueno.inmobiliariaId);
  const obligatorios = pasos.filter((p) => !p.opcional);
  const opcionales = pasos.filter((p) => p.opcional);
  const porcentaje = Math.round((hechos / total) * 100);

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {completo ? "Capta ya trabaja solo" : `Configura Capta en ${total} pasos`}
        </h1>
        <p className="mt-1 text-slate-600">
          {completo
            ? "Todo lo esencial está listo. Revisa los pasos opcionales para recibir leads de más canales."
            : "Cada paso se marca solo en cuanto lo terminas. Si te atoras, escríbenos y te ayudamos."}
        </p>
        <div className="mt-4">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-slate-900">
              {hechos} de {total} listos
            </span>
            <span className="text-slate-600">{porcentaje}%</span>
          </div>
          <div
            className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-label="Avance de la configuración"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={hechos}
          >
            <div className="h-full rounded-full bg-marca-600" style={{ width: `${porcentaje}%` }} />
          </div>
        </div>
      </div>

      <ol className="space-y-3">
        {obligatorios.map((p, i) => (
          <TarjetaPaso key={p.id} paso={p} numero={i + 1} esSiguiente={p.id === siguiente?.id} />
        ))}
      </ol>

      <div>
        <h2 className="text-base font-semibold">Opcionales: más canales de leads</h2>
        <ol className="mt-3 space-y-3">
          {opcionales.map((p, i) => (
            <TarjetaPaso key={p.id} paso={p} numero={obligatorios.length + i + 1} esSiguiente={false} />
          ))}
        </ol>
      </div>
    </section>
  );
}
