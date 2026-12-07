-- Paso 35 · migración "state_machine": transiciones válidas e inválidas, seguridad crítica y checklist
-- obligatorio como precondición, fuera de rango calculado, visibilidad y línea de tiempo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''

create temporary table ids (label text primary key, id uuid) on commit drop;
create temporary table affected (label text primary key, n bigint) on commit drop;
grant all on ids, affected to authenticated;

-- Datos: como líder A, dos preventivas con el técnico 1 como líder. La 1 con la plantilla activa (TR-001);
-- la 2 sin plantilla (TR-002).
select tests.authenticate_as(:leader_a);
insert into ids select 'order1', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
insert into ids select 'order2', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr002),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();

-- 1–5 · técnico 1: arrancar con seguridad crítica pendiente → MM002; responder y arrancar → in_progress
select tests.authenticate_as(:tech1);
select throws_ok(
  $$update public.work_orders set status = 'in_progress' where id = (select id from ids where label = 'order1')$$,
  'MM002', null,
  'scheduled → in_progress con pasos críticos de seguridad sin responder → MM002'
);
select throws_ok(
  $$insert into public.work_order_results (organization_id, work_order_id, step_id, value_text)
    select s.organization_id, s.work_order_id, s.id, 'antes' from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1') and s.position = 1$$,
  '42501', null,
  'el técnico no registra resultados de checklist mientras la orden está scheduled'
);
select lives_ok(
  $$insert into public.work_order_safety_results (organization_id, work_order_id, safety_step_id, response)
    select s.organization_id, s.work_order_id, s.id, 'confirmado' from public.work_order_safety_steps s
    where s.work_order_id = (select id from ids where label = 'order1')$$,
  'el técnico asignado responde todos los pasos de seguridad con la orden en scheduled'
);
select lives_ok(
  $$update public.work_orders set status = 'in_progress' where id = (select id from ids where label = 'order1')$$,
  'con la seguridad respondida, scheduled → in_progress funciona'
);
select ok(
  (select status = 'in_progress' and started_at is not null from public.work_orders
   where id = (select id from ids where label = 'order1')),
  'la orden queda in_progress con started_at no nulo'
);

-- 6–9 · resultados: fuera de rango calculado desde el snapshot; completar con obligatorios pendientes → MM002
select lives_ok(
  $$insert into public.work_order_results (organization_id, work_order_id, step_id, value_number)
    select s.organization_id, s.work_order_id, s.id, 500 from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1') and s.cp_name = 'Resistencia de aislamiento'$$,
  'el técnico registra 500 en la resistencia de aislamiento'
);
select results_eq(
  $$select r.is_out_of_range, s.cp_min from public.work_order_results r
    join public.work_order_checklist_steps s on s.id = r.step_id
    where r.work_order_id = (select id from ids where label = 'order1') and s.cp_name = 'Resistencia de aislamiento'$$,
  $$values (true, 1000::numeric)$$,
  'value_number = 500 con cp_min = 1000 queda is_out_of_range = true'
);
select lives_ok(
  $$insert into public.work_order_results (organization_id, work_order_id, step_id, value_number)
    select s.organization_id, s.work_order_id, s.id, 70 from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1') and s.cp_name = 'Temperatura de aceite'$$,
  'el técnico registra 70 en la temperatura de aceite'
);
select results_eq(
  $$select r.is_out_of_range from public.work_order_results r
    join public.work_order_checklist_steps s on s.id = r.step_id
    where r.work_order_id = (select id from ids where label = 'order1') and s.cp_name = 'Temperatura de aceite'$$,
  $$values (false)$$,
  'un valor dentro de rango (70 con máximo 90) queda is_out_of_range = false'
);
select throws_ok(
  $$update public.work_orders set status = 'completed' where id = (select id from ids where label = 'order1')$$,
  'MM002', null,
  'in_progress → completed con pasos obligatorios sin resultado → MM002'
);

-- 11 · un paso de otra orden → MM006
select throws_ok(
  $$insert into public.work_order_results (organization_id, work_order_id, step_id, value_text)
    select s.organization_id, (select id from ids where label = 'order2'), s.id, 'cruzado'
    from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1') and s.position = 1$$,
  'MM006', null,
  'un resultado que apunta al paso de otra orden → MM006'
);

-- 12 · transición inexistente → MM001
select throws_ok(
  $$update public.work_orders set status = 'accepted' where id = (select id from ids where label = 'order2')$$,
  'MM001', null,
  'scheduled → accepted → MM001'
);

-- 13 · un paro del técnico (el cliente no lo verá, caso 21)
select lives_ok(
  $$insert into public.work_order_stops (organization_id, work_order_id, reason)
    values ((select organization_id from public.work_orders where id = (select id from ids where label = 'order1')),
            (select id from ids where label = 'order1'), 'Lluvia en el patio')$$,
  'el técnico asignado registra un paro'
);
select tests.clear_auth();

-- 14 · técnico 2 (no asignado): la orden no es visible → 0 filas afectadas
select tests.authenticate_as(:tech2);
with u as (update public.work_orders set status = 'in_progress'
           where id = (select id from ids where label = 'order2') returning id)
insert into affected select 'tech2', count(*) from u;
select is(
  (select n from affected where label = 'tech2'),
  0::bigint,
  'el técnico no asignado cambia el estado → 0 filas afectadas'
);
select tests.clear_auth();

-- 15 · control A (orders.assign, sin orders.execute) → MM012
select tests.authenticate_as(:control_a);
select throws_ok(
  $$update public.work_orders set status = 'stopped' where id = (select id from ids where label = 'order1')$$,
  'MM012', null,
  'control (sin orders.execute) in_progress → stopped → MM012'
);
select tests.clear_auth();

-- 16–17 · el técnico completa los obligatorios (y, desde el paso 45, las fotos de los pasos requires_photo) y
-- finaliza
select tests.authenticate_as(:tech1);
select lives_ok(
  $$insert into public.work_order_results (organization_id, work_order_id, step_id, value_text)
    select s.organization_id, s.work_order_id, s.id, 'ok' from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1')
      and not exists (select 1 from public.work_order_results r where r.step_id = s.id);
    insert into public.work_order_photos (organization_id, work_order_id, step_id, storage_path, moment, gps_status)
    select s.organization_id, s.work_order_id, s.id,
           s.organization_id || '/' || s.work_order_id || '/paso-' || s.id || '.jpg', 'during', 'unavailable'
    from public.work_order_checklist_steps s
    where s.work_order_id = (select id from ids where label = 'order1') and s.requires_photo;
    update public.work_orders set status = 'completed' where id = (select id from ids where label = 'order1')$$,
  'con todos los pasos obligatorios respondidos, in_progress → completed funciona'
);
select ok(
  (select status = 'completed' and finished_at is not null from public.work_orders
   where id = (select id from ids where label = 'order1')),
  'la orden queda completed con finished_at no nulo'
);
select tests.clear_auth();

-- 18–19 · cancelar sin motivo → 23514; con motivo funciona
select tests.authenticate_as(:leader_a);
select throws_ok(
  $$update public.work_orders set status = 'cancelled' where id = (select id from ids where label = 'order2')$$,
  '23514', null,
  'cancelar sin cancel_reason → 23514'
);
select lives_ok(
  $$update public.work_orders set status = 'cancelled', cancel_reason = 'El cliente reprogramó la visita'
    where id = (select id from ids where label = 'order2')$$,
  'el líder cancela con motivo'
);

-- 20 · cada transición exitosa deja una fila en la línea de tiempo
select results_eq(
  $$select o.label, h.from_status::text, h.to_status::text, h.note from public.work_order_status_history h
    join ids o on o.id = h.work_order_id order by o.label, h.created_at, h.to_status$$,
  $$values ('order1', 'scheduled', 'in_progress', null::text), ('order1', 'in_progress', 'completed', null),
           ('order2', 'scheduled', 'cancelled', 'El cliente reprogramó la visita')$$,
  'cada transición exitosa deja una fila en work_order_status_history'
);
select tests.clear_auth();

-- 21–22 · cliente: ve la línea de tiempo de su orden (P3) pero no los paros
select tests.authenticate_as(:client1_mgr);
select is_empty(
  $$select id from public.work_order_stops where work_order_id = (select id from ids where label = 'order1')$$,
  'el usuario del cliente no ve los paros'
);
select isnt_empty(
  $$select id from public.work_order_status_history where work_order_id = (select id from ids where label = 'order1')$$,
  'el usuario del cliente ve la línea de tiempo de su orden'
);
select tests.clear_auth();

select * from finish();
rollback;
