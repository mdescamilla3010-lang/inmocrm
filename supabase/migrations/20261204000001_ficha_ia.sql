-- =============================================================================
-- Fase 7 · Catálogo inteligente: ficha IA de cada propiedad.
--
-- Claude revisa las fotos y la descripción y escribe una ficha (resumen,
-- espacios, acabados, exteriores, estado, etiquetas para buscar). El dueño la
-- revisa y corrige; el agente la usa para buscar por características y para
-- contestar preguntas de una propiedad sin inventar.
-- Se genera una vez por propiedad (al subir fotos o a pedido), no en cada
-- conversación.
-- =============================================================================

alter table public.propiedades
  add column ficha_ia             jsonb,
  add column ficha_ia_estado      text not null default 'pendiente'
    check (ficha_ia_estado in ('pendiente', 'generando', 'lista', 'error')),
  add column ficha_ia_generada_en timestamptz,
  -- true cuando el dueño la revisó o corrigió: ya no se regenera sola.
  add column ficha_ia_revisada    boolean not null default false;

-- Evita dos generaciones simultáneas de la misma ficha (subidas de fotos
-- seguidas). Devuelve true si este proceso la tomó.
create or replace function public.reclamar_ficha_ia(p_inmobiliaria_id uuid, p_propiedad_id uuid, p_forzar boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tomada boolean;
begin
  update public.propiedades p
     set ficha_ia_estado = 'generando'
   where p.inmobiliaria_id = p_inmobiliaria_id
     and p.id = p_propiedad_id
     and (p.ficha_ia_estado <> 'generando'
          -- una generación colgada (más de 5 min) se puede retomar
          or p.actualizado_en < now() - interval '5 minutes')
     and (p_forzar or not p.ficha_ia_revisada)
  returning true into v_tomada;
  return coalesce(v_tomada, false);
end;
$$;
revoke execute on function public.reclamar_ficha_ia(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.reclamar_ficha_ia(uuid, uuid, boolean) to service_role;
