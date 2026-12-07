-- Paso 67 · matriz RLS (2/3): aislamiento recorrido desde el catálogo. Una función del test (se revierte con la
-- transacción) cuenta, con la identidad de quien llama, las filas de cada tabla y vista de public que tienen cierta
-- columna con cierto valor. Admin B no ve filas de org A; cliente2.jefe no ve filas del cliente 1; técnico 2 no ve
-- filas de una orden asignada solo a técnico 1.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Tablas y vistas de public con la columna p_column y filas visibles para current_user con ese valor. Una relación
-- sobre la que el rol no tiene SELECT no puede filtrar nada: cuenta como 0 y no se consulta.
create function tests.visible_rows(p_column text, p_value uuid)
returns table (relation text, n bigint)
language plpgsql set search_path = '' as $$
declare
  v_rel record;
  v_count bigint;
begin
  for v_rel in
    select c.oid, c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace ns on ns.oid = c.relnamespace
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = p_column and not a.attisdropped
    where ns.nspname = 'public' and c.relkind in ('r', 'p', 'v')
    order by c.relname
  loop
    continue when not pg_catalog.has_table_privilege(current_user, v_rel.oid, 'select');
    execute pg_catalog.format('select count(*) from public.%I where %I = $1', v_rel.relname, p_column)
      into v_count using p_value;
    if v_count > 0 then
      relation := v_rel.relname;
      n := v_count;
      return next;
    end if;
  end loop;
end $$;
grant execute on function tests.visible_rows(text, uuid) to authenticated;

-- Orden de TR-001 asignada solo a técnico 1 (la crea el líder A), con filas hijas creadas como postgres.
select tests.authenticate_as(:leader_a);
insert into ids select 'order', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();

insert into public.work_order_results (organization_id, work_order_id, step_id, value_number, recorded_by)
select :org_a, s.work_order_id, s.id, 1200, :tech1
from public.work_order_checklist_steps s
where s.work_order_id = (select id from ids where label = 'order') and s.cp_name = 'Resistencia de aislamiento';
insert into public.work_order_activities (organization_id, work_order_id, description)
values (:org_a, (select id from ids where label = 'order'), 'Limpieza de bornes.');
insert into public.work_order_status_history (organization_id, work_order_id, from_status, to_status)
values (:org_a, (select id from ids where label = 'order'), null, 'scheduled');
insert into public.work_order_labor (organization_id, work_order_id, user_id, hours)
values (:org_a, (select id from ids where label = 'order'), :tech1, 2);
insert into public.work_order_parts (organization_id, work_order_id, part_id, quantity, unit_price_at_time, currency)
select :org_a, (select id from ids where label = 'order'), p.id, 1, 0, 'CRC'
from public.parts p where p.organization_id = :org_a and p.code = 'DEMO-ACEITE-1L';
insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency, status,
                             submitted_by, client_request_id)
select :org_a, (select id from ids where label = 'order'), c.id, current_date, 5000, 'CRC', 'submitted', :tech1,
       gen_random_uuid()
from public.expense_categories c where c.organization_id = :org_a and c.name = 'Peajes';

-- 1–3 · las comprobaciones tienen datos: org A, el cliente 1 y la orden de técnico 1 tienen filas (como postgres)
select isnt_empty($$select * from tests.visible_rows('organization_id', 'aaaaaaaa-0000-4000-8000-000000000001')$$,
  'como postgres hay filas de org A que comprobar');
select isnt_empty($$select * from tests.visible_rows('client_id', 'cccccccc-0000-4000-8000-000000000001')$$,
  'como postgres hay filas del cliente 1 que comprobar');
select isnt_empty(format('select * from tests.visible_rows(%L, %L)', 'work_order_id', (select id from ids where label = 'order')),
  'como postgres hay filas de la orden de técnico 1 que comprobar');

-- 4–5 · admin B: 0 filas de org A en toda tabla o vista con organization_id, y la organización A no existe para él
select tests.authenticate_as(:admin_b);
select is_empty($$select * from tests.visible_rows('organization_id', 'aaaaaaaa-0000-4000-8000-000000000001')$$,
  'admin B ve 0 filas de org A en toda relación con organization_id');
select is_empty($$select id from public.organizations where id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  'admin B no ve la organización A');
select tests.clear_auth();

-- 6–7 · cliente2.jefe: 0 filas del cliente 1 en toda relación con client_id, y el cliente 1 no existe para él
select tests.authenticate_as(:client2_mgr);
select is_empty($$select * from tests.visible_rows('client_id', 'cccccccc-0000-4000-8000-000000000001')$$,
  'cliente2.jefe ve 0 filas del cliente 1 en toda relación con client_id');
select is_empty($$select id from public.clients where id = 'cccccccc-0000-4000-8000-000000000001'$$,
  'cliente2.jefe no ve al cliente 1');
select tests.clear_auth();

-- 8–9 · técnico 2 (no asignado): 0 filas de la orden de técnico 1 en toda relación con work_order_id, ni la orden
select tests.authenticate_as(:tech2);
select is_empty(format('select * from tests.visible_rows(%L, %L)', 'work_order_id', (select id from ids where label = 'order')),
  'técnico 2 ve 0 filas de la orden de técnico 1 en toda relación con work_order_id');
select is_empty(format('select id from public.work_orders where id = %L', (select id from ids where label = 'order')),
  'técnico 2 no ve la orden de técnico 1');
select tests.clear_auth();

select * from finish();
rollback;
