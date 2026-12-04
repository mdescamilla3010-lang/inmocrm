import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { LogoCapta } from "@/components/marca/logo-capta";
import { Aviso } from "@/components/ui/aviso";
import { BotonEnviar } from "@/components/ui/boton-enviar";
import { obtenerSesion } from "@/lib/auth/sesion";
import { formatearFechaHora } from "@/lib/formato";
import { tiempoRestante } from "@/lib/soporte/acceso";
import { personaDeSoporte } from "@/lib/soporte/servidor";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { entrarComoSoporte } from "./acciones";

export const metadata: Metadata = { title: "Consola de soporte" };

const ERRORES: Record<string, string> = {
  vencido: "Esa autorización ya venció o el dueño la quitó.",
  acceso: "Autorización no válida.",
  preparar: "No pudimos abrir la cuenta. Revisa SOPORTE_CORREO_BASE y vuelve a intentar.",
};

export default async function ConsolaSoporte({ searchParams }: PageProps<"/soporte">) {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const admin = crearClienteAdmin();
  const persona = await personaDeSoporte(admin, sesion.authId);
  // A quien no es del equipo de Capta esta página no existe.
  if (!persona) notFound();

  const { error } = await searchParams;
  const ahora = new Date();
  // Excepción documentada a "filtrar por inmobiliaria_id": la consola es de la
  // plataforma y sólo lista autorizaciones vigentes que los dueños dieron.
  const { data: accesos } = await admin
    .from("accesos_soporte")
    .select("id, motivo, expira_en, inmobiliarias(nombre, zona_horaria)")
    .is("revocado_en", null)
    .gt("expira_en", ahora.toISOString())
    .order("expira_en");

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <LogoCapta className="text-2xl" />
        <p className="text-sm text-slate-600">Soporte · {persona}</p>
      </div>
      <div>
        <h1 className="text-xl font-semibold">Cuentas que te dieron acceso</h1>
        <p className="mt-1 text-sm text-slate-600">
          Al entrar, este navegador cambia a la cuenta del cliente. Usa una ventana de incógnito para no cerrar tu propia
          sesión. Cada entrada queda registrada y el cliente la ve.
        </p>
      </div>
      {typeof error === "string" && ERRORES[error] ? <Aviso tipo="error">{ERRORES[error]}</Aviso> : null}
      {accesos?.length ? (
        <ul className="space-y-3">
          {accesos.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{a.inmobiliarias?.nombre ?? "Inmobiliaria"}</p>
                <p className="text-sm text-slate-600">
                  {tiempoRestante(a.expira_en, ahora)} · vence{" "}
                  {formatearFechaHora(a.expira_en, a.inmobiliarias?.zona_horaria ?? "America/Mexico_City")}
                </p>
                {a.motivo ? <p className="mt-1 text-sm text-slate-700">“{a.motivo}”</p> : null}
              </div>
              <form action={entrarComoSoporte}>
                <input type="hidden" name="acceso_id" value={a.id} />
                <BotonEnviar textoEnviando="Entrando…">Entrar a la cuenta</BotonEnviar>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <Aviso tipo="info">Ningún cliente tiene un acceso de soporte vigente.</Aviso>
      )}
    </main>
  );
}
