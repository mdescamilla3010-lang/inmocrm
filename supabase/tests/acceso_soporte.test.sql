-- =============================================================================
-- Acceso de soporte: el usuario de Capta sólo ve datos con autorización
-- vigente del dueño, no puede darse acceso a sí mismo y es invisible al equipo.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

insert into auth.users (id, email) values
  ('5a000000-0000-0000-0000-000000000001', 'duena@soporte.mx'),
  ('5a000000-0000-0000-0000-000000000002', 'asesor@soporte.mx'),
  ('5a000000-0000-0000-0000-000000000003', 'soporte+uno@capta.mx'),
  ('5a000000-0000-0000-0000-000000000009', 'otra@soporte.mx');
insert into inmobiliarias (id, nombre, slug) values
  ('5aaaaaaa-0000-0000-0000-000000000000', 'Con soporte', 'con-soporte'),
  ('5abbbbbb-0000-0000-0000-000000000000', 'Otra', 'otra-soporte');
insert into usuarios (id, inmobiliaria_id, rol, nombre, email, recibe_leads, es_soporte) values
  ('5a000000-0000-0000-0000-000000000001', '5aaaaaaa-0000-0000-0000-000000000000', 'dueno', 'Dueña', 'duena@soporte.mx', true, false),
  ('5a000000-0000-0000-0000-000000000002', '5aaaaaaa-0000-0000-0000-000000000000', 'asesor', 'Asesor', 'asesor@soporte.mx', true, false),
  ('5a000000-0000-0000-0000-000000000003', '5aaaaaaa-0000-0000-0000-000000000000', 'dueno', 'Soporte Capta', 'soporte+uno@capta.mx', false, true),
  ('5a000000-0000-0000-0000-000000000009', '5abbbbbb-0000-0000-0000-000000000000', 'dueno', 'Otra', 'otra@soporte.mx', true, false);
insert into leads (inmobiliaria_id, nombre, telefono, fuente) values
  ('5aaaaaaa-0000-0000-0000-000000000000', 'Prospecto', '+525511111111', 'manual');

select throws_ok(
  $$insert into accesos_soporte (inmobiliaria_id, expira_en) values
    ('5aaaaaaa-0000-0000-0000-000000000000', now() + interval '8 days')$$,
  '23514', null, 'una autorización dura máximo 7 días');

set local role authenticated;

-- Sin autorización, el usuario de soporte no ve nada.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000003"}';
select is((select count(*) from leads)::int, 0, 'sin autorización soporte no ve leads');
select is((select count(*) from inmobiliarias)::int, 0, 'ni la inmobiliaria');

-- Un asesor no puede autorizar.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000002"}';
select throws_ok(
  $$insert into accesos_soporte (inmobiliaria_id, otorgado_por, expira_en) values
    ('5aaaaaaa-0000-0000-0000-000000000000', '5a000000-0000-0000-0000-000000000002', now() + interval '1 day')$$,
  '42501', null, 'un asesor no autoriza soporte');

-- La dueña autoriza 24 h; no ve al usuario de soporte en su equipo.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000001"}';
select lives_ok(
  $$insert into accesos_soporte (id, inmobiliaria_id, otorgado_por, motivo, expira_en) values
    ('5acccccc-0000-0000-0000-000000000000', '5aaaaaaa-0000-0000-0000-000000000000',
     '5a000000-0000-0000-0000-000000000001', 'Cargar catálogo', now() + interval '1 day')$$,
  'la dueña autoriza el acceso');
select is((select count(*) from usuarios)::int, 2, 'el usuario de soporte no aparece en el equipo');
update usuarios set nombre = 'X' where id = '5a000000-0000-0000-0000-000000000003';
reset role;
select is((select nombre from usuarios where id = '5a000000-0000-0000-0000-000000000003'), 'Soporte Capta',
  'la dueña no puede modificar al usuario de soporte');
set local role authenticated;
select throws_ok(
  $$update usuarios set es_soporte = true where id = '5a000000-0000-0000-0000-000000000002'$$,
  'P0001', null, 'nadie convierte a un miembro en soporte');

-- Con autorización vigente soporte trabaja como dueño, pero no se extiende el acceso.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000003"}';
select is((select count(*) from leads)::int, 1, 'con autorización soporte ve los leads');
select throws_ok(
  $$insert into accesos_soporte (inmobiliaria_id, otorgado_por, expira_en) values
    ('5aaaaaaa-0000-0000-0000-000000000000', '5a000000-0000-0000-0000-000000000003', now() + interval '7 days')$$,
  '42501', null, 'soporte no puede darse más acceso');

-- Otra inmobiliaria no ve las autorizaciones ajenas.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000009"}';
select is((select count(*) from accesos_soporte)::int, 0, 'otra inmobiliaria no ve autorizaciones ajenas');

-- La dueña revoca y soporte pierde el acceso en la siguiente consulta.
set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000001"}';
select lives_ok(
  $$update accesos_soporte set revocado_en = now(), revocado_por = '5a000000-0000-0000-0000-000000000001'
    where id = '5acccccc-0000-0000-0000-000000000000'$$,
  'la dueña revoca el acceso');
select throws_ok(
  $$update accesos_soporte set expira_en = now() + interval '2 days' where id = '5acccccc-0000-0000-0000-000000000000'$$,
  '42501', null, 'nadie alarga una autorización existente');

set local request.jwt.claims = '{"sub":"5a000000-0000-0000-0000-000000000003"}';
select is((select count(*) from leads)::int, 0, 'tras revocar, soporte ya no ve nada');

select * from finish();
rollback;
