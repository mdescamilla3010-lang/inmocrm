import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { avance, calcularPasos, type ConteosConfiguracion } from "./pasos";

type Cliente = SupabaseClient<Database>;

const PORTALES = ["inmuebles24", "lamudi", "vivanuncios"] as const;

/**
 * Lee lo necesario para el asistente con el cliente de sesión del dueño (RLS
 * limita todo a su inmobiliaria). Sólo conteos: es barato aunque corra en el
 * layout del panel.
 */
export async function cargarPrimerosPasos(supabase: Cliente, inmobiliariaId: string) {
  const contar = (r: { count: number | null }) => r.count ?? 0;
  const [usuarios, zonas, inmo, fotos, conocimientos, integraciones, portales] = await Promise.all([
    supabase.from("usuarios").select("id", { count: "exact", head: true }).eq("activo", true),
    supabase.from("zonas").select("id", { count: "exact", head: true }),
    supabase.from("inmobiliarias").select("agente_instrucciones").eq("id", inmobiliariaId).maybeSingle(),
    supabase.from("propiedad_fotos").select("propiedad_id").limit(500),
    supabase.from("conocimientos").select("id", { count: "exact", head: true }).eq("activo", true),
    supabase.from("integraciones").select("proveedor").eq("activa", true),
    supabase.from("leads").select("id", { count: "exact", head: true }).in("fuente", [...PORTALES]),
  ]);

  const proveedores = (integraciones.data ?? []).map((i) => i.proveedor);
  const conteos: ConteosConfiguracion = {
    usuariosActivos: contar(usuarios),
    zonas: contar(zonas),
    instruccionesAgente: Boolean(inmo.data?.agente_instrucciones?.trim()),
    propiedadesConFotos: new Set((fotos.data ?? []).map((f) => f.propiedad_id)).size,
    conocimientosActivos: contar(conocimientos),
    whatsappConectado: proveedores.includes("whatsapp_cloud") || proveedores.includes("twilio"),
    calendariosConectados: proveedores.filter((p) => p === "google_calendar").length,
    metaConectado: proveedores.includes("meta_leads"),
    leadsDePortales: contar(portales),
  };
  const pasos = calcularPasos(conteos);
  return { pasos, ...avance(pasos) };
}
