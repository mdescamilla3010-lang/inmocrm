-- =============================================================================
-- Fase 7 · Oportunidades: una tarjeta por cada prospecto + propiedad.
--
-- Un lead puede interesarse en varias propiedades; cada interés es una
-- oportunidad con su propia etapa. Las oportunidades nacen y avanzan solas:
--   · el lead llega por el anuncio de una propiedad (propiedad_interes_id),
--   · el agente le manda fotos de una propiedad (registrar_interes_propiedad),
--   · se agenda, realiza o cancela una cita de esa propiedad,
--   · el lead avanza (en conversación, calificado) o se pierde/descarta.
-- La automatización sólo avanza etapas (nunca retrocede) y no toca las
-- oportunidades ganadas o perdidas; un asesor puede moverlas a mano.
-- La única excepción: cancelar la última cita activa regresa "cita agendada"
-- a "calificado".
-- =============================================================================

create type public.etapa_oportunidad as enum (
  'nuevo', 'en_conversacion', 'calificado', 'cita_agendada', 'visita_realizada', 'ganado', 'perdido'
);

create table public.oportunidades (
  id                 uuid primary key default gen_random_uuid(),
  inmobiliaria_id    uuid not null references public.inmobiliarias (id) on delete cascade,
  lead_id            uuid not null,
  propiedad_id       uuid not null,
  etapa              public.etapa_oportunidad not null default 'nuevo',
  origen             text not null check (origen in ('anuncio', 'interes', 'cita', 'manual')),
  motivo_perdida     text,
  etapa_cambiada_en  timestamptz not null default now(),
  creado_en          timestamptz not null default now(),
  actualizado_en     timestamptz not null default now(),
  unique (inmobiliaria_id, id),
  unique (inmobiliaria_id, lead_id, propiedad_id),
  foreign key (inmobiliaria_id, lead_id)
    references public.leads (inmobiliaria_id, id) on delete cascade,
  foreign key (inmobiliaria_id, propiedad_id)
    references public.propiedades (inmobiliaria_id, id) on delete cascade
);
create index oportunidades_tablero_idx   on public.oportunidades (inmobiliaria_id, etapa, etapa_cambiada_en desc);
create index oportunidades_propiedad_idx on public.oportunidades (inmobiliaria_id, propiedad_id, etapa);
create index oportunidades_lead_idx      on public.oportunidades (inmobiliaria_id, lead_id);

create trigger set_actualizado_en before update on public.oportunidades
  for each row execute function app.set_actualizado_en();

create or replace function app.marcar_cambio_etapa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.etapa is distinct from old.etapa then
    new.etapa_cambiada_en := now();
  end if;
  return new;
end;
$$;
create trigger marcar_cambio_etapa before update on public.oportunidades
  for each row execute function app.marcar_cambio_etapa();

-- -----------------------------------------------------------------------------
-- RLS: igual que los leads. El dueño ve todo; el asesor, las de sus leads.
-- (La subconsulta a leads aplica a su vez la RLS de leads.)
-- -----------------------------------------------------------------------------
alter table public.oportunidades enable row level security;

create policy "oportunidades: ver" on public.oportunidades
  for select to authenticated
  using (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and exists (select 1 from public.leads l where l.id = lead_id)
  );

create policy "oportunidades: crear" on public.oportunidades
  for insert to authenticated
  with check (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and exists (select 1 from public.leads l where l.id = lead_id)
  );

create policy "oportunidades: editar" on public.oportunidades
  for update to authenticated
  using (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and exists (select 1 from public.leads l where l.id = lead_id)
  )
  with check (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and exists (select 1 from public.leads l where l.id = lead_id)
  );

create policy "oportunidades: dueño borra" on public.oportunidades
  for delete to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));

-- -----------------------------------------------------------------------------
-- Reglas de etapa
-- -----------------------------------------------------------------------------
create or replace function app.etapa_orden(p_etapa public.etapa_oportunidad)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_etapa
    when 'nuevo' then 1
    when 'en_conversacion' then 2
    when 'calificado' then 3
    when 'cita_agendada' then 4
    when 'visita_realizada' then 5
    else 6  -- ganado y perdido: terminales
  end;
$$;

-- Etapa que el avance del lead implica para todas sus propiedades. Más allá de
-- "calificado" el avance depende de la propiedad (sus citas), no del lead.
create or replace function app.etapa_desde_lead(p_estado public.estado_lead)
returns public.etapa_oportunidad
language sql
immutable
set search_path = ''
as $$
  select case p_estado
    when 'nuevo' then 'nuevo'::public.etapa_oportunidad
    when 'en_conversacion' then 'en_conversacion'::public.etapa_oportunidad
    when 'perdido' then 'perdido'::public.etapa_oportunidad
    when 'descartado' then 'perdido'::public.etapa_oportunidad
    else 'calificado'::public.etapa_oportunidad
  end;
$$;

-- Crea la oportunidad si no existe o la avanza a p_etapa si va más atrás.
-- Sin p_etapa, nace en la etapa que implica el estado actual del lead.
create or replace function app.asegurar_oportunidad(
  p_inmobiliaria_id uuid, p_lead_id uuid, p_propiedad_id uuid, p_origen text,
  p_etapa public.etapa_oportunidad default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_etapa public.etapa_oportunidad := p_etapa;
begin
  if v_etapa is null then
    select app.etapa_desde_lead(l.estado) into v_etapa
    from public.leads l
    where l.inmobiliaria_id = p_inmobiliaria_id and l.id = p_lead_id;
    if v_etapa is null then
      return;  -- el lead no existe en esa inmobiliaria
    end if;
  end if;

  insert into public.oportunidades as o (inmobiliaria_id, lead_id, propiedad_id, origen, etapa)
  values (p_inmobiliaria_id, p_lead_id, p_propiedad_id, p_origen, v_etapa)
  on conflict (inmobiliaria_id, lead_id, propiedad_id) do update
    set etapa = excluded.etapa
    where o.etapa not in ('ganado', 'perdido')
      and app.etapa_orden(o.etapa) < app.etapa_orden(excluded.etapa);
end;
$$;

-- Para el agente (cliente de servicio): el prospecto mostró interés en una
-- propiedad (pidió fotos). Valida que la propiedad sea de esa inmobiliaria.
create or replace function public.registrar_interes_propiedad(
  p_inmobiliaria_id uuid, p_lead_id uuid, p_propiedad_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.propiedades p
             where p.inmobiliaria_id = p_inmobiliaria_id and p.id = p_propiedad_id) then
    perform app.asegurar_oportunidad(p_inmobiliaria_id, p_lead_id, p_propiedad_id, 'interes');
  end if;
end;
$$;
revoke execute on function public.registrar_interes_propiedad(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.registrar_interes_propiedad(uuid, uuid, uuid) to service_role;

-- -----------------------------------------------------------------------------
-- Automatización
-- -----------------------------------------------------------------------------

-- El lead llegó (o se ligó después) al anuncio de una propiedad.
create or replace function app.oportunidad_por_anuncio()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.propiedad_interes_id is not null
     and (tg_op = 'INSERT' or new.propiedad_interes_id is distinct from old.propiedad_interes_id) then
    perform app.asegurar_oportunidad(new.inmobiliaria_id, new.id, new.propiedad_interes_id, 'anuncio');
  end if;
  return null;
end;
$$;
create trigger oportunidad_por_anuncio
  after insert or update of propiedad_interes_id on public.leads
  for each row execute function app.oportunidad_por_anuncio();

-- El estado del lead empuja a todas sus oportunidades abiertas.
create or replace function app.oportunidades_por_estado_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_etapa public.etapa_oportunidad;
begin
  if new.estado is not distinct from old.estado then
    return null;
  end if;
  v_etapa := app.etapa_desde_lead(new.estado);
  update public.oportunidades o
     set etapa = v_etapa
   where o.inmobiliaria_id = new.inmobiliaria_id
     and o.lead_id = new.id
     and o.etapa not in ('ganado', 'perdido')
     and (v_etapa = 'perdido' or app.etapa_orden(o.etapa) < app.etapa_orden(v_etapa));
  return null;
end;
$$;
create trigger oportunidades_por_estado_lead
  after update of estado on public.leads
  for each row execute function app.oportunidades_por_estado_lead();

-- Las citas de una propiedad mueven su oportunidad.
create or replace function app.oportunidad_por_cita()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.propiedad_id is null then
    return null;
  end if;

  if new.estado in ('programada', 'confirmada') then
    perform app.asegurar_oportunidad(new.inmobiliaria_id, new.lead_id, new.propiedad_id, 'cita', 'cita_agendada');
  elsif new.estado = 'realizada' then
    perform app.asegurar_oportunidad(new.inmobiliaria_id, new.lead_id, new.propiedad_id, 'cita', 'visita_realizada');
  elsif new.estado in ('cancelada', 'no_asistio') then
    -- Sin otra cita activa de esa propiedad, la oportunidad vuelve a calificado.
    update public.oportunidades o
       set etapa = 'calificado'
     where o.inmobiliaria_id = new.inmobiliaria_id
       and o.lead_id = new.lead_id
       and o.propiedad_id = new.propiedad_id
       and o.etapa = 'cita_agendada'
       and not exists (
         select 1 from public.citas c
          where c.inmobiliaria_id = new.inmobiliaria_id
            and c.lead_id = new.lead_id
            and c.propiedad_id = new.propiedad_id
            and c.id <> new.id
            and c.estado in ('programada', 'confirmada'));
  end if;
  return null;
end;
$$;
create trigger oportunidad_por_cita
  after insert or update of estado, propiedad_id on public.citas
  for each row execute function app.oportunidad_por_cita();

-- Funciones internas: nadie las ejecuta directamente (ver endurecimiento).
revoke execute on function
  app.marcar_cambio_etapa(), app.etapa_orden(public.etapa_oportunidad),
  app.etapa_desde_lead(public.estado_lead),
  app.asegurar_oportunidad(uuid, uuid, uuid, text, public.etapa_oportunidad),
  app.oportunidad_por_anuncio(), app.oportunidades_por_estado_lead(), app.oportunidad_por_cita()
from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Datos existentes: anuncios de origen y citas con propiedad.
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in select l.inmobiliaria_id, l.id, l.propiedad_interes_id from public.leads l
           where l.propiedad_interes_id is not null loop
    perform app.asegurar_oportunidad(r.inmobiliaria_id, r.id, r.propiedad_interes_id, 'anuncio');
  end loop;

  for r in select c.inmobiliaria_id, c.lead_id, c.propiedad_id, c.estado from public.citas c
           where c.propiedad_id is not null and c.estado in ('programada', 'confirmada', 'realizada')
           order by c.inicio loop
    perform app.asegurar_oportunidad(r.inmobiliaria_id, r.lead_id, r.propiedad_id, 'cita',
      case when r.estado = 'realizada' then 'visita_realizada'::public.etapa_oportunidad
           else 'cita_agendada'::public.etapa_oportunidad end);
  end loop;
end;
$$;
