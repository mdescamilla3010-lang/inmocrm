import { BotonEnviar } from "@/components/ui/boton-enviar";
import { LogoCapta } from "@/components/marca/logo-capta";
import { AvisoPrimerosPasos } from "@/components/panel/aviso-primeros-pasos";
import { Navegacion } from "@/components/panel/navegacion";
import { cerrarSesion } from "@/app/acciones-sesion";
import { ETIQUETA_ROL, navegacionPara } from "@/lib/auth/permisos";
import { requerirUsuario } from "@/lib/auth/sesion";
import { cargarPrimerosPasos } from "@/lib/primeros-pasos/cargar";
import { crearClienteServidor } from "@/lib/supabase/server";

export default async function LayoutPanel({ children }: LayoutProps<"/">) {
  const usuario = await requerirUsuario();
  const items = navegacionPara(usuario.rol).map(({ href, etiqueta }) => ({ href, etiqueta }));
  // Sólo el dueño configura; a los asesores no se les muestra el asistente.
  const pasos = usuario.rol === "dueno" ? await cargarPrimerosPasos(await crearClienteServidor(), usuario.inmobiliariaId) : null;

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-slate-200 bg-white md:flex md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0">
        <div className="px-4 pt-4 md:px-5 md:pt-6">
          <LogoCapta className="text-xl" />
          <p className="mt-2 truncate text-sm text-slate-600" title={usuario.inmobiliaria.nombre}>
            {usuario.inmobiliaria.nombre}
          </p>
        </div>
        <div className="px-2 py-3 md:flex-1 md:px-3 md:py-6">
          <Navegacion items={items} />
        </div>
        <div className="hidden border-t border-slate-200 p-4 md:block">
          <p className="truncate text-sm font-medium">{usuario.nombre}</p>
          <p className="text-xs text-slate-500">{ETIQUETA_ROL[usuario.rol]}</p>
          <form action={cerrarSesion} className="mt-3">
            <BotonEnviar variante="secundario" textoEnviando="Saliendo…" className="w-full">
              Cerrar sesión
            </BotonEnviar>
          </form>
        </div>
      </aside>
      <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
        {usuario.esSoporte ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-oro/40 bg-oro/10 px-4 py-3 text-sm text-slate-800"
          >
            <span>
              Estás dentro de <strong>{usuario.inmobiliaria.nombre}</strong> como soporte de Capta. Todo lo que hagas queda
              registrado.
            </span>
            <form action={cerrarSesion}>
              <button type="submit" className="font-semibold text-slate-900 underline underline-offset-2">
                Salir de la cuenta
              </button>
            </form>
          </div>
        ) : null}
        {pasos && !pasos.completo && pasos.siguiente ? (
          <AvisoPrimerosPasos hechos={pasos.hechos} total={pasos.total} siguiente={pasos.siguiente.titulo} />
        ) : null}
        {children}
      </main>
    </div>
  );
}
