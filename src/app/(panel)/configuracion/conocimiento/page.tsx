import type { Metadata } from "next";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { requerirDueno } from "@/lib/auth/sesion";
import { armarBaseConocimiento, ETIQUETA_TIPO_CONOCIMIENTO, LIMITE_BASE, type TipoConocimiento } from "@/lib/conocimiento/base";
import { crearClienteServidor } from "@/lib/supabase/server";
import { agregarEntrada, borrarEntrada, cambiarActivo, editarEntrada, registrarDocumento, releerDocumento } from "./acciones";
import { EditarEntrada, FormularioEntrada, SubirPdf } from "./componentes";

export const metadata: Metadata = { title: "Base de conocimientos" };
// La transcripción de un PDF corre en segundo plano (after()) y puede tardar.
export const maxDuration = 300;

const numero = new Intl.NumberFormat("es-MX");

export default async function PaginaConocimiento() {
  const dueno = await requerirDueno();
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("conocimientos")
    .select("id, tipo, titulo, contenido, estado, activo, archivo_nombre, actualizado_en")
    .order("tipo")
    .order("titulo");
  const entradas = (data ?? []).map((e) => ({ ...e, tipo: e.tipo as TipoConocimiento }));

  const enUso = armarBaseConocimiento(entradas.filter((e) => e.activo && e.estado === "lista"));
  const caracteres = enUso.texto.length;

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold">Base de conocimientos</h2>
        <p className="mt-1 text-sm text-slate-600">
          Todo lo que el agente puede contestar además del catálogo: preguntas frecuentes, políticas y documentos. Si algo no
          está aquí, el agente no lo inventa: le dice al prospecto que lo confirma con su asesor.
        </p>
        <p className="mt-3 text-sm text-slate-700">
          En uso: <span className="font-medium">{enUso.incluidas}</span> de {entradas.length} entradas ·{" "}
          {numero.format(caracteres)} de {numero.format(LIMITE_BASE)} caracteres.
        </p>
        {enUso.omitidas > 0 ? (
          <div className="mt-3">
            <Aviso tipo="error">
              {enUso.omitidas} entrada(s) activas no caben y el agente no las ve. Desactiva o resume las que menos se usen.
            </Aviso>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="mb-4 text-base font-semibold">Agregar pregunta o política</h3>
          <FormularioEntrada agregar={agregarEntrada} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="mb-1 text-base font-semibold">Subir documentos</h3>
          <p className="mb-4 text-sm text-slate-600">
            Claude lee cada PDF una vez y guarda el texto útil. Revísalo después: lo que quede ahí es lo que el agente sabrá.
          </p>
          <SubirPdf inmobiliariaId={dueno.inmobiliariaId} registrar={registrarDocumento} />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-200 px-5 py-4 text-base font-semibold">Lo que sabe tu agente</h3>
        {entradas.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-600">
            Todavía no hay nada. Empieza por las 5 preguntas que más te hacen los prospectos y tu política de apartado.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {entradas.map((e) => (
              <li key={e.id} className="px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                      {ETIQUETA_TIPO_CONOCIMIENTO[e.tipo]}
                      {e.archivo_nombre ? ` · ${e.archivo_nombre}` : ""}
                    </p>
                    <p className={`mt-0.5 font-medium ${e.activo ? "text-slate-900" : "text-slate-500 line-through"}`}>{e.titulo}</p>
                    {e.estado === "procesando" ? (
                      <p className="mt-1 text-sm text-marca-700">Leyendo el PDF… recarga en un minuto.</p>
                    ) : e.estado === "error" ? (
                      <p className="mt-1 text-sm text-red-700">No se pudo leer el PDF.</p>
                    ) : (
                      <p className="mt-1 line-clamp-2 text-sm text-slate-600">{e.contenido}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {e.tipo === "documento" && e.estado !== "procesando" ? (
                      <form action={releerDocumento.bind(null, e.id)}>
                        <BotonEnviar variante="secundario" textoEnviando="Leyendo…">
                          Volver a leer
                        </BotonEnviar>
                      </form>
                    ) : null}
                    <form action={cambiarActivo.bind(null, e.id, !e.activo)}>
                      <BotonEnviar variante="secundario" textoEnviando="…">
                        {e.activo ? "Desactivar" : "Activar"}
                      </BotonEnviar>
                    </form>
                    <form action={borrarEntrada.bind(null, e.id)}>
                      <BotonEnviar variante="secundario" textoEnviando="Borrando…" className="!text-red-700">
                        Borrar
                      </BotonEnviar>
                    </form>
                  </div>
                </div>
                {e.estado === "lista" ? (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-medium text-marca-700">Ver y editar</summary>
                    <EditarEntrada titulo={e.titulo} contenido={e.contenido} guardar={editarEntrada.bind(null, e.id)} />
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
