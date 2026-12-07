-- Paso 33 · migración "work_orders": consecutivo, visibilidad por asignación (P4) y por cliente (P3),
-- equipo de otra sede (MM006), un solo líder activo (23505) e INSERT directo denegado (42501).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''
\set ups001 '\'eeeeeeee-0000-4000-8000-000000000004\''

create temporary table ids (label text primary key, value text) on commit drop;
grant all on ids to authenticated;

-- 1–2 · private.next_number: formato OT-<año>-<6 dígitos> y valores consecutivos
insert into ids values
  ('n1', private.next_number(:org_a, 'work_order', 'OT')),
  ('n2', private.next_number(:org_a, 'work_order', 'OT'));
select matches(
  (select value from ids where label = 'n1'),
  '^OT-' || extract(year from (now() at time zone 'America/Costa_Rica'))::int || '-[0-9]{6}$',
  'next_number devuelve OT-<año>-<6 dígitos>'
);
select is(
  right((select value from ids where label = 'n2'), 6)::int,
  right((select value from ids where label = 'n1'), 6)::int + 1,
  'dos llamadas seguidas devuelven números consecutivos'
);

-- Datos como postgres: una orden del cliente 1 / sede 1 con TR-001 y el técnico 1 como líder.
with o as (
  insert into public.work_orders (organization_id, number, kind, client_id, site_id, status)
  values (:org_a, private.next_number(:org_a, 'work_order', 'OT'), 'preventive', :client_1, :site_1, 'scheduled')
  returning id
)
insert into ids select 'order', id::text from o;
insert into public.work_order_equipment (organization_id, work_order_id, equipment_id)
values (:org_a, (select value::uuid from ids where label = 'order'), :tr001);
insert into public.work_order_assignments (organization_id, work_order_id, user_id, is_lead)
values (:org_a, (select value::uuid from ids where label = 'order'), :tech1, true);

-- 3–4 · MM006 y 23505 (como postgres: los triggers e índices rigen igual)
select throws_ok(
  format($$insert into public.work_order_equipment (organization_id, work_order_id, equipment_id)
           values (%L, (select value::uuid from ids where label = 'order'), %L)$$, :org_a, :ups001),
  'MM006', null,
  'adjuntar UPS-001 (otra sede y otro cliente) a la orden → MM006'
);
select throws_ok(
  format($$insert into public.work_order_assignments (organization_id, work_order_id, user_id, is_lead)
           values (%L, (select value::uuid from ids where label = 'order'), %L, true)$$, :org_a, :tech2),
  '23505', null,
  'un segundo líder activo en la misma orden → 23505'
);

-- 5–9 · técnico 1 (asignado): solo su orden y su equipo; no inserta órdenes ni toca el contador
select tests.authenticate_as(:tech1);
select results_eq(
  $$select id::text from public.work_orders$$,
  $$select value from ids where label = 'order'$$,
  'el técnico asignado ve solo la orden asignada'
);
select results_eq(
  $$select id from public.equipment$$,
  format($$values (%L::uuid)$$, :tr001),
  'el técnico asignado ve solo el equipo de su orden'
);
select isnt_empty(
  $$select id from public.work_order_assignments where user_id = auth.uid()$$,
  'el técnico asignado ve su propia asignación'
);
select throws_ok(
  format($$insert into public.work_orders (organization_id, number, kind, client_id, site_id, status)
           values (%L, 'OT-DIRECTO', 'preventive', %L, %L, 'scheduled')$$, :org_a, :client_1, :site_1),
  '42501', null,
  'el técnico inserta directo en work_orders → 42501'
);
select throws_ok(
  'select * from public.org_counters',
  '42501', null,
  'el técnico no lee org_counters'
);
select tests.clear_auth();

-- 10–12 · técnico 2 (no asignado): 0 órdenes, 0 equipos y no puede llamar next_number
select tests.authenticate_as(:tech2);
select is_empty('select id from public.work_orders', 'el técnico no asignado ve 0 órdenes');
select is_empty('select id from public.equipment', 'el técnico no asignado ve 0 equipos');
select throws_ok(
  format($$select private.next_number(%L, 'work_order', 'OT')$$, :org_a),
  '42501', null,
  'el técnico no ejecuta private.next_number'
);
select tests.clear_auth();

-- 13 · líder (orders.view_all) ve la orden
select tests.authenticate_as(:leader_a);
select isnt_empty(
  $$select id from public.work_orders where id = (select value::uuid from ids where label = 'order')$$,
  'el líder (orders.view_all) ve la orden'
);
select tests.clear_auth();

-- 14–16 · P3: el jefe del cliente 1 ve la orden y su equipo; el del cliente 2, 0 filas
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  $$select id from public.work_orders where id = (select value::uuid from ids where label = 'order')$$,
  'cliente.jefe ve la orden de su cliente (P3)'
);
select isnt_empty(
  $$select id from public.work_order_equipment where work_order_id = (select value::uuid from ids where label = 'order')$$,
  'cliente.jefe ve los equipos de la orden de su cliente'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select id from public.work_orders where id = (select value::uuid from ids where label = 'order')$$,
  'cliente2.jefe ve 0 filas de la orden del cliente 1'
);
select tests.clear_auth();

-- 17 · el admin de B no ve órdenes de A
select tests.authenticate_as(:admin_b);
select is_empty(
  format('select id from public.work_orders where organization_id = %L', :org_a),
  'el admin de B ve 0 órdenes de A'
);
select tests.clear_auth();

select * from finish();
rollback;
