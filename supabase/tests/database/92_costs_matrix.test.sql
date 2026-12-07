-- Paso 67 · matriz RLS (3/3): costos invisibles sin costs.view. Con datos de costo creados aquí como postgres (orden
-- del cliente 1 asignada a técnico 1, repuesto con costo, tarifa, horas y registro de facturación), el líder A,
-- control A, técnico 1, cliente.jefe y cliente.resp ven 0 filas en cada tabla y vista de costos; el admin A ve filas
-- en todas.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client1_resp '\'00000000-0000-4000-8000-00000000c002\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

insert into public.work_orders (organization_id, number, kind, client_id, site_id, status)
values (:org_a, 'OT-PGTAP-92', 'preventive', :client_1, :site_1, 'in_progress');
insert into ids select 'order', id from public.work_orders where number = 'OT-PGTAP-92';
insert into public.work_order_assignments (organization_id, work_order_id, user_id, is_lead)
values (:org_a, (select id from ids where label = 'order'), :tech1, true);

insert into public.parts (organization_id, code, name, sale_price) values (:org_a, 'PGTAP-92-REP', 'Repuesto 92', 100);
insert into ids select 'part', id from public.parts where organization_id = :org_a and code = 'PGTAP-92-REP';
insert into public.part_costs (organization_id, part_id, unit_cost) values (:org_a, (select id from ids where label = 'part'), 60);
-- work_order_part_costs la escribe el trigger snapshot_part_cost
insert into public.work_order_parts (organization_id, work_order_id, part_id, quantity, unit_price_at_time, currency)
values (:org_a, (select id from ids where label = 'order'), (select id from ids where label = 'part'), 3, 0, 'CRC');
insert into public.user_cost_rates (organization_id, user_id, hourly_cost)
values (:org_a, :tech1, 2500)
on conflict (organization_id, user_id) do update set hourly_cost = excluded.hourly_cost;
-- work_order_labor_costs la escribe el trigger snapshot_labor_cost
insert into public.work_order_labor (organization_id, work_order_id, user_id, hours)
values (:org_a, (select id from ids where label = 'order'), :tech1, 4);
insert into public.billing_records (organization_id, work_order_id, amount, currency, external_invoice_ref, billed_on)
values (:org_a, (select id from ids where label = 'order'), 50000, 'CRC', 'FAC-PGTAP-92', current_date);

-- Todas las relaciones de costos, con el nombre de cada una en la fila que se vea.
\set cost_rows '$$select ''part_costs''::text as relation from public.part_costs union all select ''work_order_part_costs'' from public.work_order_part_costs union all select ''user_cost_rates'' from public.user_cost_rates union all select ''work_order_labor_costs'' from public.work_order_labor_costs union all select ''order_cost_summary'' from public.order_cost_summary union all select ''billing_records'' from public.billing_records union all select ''analytics_costos'' from public.analytics_costos$$'

-- 1–5 · sin costs.view: 0 filas de costo
select tests.authenticate_as(:leader_a);
select is_empty(:cost_rows, 'líder A ve 0 filas de costo');
select tests.clear_auth();

select tests.authenticate_as(:control_a);
select is_empty(:cost_rows, 'control A ve 0 filas de costo');
select tests.clear_auth();

select tests.authenticate_as(:tech1);
select is_empty(:cost_rows, 'técnico 1, asignado a la orden, ve 0 filas de costo');
select tests.clear_auth();

select tests.authenticate_as(:client1_mgr);
select is_empty(:cost_rows, 'cliente.jefe ve 0 filas de costo');
select tests.clear_auth();

select tests.authenticate_as(:client1_resp);
select is_empty(:cost_rows, 'cliente.resp ve 0 filas de costo');
select tests.clear_auth();

-- 6–12 · el admin A (costs.view) ve filas en cada relación de costos
select tests.authenticate_as(:admin_a);
select isnt_empty('select id from public.part_costs', 'admin A ve part_costs');
select isnt_empty('select id from public.work_order_part_costs', 'admin A ve work_order_part_costs');
select isnt_empty('select id from public.user_cost_rates', 'admin A ve user_cost_rates');
select isnt_empty('select id from public.work_order_labor_costs', 'admin A ve work_order_labor_costs');
select isnt_empty(format('select work_order_id from public.order_cost_summary where work_order_id = %L',
                         (select id from ids where label = 'order')), 'admin A ve order_cost_summary de la orden');
select isnt_empty('select id from public.billing_records', 'admin A ve billing_records');
select isnt_empty($$select numero_orden from public.analytics_costos where numero_orden = 'OT-PGTAP-92'$$,
                  'admin A ve analytics_costos de la orden');
select tests.clear_auth();

select * from finish();
rollback;
