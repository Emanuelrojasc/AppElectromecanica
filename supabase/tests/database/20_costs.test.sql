-- Paso 56 · migración "labor_costs": snapshot de la tarifa al registrar horas, vista order_cost_summary, registro de
-- facturación no fiscal y costos invisibles sin costs.view (líder, control, técnico, cliente y auditoría).
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
create temporary table vals (label text primary key, value numeric) on commit drop;
grant all on ids, vals to authenticated;

-- Orden de TR-001 con el técnico 1 como líder, creada por el líder A.
select tests.authenticate_as(:leader_a);
insert into ids select 'order', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();

-- 1–2 · el admin A fija la tarifa del técnico 1; el líder A (sin costs.view) no puede
select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$insert into public.user_cost_rates (organization_id, user_id, hourly_cost) values (%L, %L, 1500)$$,
         :org_a, :tech1),
  'el admin A (costs.view) fija la tarifa por hora del técnico 1'
);
select tests.clear_auth();
insert into vals select 'old_rate', r.hourly_cost from public.user_cost_rates r
where r.organization_id = :org_a and r.user_id = :tech1;
select tests.authenticate_as(:leader_a);
select throws_ok(
  format($$insert into public.user_cost_rates (organization_id, user_id, hourly_cost) values (%L, %L, 1)$$,
         :org_a, :leader_a),
  '42501', null,
  'el líder A (sin costs.view) no fija tarifas'
);

-- 3–4 · el líder A (orders.assign) registra 3 horas del técnico 1; el técnico 1 no registra horas
select lives_ok(
  format($$insert into public.work_order_labor (organization_id, work_order_id, user_id, hours) values (%L, %L, %L, 3)$$,
         :org_a, (select id from ids where label = 'order'), :tech1),
  'el líder A (orders.assign) registra 3 horas del técnico 1'
);
select tests.clear_auth();
insert into ids select 'labor', l.id from public.work_order_labor l
where l.work_order_id = (select id from ids where label = 'order');
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into public.work_order_labor (organization_id, work_order_id, user_id, hours) values (%L, %L, %L, 1)$$,
         :org_a, (select id from ids where label = 'order'), :tech1),
  '42501', null,
  'el técnico 1 (sin orders.assign) no registra horas'
);
select tests.clear_auth();

-- 5–6 · el snapshot guarda la tarifa vigente y no cambia cuando el admin cambia la tarifa
select results_eq(
  $$select hourly_cost_at_time from public.work_order_labor_costs
    where work_order_labor_id = (select id from ids where label = 'labor')$$,
  $$select value from vals where label = 'old_rate'$$,
  'work_order_labor_costs guarda la tarifa vigente al registrar las horas'
);
select tests.authenticate_as(:admin_a);
update public.user_cost_rates set hourly_cost = 2000 where organization_id = :org_a and user_id = :tech1;
select tests.clear_auth();
select results_eq(
  $$select hourly_cost_at_time from public.work_order_labor_costs
    where work_order_labor_id = (select id from ids where label = 'labor')$$,
  $$select value from vals where label = 'old_rate'$$,
  'cambiar la tarifa después no altera el snapshot'
);

-- 7 · el admin A lee labor_cost = horas × tarifa anterior
select tests.authenticate_as(:admin_a);
select results_eq(
  $$select labor_cost from public.order_cost_summary where work_order_id = (select id from ids where label = 'order')$$,
  $$select round(3 * value, 2) from vals where label = 'old_rate'$$,
  'order_cost_summary.labor_cost = horas × tarifa anterior'
);

-- 8 · el snapshot es inmutable aun sin RLS (superusuario): el trigger lo impide → MM010
select tests.clear_auth();
select throws_ok(
  $$update public.work_order_labor_costs set hourly_cost_at_time = 1
    where work_order_labor_id = (select id from ids where label = 'labor')$$,
  'MM010', null,
  'el snapshot de la tarifa no se modifica → MM010'
);
select tests.authenticate_as(:admin_a);

-- 9–10 · el admin A registra una facturación no fiscal y la ve
select lives_ok(
  format($$insert into public.billing_records (organization_id, work_order_id, amount, currency, external_invoice_ref, billed_on)
           values (%L, %L, 50000, 'CRC', 'FE-00100001', current_date)$$, :org_a, (select id from ids where label = 'order')),
  'el admin A registra la facturación con referencia externa'
);
select isnt_empty(
  $$select 1 from public.billing_records where work_order_id = (select id from ids where label = 'order')$$,
  'el admin A ve el registro de facturación'
);
select tests.clear_auth();

-- 11–22 · líder A, control A, técnico 1 y cliente.jefe leen 0 filas de costos
select tests.authenticate_as(:leader_a);
select is_empty($$select 1 from public.order_cost_summary$$, 'el líder A no lee order_cost_summary');
select is_empty($$select 1 from public.user_cost_rates$$, 'el líder A no lee user_cost_rates');
select is_empty($$select 1 from public.billing_records$$, 'el líder A no lee billing_records');
select tests.clear_auth();
select tests.authenticate_as(:control_a);
select is_empty($$select 1 from public.order_cost_summary$$, 'control A no lee order_cost_summary');
select is_empty($$select 1 from public.user_cost_rates$$, 'control A no lee user_cost_rates');
select is_empty($$select 1 from public.billing_records$$, 'control A no lee billing_records');
select tests.clear_auth();
select tests.authenticate_as(:tech1);
select is_empty($$select 1 from public.order_cost_summary$$, 'el técnico 1 no lee order_cost_summary');
select is_empty($$select 1 from public.user_cost_rates$$, 'el técnico 1 no lee user_cost_rates');
select is_empty($$select 1 from public.billing_records$$, 'el técnico 1 no lee billing_records');

-- 23 · el técnico 1 ve sus horas en la orden asignada (P4), sin el costo
select isnt_empty(
  $$select 1 from public.work_order_labor where id = (select id from ids where label = 'labor')$$,
  'el técnico 1 asignado ve las horas registradas en su orden'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select is_empty($$select 1 from public.order_cost_summary$$, 'cliente.jefe no lee order_cost_summary');
select is_empty($$select 1 from public.user_cost_rates$$, 'cliente.jefe no lee user_cost_rates');
select is_empty($$select 1 from public.billing_records$$, 'cliente.jefe no lee billing_records');
select tests.clear_auth();

-- 24–26 · la auditoría de user_cost_rates solo se ve con costs.view: el admin A sin costs.view (users.manage sí)
-- deja de verla, pero sigue viendo la auditoría de otras tablas
select tests.authenticate_as(:admin_a);
select isnt_empty(
  $$select 1 from public.audit_logs where table_name = 'user_cost_rates'$$,
  'el admin A (costs.view) ve la auditoría de tarifas'
);
select tests.clear_auth();
update public.role_permissions rp set is_active = false
from public.roles r
where rp.role_id = r.id and r.organization_id = :org_a and r.system_key = 'admin' and rp.permission_code = 'costs.view';
select tests.authenticate_as(:admin_a);
select is_empty(
  $$select 1 from public.audit_logs where table_name = 'user_cost_rates'$$,
  'sin costs.view, la auditoría de tarifas es invisible'
);
select isnt_empty(
  $$select 1 from public.audit_logs where table_name = 'work_order_labor'$$,
  'sin costs.view, la auditoría de otras tablas sigue visible con users.manage'
);
select tests.clear_auth();

select * from finish();
rollback;
