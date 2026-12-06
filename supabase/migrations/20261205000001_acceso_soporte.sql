-- =============================================================================
-- Acceso de soporte autorizado
--
-- El equipo de Capta sólo entra a la cuenta de una inmobiliaria si su dueño lo
-- autoriza, por tiempo limitado (máx. 7 días) y puede quitarlo en cualquier
-- momento. Cada inmobiliaria tiene un usuario "sombra" de soporte (rol dueño,
-- no recibe leads, invisible para el equipo) con el que entra el personal de
-- Capta. Así todas las políticas, FKs y bitácoras siguen funcionando igual.
--
-- La autorización se revisa en vivo en app.inmobiliaria_id()/app.rol(): al
-- vencer o revocarse, el usuario de soporte deja de ver cualquier dato en la
-- siguiente consulta, sin depender de un cron ni de cerrar su sesión.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Personal de Capta (plataforma, no pertenece a ninguna inmobiliaria). Sólo se
-- administra con SQL / service_role.
-- -----------------------------------------------------------------------------
create table public.equipo_soporte (
  auth_id    uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null check (length(trim(nombre)) between 1 and 120),
  creado_en  timestamptz not null default now()
);
alter table public.equipo_soporte enable row level security;
revoke all on public.equipo_soporte from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Usuario de soporte por inmobiliaria
-- -----------------------------------------------------------------------------
alter table public.usuarios
  add column es_soporte boolean not null default false,
  add constraint usuarios_soporte_es_dueno_sin_leads
    check (not es_soporte or (rol = 'dueno' and not recibe_leads));
create unique index usuarios_un_soporte_por_inmobiliaria
  on public.usuarios (inmobiliaria_id) where es_soporte;

-- -----------------------------------------------------------------------------
-- Autorizaciones que da el dueño
-- -----------------------------------------------------------------------------
create table public.accesos_soporte (
  id               uuid primary key default gen_random_uuid(),
  inmobiliaria_id  uuid not null references public.inmobiliarias (id) on delete cascade,
  otorgado_por     uuid,
  motivo           text check (motivo is null or length(motivo) <= 500),
  expira_en        timestamptz not null,
  revocado_en      timestamptz,
  revocado_por     uuid,
  creado_en        timestamptz not null default now(),
  unique (inmobiliaria_id, id),
  foreign key (inmobiliaria_id, otorgado_por)
    references public.usuarios (inmobiliaria_id, id) on delete set null (otorgado_por),
  foreign key (inmobiliaria_id, revocado_por)
    references public.usuarios (inmobiliaria_id, id) on delete set null (revocado_por),
  check (expira_en > creado_en and expira_en <= creado_en + interval '7 days 1 minute')
);
create index accesos_soporte_inmobiliaria_idx
  on public.accesos_soporte (inmobiliaria_id, expira_en desc);

-- Bitácora de cada vez que alguien de Capta entra (la ve el dueño).
create table public.entradas_soporte (
  id               uuid primary key default gen_random_uuid(),
  inmobiliaria_id  uuid not null references public.inmobiliarias (id) on delete cascade,
  acceso_id        uuid not null,
  persona          text not null check (length(persona) between 1 and 120),
  creado_en        timestamptz not null default now(),
  foreign key (inmobiliaria_id, acceso_id)
    references public.accesos_soporte (inmobiliaria_id, id) on delete cascade
);
create index entradas_soporte_inmobiliaria_idx
  on public.entradas_soporte (inmobiliaria_id, creado_en desc);

-- -----------------------------------------------------------------------------
-- Helpers: el usuario de soporte sólo cuenta como miembro con acceso vigente.
-- -----------------------------------------------------------------------------
create or replace function app.acceso_soporte_vigente(p_inmobiliaria_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.accesos_soporte a
    where a.inmobiliaria_id = p_inmobiliaria_id
      and a.revocado_en is null
      and a.expira_en > now()
  )
$$;

create or replace function app.inmobiliaria_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select u.inmobiliaria_id from public.usuarios u
  where u.id = auth.uid() and u.activo
    and (not u.es_soporte or app.acceso_soporte_vigente(u.inmobiliaria_id))
$$;

create or replace function app.rol()
returns public.rol_usuario
language sql stable security definer
set search_path = ''
as $$
  select u.rol from public.usuarios u
  where u.id = auth.uid() and u.activo
    and (not u.es_soporte or app.acceso_soporte_vigente(u.inmobiliaria_id))
$$;

create or replace function app.es_soporte()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select u.es_soporte from public.usuarios u where u.id = auth.uid()), false)
$$;

revoke all on function app.acceso_soporte_vigente(uuid), app.es_soporte() from public, anon;
grant execute on function app.acceso_soporte_vigente(uuid), app.es_soporte() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- El usuario de soporte no aparece en el equipo (listas, asignación, conteos)
-- y nadie con sesión puede crearlo, modificarlo ni convertir a alguien en él.
-- -----------------------------------------------------------------------------
create policy "usuarios: soporte oculto al equipo" on public.usuarios
  as restrictive
  for select to authenticated
  using (not es_soporte or id = (select auth.uid()));

create or replace function app.proteger_usuario_soporte()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then  -- service_role / sistema
    return new;
  end if;
  if new.es_soporte or (tg_op = 'UPDATE' and old.es_soporte) then
    raise exception 'El usuario de soporte sólo lo administra Capta';
  end if;
  return new;
end;
$$;
create trigger proteger_usuario_soporte before insert or update on public.usuarios
  for each row execute function app.proteger_usuario_soporte();

-- -----------------------------------------------------------------------------
-- RLS de autorizaciones y bitácora: sólo el dueño (de verdad, no soporte).
-- -----------------------------------------------------------------------------
alter table public.accesos_soporte  enable row level security;
alter table public.entradas_soporte enable row level security;
revoke all on public.accesos_soporte, public.entradas_soporte from anon;
revoke update on public.accesos_soporte from authenticated;
grant update (revocado_en, revocado_por) on public.accesos_soporte to authenticated;

create policy "accesos_soporte: el dueño ve" on public.accesos_soporte
  for select to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));

create policy "accesos_soporte: el dueño autoriza" on public.accesos_soporte
  for insert to authenticated
  with check (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and (select app.es_dueno())
    and not (select app.es_soporte())
    and otorgado_por = (select auth.uid())
    and revocado_en is null
  );

create policy "accesos_soporte: el dueño revoca" on public.accesos_soporte
  for update to authenticated
  using (
    inmobiliaria_id = (select app.inmobiliaria_id())
    and (select app.es_dueno())
    and not (select app.es_soporte())
    and revocado_en is null
  )
  with check (revocado_en is not null and revocado_por = (select auth.uid()));

create policy "entradas_soporte: el dueño ve" on public.entradas_soporte
  for select to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));
-- insert: sólo la consola de soporte (service_role).
