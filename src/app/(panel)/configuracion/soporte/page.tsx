import type { Metadata } from "next";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { requerirDueno } from "@/lib/auth/sesion";
import { formatearFechaHora } from "@/lib/formato";
import { accesoVigente, estaVigente, tiempoRestante } from "@/lib/soporte/acceso";
import { crearClienteServidor } from "@/lib/supabase/server";
import { autorizarSoporte, quitarAccesoSoporte } from "./acciones";
import { FormularioAutorizacion } from "./formulario";

export const metadata: Metadata = { title: "Soporte" };

export default async function PaginaSoporte() {
  const dueno = await requerirDueno();
  const supabase = await crearClienteServidor();
  const [{ data: accesos }, { data: entradas }, { data: equipo }] = await Promise.all([
    supabase
      .from("accesos_soporte")
      .select("id, motivo, expira_en, revocado_en, otorgado_por, creado_en")
      .order("creado_en", { ascending: false })
      .limit(20),
    supabase.from("entradas_soporte").select("id, persona, creado_en").order("creado_en", { ascending: false }).limit(20),
    supabase.from("usuarios").select("id, nombre"),
  ]);
  const ahora = new Date();
  const zona = dueno.inmobiliaria.zonaHoraria;
  const nombres = new Map((equipo ?? []).map((u) => [u.id, u.nombre]));
  const vigente = accesoVigente(accesos ?? [], ahora);

  return (
    <section className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Acceso de soporte</h1>
        <p className="mt-1 text-sm text-slate-600">
          Si te atoras con la configuración, el equipo de Capta puede entrar a tu cuenta para ayudarte. Sólo entra si tú lo
          autorizas, el acceso vence solo y puedes quitarlo cuando quieras. Cada entrada queda registrada aquí.
        </p>
      </div>

      {dueno.esSoporte ? (
        <Aviso tipo="info">Estás dentro como soporte de Capta: sólo el dueño puede dar o quitar este acceso.</Aviso>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        {vigente ? (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 font-semibold text-slate-900">
                <span className="h-2.5 w-2.5 rounded-full bg-marca-600" aria-hidden="true" />
                Soporte tiene acceso ({tiempoRestante(vigente.expira_en, ahora)})
              </p>
              <p className="mt-1 text-sm text-slate-600">Vence el {formatearFechaHora(vigente.expira_en, zona)}.</p>
              {vigente.motivo ? <p className="mt-2 text-sm text-slate-700">“{vigente.motivo}”</p> : null}
            </div>
            {dueno.esSoporte ? null : (
              <form action={quitarAccesoSoporte}>
                <input type="hidden" name="id" value={vigente.id} />
                <BotonEnviar variante="secundario" textoEnviando="Quitando…">
                  Quitar acceso ahora
                </BotonEnviar>
              </form>
            )}
          </div>
        ) : dueno.esSoporte ? null : (
          <>
            <p className="mb-4 font-semibold text-slate-900">Nadie de Capta tiene acceso a tu cuenta.</p>
            <FormularioAutorizacion autorizar={autorizarSoporte} />
          </>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-base font-semibold">Entradas de soporte</h2>
          {entradas?.length ? (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
              {entradas.map((e) => (
                <li key={e.id} className="flex justify-between gap-3 px-4 py-2.5">
                  <span className="font-medium text-slate-800">{e.persona}</span>
                  <span className="text-slate-500">{formatearFechaHora(e.creado_en, zona)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Nadie de Capta ha entrado a tu cuenta.</p>
          )}
        </div>
        <div>
          <h2 className="text-base font-semibold">Autorizaciones</h2>
          {accesos?.length ? (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white text-sm">
              {accesos.map((a) => (
                <li key={a.id} className="px-4 py-2.5">
                  <p className="text-slate-800">
                    {formatearFechaHora(a.creado_en, zona)}
                    {a.otorgado_por && nombres.get(a.otorgado_por) ? ` · ${nombres.get(a.otorgado_por)}` : ""}
                  </p>
                  <p className="text-slate-500">
                    {a.revocado_en
                      ? `Quitado el ${formatearFechaHora(a.revocado_en, zona)}`
                      : estaVigente(a, ahora)
                        ? `Vigente hasta ${formatearFechaHora(a.expira_en, zona)}`
                        : `Venció el ${formatearFechaHora(a.expira_en, zona)}`}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Todavía no has dado acceso.</p>
          )}
        </div>
      </div>
    </section>
  );
}
