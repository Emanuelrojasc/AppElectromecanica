-- Paso 64 · migración "analytics": seis vistas analytics_* con security_invoker, filtradas por analytics.export.
-- Admin A ve filas de cada vista y solo de su organización; admin B no ve org A; líder A (sin analytics.export) ve 0
-- filas; un rol con analytics.export sin costs.view ve órdenes pero 0 costos; solo analytics_costos expone columnas de
-- costo o margen; las mediciones fuera de rango coinciden con work_order_results.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''

create temporary table expected (label text primary key, n bigint) on commit drop;
grant all on expected to authenticated;

-- Datos (como postgres): un gasto en la orden de demo y un componente en TR-002, para que gastos y vida útil tengan
-- filas; un rol personalizado con analytics.export y orders.view_all, sin costs.view, asignado a control A.
insert into public.expenses (organization_id, work_order_id, category_id, spent_on, vendor, amount, currency, status,
                             submitted_by, client_request_id)
select :org_a, wo.id, cat.id, current_date - 10, 'Estación de servicio', 18000, 'CRC', 'submitted', :tech1,
       gen_random_uuid()
from public.work_orders wo
join public.parts p on p.organization_id = wo.organization_id and p.code = 'DEMO-ACEITE-1L'
join public.work_order_parts wp on wp.work_order_id = wo.id and wp.part_id = p.id
join public.expense_categories cat on cat.organization_id = wo.organization_id and cat.name = 'Combustible';

insert into public.equipment_components (organization_id, equipment_id, name, installed_on, expected_life_years)
values (:org_a, 'eeeeeeee-0000-4000-8000-000000000002', 'Bushing de alta tensión', current_date - 1826, 10);

with r as (
  insert into public.roles (organization_id, name, scope) values (:org_a, 'Analista pgTAP', 'internal')
  returning id
),
rp as (
  insert into public.role_permissions (organization_id, role_id, permission_code)
  select :org_a, r.id, x.code from r cross join (values ('analytics.export'), ('orders.view_all')) as x (code)
)
insert into public.user_roles (organization_id, user_id, role_id) select :org_a, :control_a, r.id from r;

insert into expected
select 'fuera_de_rango', count(*) from public.work_order_results
where organization_id = :org_a and is_out_of_range and is_active;

-- 1 · las seis vistas son security_invoker
select is(
  (select count(*) filter (where 'security_invoker=on' = any (c.reloptions)) = count(*) and count(*) > 0
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'v' and c.relname like 'analytics\_%'),
  true,
  'toda vista analytics_* tiene security_invoker = on'
);

-- 2 · anon no tiene select sobre ninguna vista
select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v' and c.relname like 'analytics\_%'
      and has_table_privilege('anon', c.oid, 'select')$$,
  'anon no puede leer ninguna vista analytics_*'
);

-- 3 · ninguna columna de costo o margen fuera de analytics_costos
select is_empty(
  $$select table_name, column_name from information_schema.columns
    where table_schema = 'public' and table_name like 'analytics\_%' and table_name <> 'analytics_costos'
      and column_name ~ '(costo|margen)'$$,
  'solo analytics_costos expone columnas de costo o margen'
);

-- 4–9 · admin A ve filas en cada vista y todas son de "Demo Mantenimiento"
select tests.authenticate_as(:admin_a);
select results_eq('select distinct organizacion from public.analytics_ordenes',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_ordenes tiene filas, todas de Demo Mantenimiento');
select results_eq('select distinct organizacion from public.analytics_mediciones',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_mediciones tiene filas, todas de Demo Mantenimiento');
select results_eq('select distinct organizacion from public.analytics_gastos',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_gastos tiene filas, todas de Demo Mantenimiento');
select results_eq('select distinct organizacion from public.analytics_vida_util',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_vida_util tiene filas, todas de Demo Mantenimiento');
select results_eq('select distinct organizacion from public.analytics_calificaciones',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_calificaciones tiene filas, todas de Demo Mantenimiento');
select results_eq('select distinct organizacion from public.analytics_costos',
  $$values ('Demo Mantenimiento')$$, 'admin A: analytics_costos tiene filas, todas de Demo Mantenimiento');

-- 10 · fuera de rango: mismas filas en la vista que en work_order_results (ambos contados aquí)
select is(
  (select count(*) from public.analytics_mediciones where fuera_de_rango),
  (select n from expected where label = 'fuera_de_rango'),
  'filas fuera_de_rango de analytics_mediciones = resultados is_out_of_range de org A'
);
select tests.clear_auth();

-- 11 · admin B (tiene analytics.export en org B) no ve filas de org A
select tests.authenticate_as(:admin_b);
select is_empty(
  $$select organizacion from public.analytics_ordenes where organizacion = 'Demo Mantenimiento'
    union all select organizacion from public.analytics_mediciones where organizacion = 'Demo Mantenimiento'
    union all select organizacion from public.analytics_gastos where organizacion = 'Demo Mantenimiento'
    union all select organizacion from public.analytics_vida_util where organizacion = 'Demo Mantenimiento'
    union all select organizacion from public.analytics_calificaciones where organizacion = 'Demo Mantenimiento'
    union all select organizacion from public.analytics_costos where organizacion = 'Demo Mantenimiento'$$,
  'admin B ve 0 filas de org A en las vistas analytics_*'
);
select tests.clear_auth();

-- 12 · líder A (sin analytics.export) → 0 filas en todas las vistas
select tests.authenticate_as(:leader_a);
select is_empty(
  $$select organizacion from public.analytics_ordenes
    union all select organizacion from public.analytics_mediciones
    union all select organizacion from public.analytics_gastos
    union all select organizacion from public.analytics_vida_util
    union all select organizacion from public.analytics_calificaciones
    union all select organizacion from public.analytics_costos$$,
  'líder A sin analytics.export ve 0 filas en las vistas analytics_*'
);
select tests.clear_auth();

-- 13–14 · control A con el rol personalizado: ve órdenes, 0 filas de costos
select tests.authenticate_as(:control_a);
select isnt_empty(
  'select numero from public.analytics_ordenes',
  'rol con analytics.export sin costs.view ve filas de analytics_ordenes'
);
select is_empty(
  'select numero_orden from public.analytics_costos',
  'rol con analytics.export sin costs.view ve 0 filas de analytics_costos'
);
select tests.clear_auth();

select * from finish();
rollback;
