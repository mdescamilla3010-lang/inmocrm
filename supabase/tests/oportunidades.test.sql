-- =============================================================================
-- Oportunidades (lead + propiedad): nacen y avanzan solas; RLS como leads.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(17);

insert into auth.users (id, email) values
  ('9b000000-0000-0000-0000-000000000001', 'uno@opo.mx'),
  ('9b000000-0000-0000-0000-000000000002', 'dos@opo.mx'),
  ('9b000000-0000-0000-0000-000000000009', 'otra@opo.mx');
insert into inmobiliarias (id, nombre, slug) values
  ('9baaaaaa-0000-0000-0000-000000000000', 'Opo', 'oportunidades'),
  ('9bbbbbbb-0000-0000-0000-000000000000', 'Otra', 'oportunidades-otra');
insert into usuarios (id, inmobiliaria_id, rol, nombre, email) values
  ('9b000000-0000-0000-0000-000000000001', '9baaaaaa-0000-0000-0000-000000000000', 'asesor', 'Uno', 'uno@opo.mx'),
  ('9b000000-0000-0000-0000-000000000002', '9baaaaaa-0000-0000-0000-000000000000', 'asesor', 'Dos', 'dos@opo.mx'),
  ('9b000000-0000-0000-0000-000000000009', '9bbbbbbb-0000-0000-0000-000000000000', 'dueno', 'Otra', 'otra@opo.mx');
insert into propiedades (id, inmobiliaria_id, titulo, tipo, precio) values
  ('9baaaaaa-0000-0000-0000-0000000000f1', '9baaaaaa-0000-0000-0000-000000000000', 'Casa A', 'casa', 3000000),
  ('9baaaaaa-0000-0000-0000-0000000000f2', '9baaaaaa-0000-0000-0000-000000000000', 'Depa B', 'departamento', 2500000),
  ('9bbbbbbb-0000-0000-0000-0000000000f1', '9bbbbbbb-0000-0000-0000-000000000000', 'Casa ajena', 'casa', 5000000);

-- 1. Llega por el anuncio de la casa A → nace su oportunidad.
insert into leads (id, inmobiliaria_id, nombre, telefono, fuente, asesor_id, propiedad_interes_id) values
  ('9baaaaaa-0000-0000-0000-0000000000a1', '9baaaaaa-0000-0000-0000-000000000000', 'Juan', '+524480000001', 'meta_ads',
   '9b000000-0000-0000-0000-000000000001', '9baaaaaa-0000-0000-0000-0000000000f1'),
  ('9baaaaaa-0000-0000-0000-0000000000a2', '9baaaaaa-0000-0000-0000-000000000000', 'Ana', '+524480000002', 'whatsapp',
   '9b000000-0000-0000-0000-000000000002', null);

select results_eq(
  $$select etapa::text, origen from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1'$$,
  $$values ('nuevo', 'anuncio')$$,
  'un lead que llega por un anuncio crea la oportunidad de esa propiedad');

-- 2. El lead avanza → sus oportunidades avanzan.
update leads set estado = 'calificado' where id = '9baaaaaa-0000-0000-0000-0000000000a1';
select is((select etapa::text from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1'),
  'calificado', 'calificar al lead avanza sus oportunidades');

-- 3. Pide fotos del depa B → nace en la etapa del lead.
select registrar_interes_propiedad('9baaaaaa-0000-0000-0000-000000000000',
  '9baaaaaa-0000-0000-0000-0000000000a1', '9baaaaaa-0000-0000-0000-0000000000f2');
select results_eq(
  $$select etapa::text, origen from oportunidades
    where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1' and propiedad_id = '9baaaaaa-0000-0000-0000-0000000000f2'$$,
  $$values ('calificado', 'interes')$$,
  'el interés en otra propiedad crea una segunda tarjeta, en la etapa del lead');

select registrar_interes_propiedad('9baaaaaa-0000-0000-0000-000000000000',
  '9baaaaaa-0000-0000-0000-0000000000a1', '9baaaaaa-0000-0000-0000-0000000000f2');
select is((select count(*)::int from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1'),
  2, 'registrar el mismo interés dos veces no duplica la tarjeta');

select registrar_interes_propiedad('9baaaaaa-0000-0000-0000-000000000000',
  '9baaaaaa-0000-0000-0000-0000000000a1', '9bbbbbbb-0000-0000-0000-0000000000f1');
select is((select count(*)::int from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1'),
  2, 'no se registra interés en una propiedad de otra inmobiliaria');

-- 4. Cita del depa B: sólo esa tarjeta pasa a cita agendada.
insert into citas (id, inmobiliaria_id, lead_id, asesor_id, propiedad_id, inicio, fin) values
  ('9baaaaaa-0000-0000-0000-0000000000c1', '9baaaaaa-0000-0000-0000-000000000000', '9baaaaaa-0000-0000-0000-0000000000a1',
   '9b000000-0000-0000-0000-000000000001', '9baaaaaa-0000-0000-0000-0000000000f2', '2026-12-10 16:00Z', '2026-12-10 17:00Z');
select results_eq(
  $$select propiedad_id::text, etapa::text from oportunidades
    where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1' order by propiedad_id$$,
  $$values ('9baaaaaa-0000-0000-0000-0000000000f1', 'calificado'), ('9baaaaaa-0000-0000-0000-0000000000f2', 'cita_agendada')$$,
  'la cita mueve sólo la tarjeta de su propiedad');

-- 5. Cancelar la última cita activa la regresa a calificado.
update citas set estado = 'cancelada' where id = '9baaaaaa-0000-0000-0000-0000000000c1';
select is((select etapa::text from oportunidades where propiedad_id = '9baaaaaa-0000-0000-0000-0000000000f2'),
  'calificado', 'cancelar la única cita regresa la tarjeta a calificado');

-- 6. Nueva cita y visita realizada.
insert into citas (id, inmobiliaria_id, lead_id, asesor_id, propiedad_id, inicio, fin) values
  ('9baaaaaa-0000-0000-0000-0000000000c2', '9baaaaaa-0000-0000-0000-000000000000', '9baaaaaa-0000-0000-0000-0000000000a1',
   '9b000000-0000-0000-0000-000000000001', '9baaaaaa-0000-0000-0000-0000000000f2', '2026-12-11 16:00Z', '2026-12-11 17:00Z');
update citas set estado = 'realizada' where id = '9baaaaaa-0000-0000-0000-0000000000c2';
select is((select etapa::text from oportunidades where propiedad_id = '9baaaaaa-0000-0000-0000-0000000000f2'),
  'visita_realizada', 'la visita realizada avanza la tarjeta');

-- 7. La automatización nunca retrocede.
update leads set estado = 'en_conversacion' where id = '9baaaaaa-0000-0000-0000-0000000000a1';
select results_eq(
  $$select etapa::text from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1' order by propiedad_id$$,
  $$values ('calificado'), ('visita_realizada')$$,
  'un retroceso del lead no regresa las tarjetas');

select isnt(
  (select etapa_cambiada_en from oportunidades where propiedad_id = '9baaaaaa-0000-0000-0000-0000000000f2'),
  null, 'se registra cuándo cambió de etapa');

-- 8. Ganada a mano; al perder el lead, las abiertas se pierden y la ganada no.
update oportunidades set etapa = 'ganado' where propiedad_id = '9baaaaaa-0000-0000-0000-0000000000f2';
update leads set estado = 'perdido' where id = '9baaaaaa-0000-0000-0000-0000000000a1';
select results_eq(
  $$select etapa::text from oportunidades where lead_id = '9baaaaaa-0000-0000-0000-0000000000a1' order by propiedad_id$$,
  $$values ('perdido'), ('ganado')$$,
  'perder el lead pierde sus tarjetas abiertas, no las ganadas');

-- 9. RLS: cada asesor ve sólo las de sus leads; nada de otra inmobiliaria.
insert into oportunidades (inmobiliaria_id, lead_id, propiedad_id, origen) values
  ('9baaaaaa-0000-0000-0000-000000000000', '9baaaaaa-0000-0000-0000-0000000000a2', '9baaaaaa-0000-0000-0000-0000000000f1', 'manual');

set local role authenticated;
set local request.jwt.claims = '{"sub":"9b000000-0000-0000-0000-000000000002"}';
select is((select count(*)::int from oportunidades), 1, 'el asesor ve sólo las tarjetas de sus leads');
select throws_ok(
  $$insert into oportunidades (inmobiliaria_id, lead_id, propiedad_id, origen) values
    ('9baaaaaa-0000-0000-0000-000000000000', '9baaaaaa-0000-0000-0000-0000000000a1', '9baaaaaa-0000-0000-0000-0000000000f1', 'manual')$$,
  '42501', null, 'no puede crear tarjetas para el lead de otro asesor');
select lives_ok(
  $$update oportunidades set etapa = 'calificado' where lead_id = '9baaaaaa-0000-0000-0000-0000000000a2'$$,
  'mueve a mano las tarjetas de sus leads');
select is((select count(*)::int from oportunidades where etapa = 'calificado'), 1, 'y el cambio se guarda');
select throws_ok(
  $$select registrar_interes_propiedad('9baaaaaa-0000-0000-0000-000000000000',
    '9baaaaaa-0000-0000-0000-0000000000a2', '9baaaaaa-0000-0000-0000-0000000000f2')$$,
  '42501', null, 'registrar_interes_propiedad es sólo para el servidor');

set local request.jwt.claims = '{"sub":"9b000000-0000-0000-0000-000000000009"}';
select is((select count(*)::int from oportunidades), 0, 'otra inmobiliaria no ve ninguna tarjeta');

reset role;
select * from finish();
rollback;
