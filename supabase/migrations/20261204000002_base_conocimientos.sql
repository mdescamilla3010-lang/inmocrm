-- =============================================================================
-- Fase 7 · Base de conocimientos de cada inmobiliaria.
--
-- Preguntas frecuentes, políticas (apartado, enganche, mascotas,
-- mantenimiento…) y documentos PDF (listas de precios, reglamentos). El agente
-- la recibe en su prompt de sistema y sólo afirma lo que está aquí o en el
-- catálogo. Los PDF los transcribe Claude a texto una vez, al subirlos.
-- =============================================================================

create table public.conocimientos (
  id               uuid primary key default gen_random_uuid(),
  inmobiliaria_id  uuid not null references public.inmobiliarias (id) on delete cascade,
  tipo             text not null check (tipo in ('pregunta', 'politica', 'documento')),
  titulo           text not null check (char_length(titulo) between 1 and 200),
  contenido        text not null default '' check (char_length(contenido) <= 60000),
  archivo_ruta     text,
  archivo_nombre   text,
  estado           text not null default 'lista' check (estado in ('lista', 'procesando', 'error')),
  activo           boolean not null default true,
  creado_por       uuid,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  unique (inmobiliaria_id, id),
  check ((tipo = 'documento') = (archivo_ruta is not null)),
  foreign key (inmobiliaria_id, creado_por)
    references public.usuarios (inmobiliaria_id, id) on delete set null (creado_por)
);
create index conocimientos_inmobiliaria_idx on public.conocimientos (inmobiliaria_id, activo, tipo);

create trigger set_actualizado_en before update on public.conocimientos
  for each row execute function app.set_actualizado_en();

-- Todo el equipo la consulta; sólo el dueño la edita (es configuración).
alter table public.conocimientos enable row level security;

create policy "conocimientos: ver" on public.conocimientos
  for select to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()));

create policy "conocimientos: dueño crea" on public.conocimientos
  for insert to authenticated
  with check (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));

create policy "conocimientos: dueño edita" on public.conocimientos
  for update to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()))
  with check (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));

create policy "conocimientos: dueño borra" on public.conocimientos
  for delete to authenticated
  using (inmobiliaria_id = (select app.inmobiliaria_id()) and (select app.es_dueno()));

-- -----------------------------------------------------------------------------
-- Storage privado para los PDF: <inmobiliaria_id>/<archivo>. Sólo el dueño
-- sube y borra; el equipo puede descargarlos. El servidor los lee con la llave
-- de servicio para transcribirlos.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conocimiento', 'conocimiento', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy "conocimiento: dueño sube" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'conocimiento'
    and (storage.foldername(name))[1] = (select app.inmobiliaria_id())::text
    and (select app.es_dueno())
  );

create policy "conocimiento: equipo descarga" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'conocimiento'
    and (storage.foldername(name))[1] = (select app.inmobiliaria_id())::text
  );

create policy "conocimiento: dueño borra" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'conocimiento'
    and (storage.foldername(name))[1] = (select app.inmobiliaria_id())::text
    and (select app.es_dueno())
  );
