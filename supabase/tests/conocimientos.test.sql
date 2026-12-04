-- =============================================================================
-- Base de conocimientos: el equipo la ve, sólo el dueño la edita, nada cruza
-- de una inmobiliaria a otra (tabla y archivos).
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(9);

insert into auth.users (id, email) values
  ('9d000000-0000-0000-0000-000000000001', 'duena@kb.mx'),
  ('9d000000-0000-0000-0000-000000000002', 'asesor@kb.mx'),
  ('9d000000-0000-0000-0000-000000000009', 'otra@kb.mx');
insert into inmobiliarias (id, nombre, slug) values
  ('9daaaaaa-0000-0000-0000-000000000000', 'KB', 'base-conocimiento'),
  ('9dbbbbbb-0000-0000-0000-000000000000', 'Otra KB', 'base-conocimiento-otra');
insert into usuarios (id, inmobiliaria_id, rol, nombre, email) values
  ('9d000000-0000-0000-0000-000000000001', '9daaaaaa-0000-0000-0000-000000000000', 'dueno', 'Dueña', 'duena@kb.mx'),
  ('9d000000-0000-0000-0000-000000000002', '9daaaaaa-0000-0000-0000-000000000000', 'asesor', 'Asesor', 'asesor@kb.mx'),
  ('9d000000-0000-0000-0000-000000000009', '9dbbbbbb-0000-0000-0000-000000000000', 'dueno', 'Otra', 'otra@kb.mx');

select throws_ok(
  $$insert into conocimientos (inmobiliaria_id, tipo, titulo, contenido) values
    ('9daaaaaa-0000-0000-0000-000000000000', 'documento', 'Sin archivo', 'x')$$,
  '23514', null, 'un documento siempre tiene archivo');

set local role authenticated;
set local request.jwt.claims = '{"sub":"9d000000-0000-0000-0000-000000000001"}';
select lives_ok(
  $$insert into conocimientos (inmobiliaria_id, tipo, titulo, contenido) values
    ('9daaaaaa-0000-0000-0000-000000000000', 'politica', 'Apartado', '$20,000 reembolsable 7 días')$$,
  'la dueña agrega políticas');
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('conocimiento', '9daaaaaa-0000-0000-0000-000000000000/precios.pdf')$$,
  'la dueña sube PDFs a su carpeta');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('conocimiento', '9dbbbbbb-0000-0000-0000-000000000000/precios.pdf')$$,
  '42501', null, 'pero no a la carpeta de otra inmobiliaria');

set local request.jwt.claims = '{"sub":"9d000000-0000-0000-0000-000000000002"}';
select is((select count(*)::int from conocimientos), 1, 'el asesor consulta la base');
select throws_ok(
  $$insert into conocimientos (inmobiliaria_id, tipo, titulo, contenido) values
    ('9daaaaaa-0000-0000-0000-000000000000', 'pregunta', 'x', 'y')$$,
  '42501', null, 'el asesor no la edita');
update conocimientos set contenido = 'cambiado';
select is((select contenido from conocimientos), '$20,000 reembolsable 7 días', 'el asesor no puede modificarla');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('conocimiento', '9daaaaaa-0000-0000-0000-000000000000/otro.pdf')$$,
  '42501', null, 'el asesor no sube documentos');

set local request.jwt.claims = '{"sub":"9d000000-0000-0000-0000-000000000009"}';
select is((select count(*)::int from conocimientos), 0, 'otra inmobiliaria no ve nada');

reset role;
select * from finish();
rollback;
