-- =============================================================================
-- Ficha IA: una sola generación a la vez y respeto a la ficha revisada.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into inmobiliarias (id, nombre, slug) values ('9caaaaaa-0000-0000-0000-000000000000', 'Ficha', 'ficha-ia');
insert into propiedades (id, inmobiliaria_id, titulo, tipo, precio) values
  ('9caaaaaa-0000-0000-0000-0000000000f1', '9caaaaaa-0000-0000-0000-000000000000', 'Casa', 'casa', 3000000);

select is((select ficha_ia_estado from propiedades where id = '9caaaaaa-0000-0000-0000-0000000000f1'),
  'pendiente', 'una propiedad nueva no tiene ficha');
select ok(reclamar_ficha_ia('9caaaaaa-0000-0000-0000-000000000000', '9caaaaaa-0000-0000-0000-0000000000f1', false),
  'se toma la generación');
select ok(not reclamar_ficha_ia('9caaaaaa-0000-0000-0000-000000000000', '9caaaaaa-0000-0000-0000-0000000000f1', false),
  'no se genera dos veces al mismo tiempo');

update propiedades set ficha_ia_estado = 'lista', ficha_ia_revisada = true where id = '9caaaaaa-0000-0000-0000-0000000000f1';
select ok(not reclamar_ficha_ia('9caaaaaa-0000-0000-0000-000000000000', '9caaaaaa-0000-0000-0000-0000000000f1', false),
  'una ficha revisada no se regenera sola');
select ok(reclamar_ficha_ia('9caaaaaa-0000-0000-0000-000000000000', '9caaaaaa-0000-0000-0000-0000000000f1', true),
  'pero sí cuando el equipo lo pide');

set local role authenticated;
select throws_ok(
  $$select reclamar_ficha_ia('9caaaaaa-0000-0000-0000-000000000000', '9caaaaaa-0000-0000-0000-0000000000f1', true)$$,
  '42501', null, 'reclamar_ficha_ia es sólo para el servidor');

reset role;
select * from finish();
rollback;
