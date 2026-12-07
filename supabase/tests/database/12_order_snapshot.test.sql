-- Paso 34 · migración "order_snapshot": create_work_order copia checklist y seguridad; el snapshot no cambia
-- al publicar otra versión de la plantilla y es inmutable (MM010); MM004, MM012, MM006 y alcance por org.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set client_b '\'cccccccc-0000-4000-8000-000000000003\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set site_b '\'dddddddd-0000-4000-8000-000000000003\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''
\set tr003 '\'eeeeeeee-0000-4000-8000-000000000003\''
\set ups001 '\'eeeeeeee-0000-4000-8000-000000000004\''
\set trb001 '\'eeeeeeee-0000-4000-8000-000000000005\''

-- Referencias como postgres: la plantilla activa sembrada, su cantidad de pasos y la versión de seguridad usable.
create temporary table ref on commit drop as
  select t.id as template_id,
         (select count(*) from public.maintenance_template_steps s where s.template_id = t.id and s.is_active) as template_steps
  from public.maintenance_templates t
  where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active';
create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ref, ids to authenticated;

-- 1–7 · el líder A crea una preventiva para TR-001 y TR-002 con la plantilla activa y el técnico 1 líder
select tests.authenticate_as(:leader_a);
select lives_ok(
  format($$insert into ids select 'order', public.create_work_order(jsonb_build_object(
      'kind', 'preventive', 'client_id', %L, 'site_id', %L, 'priority', 'high', 'scheduled_at', now() + interval '1 day',
      'equipment_ids', jsonb_build_array(%L, %L),
      'template_ids', jsonb_build_object(%L, (select template_id from ref), %L, (select template_id from ref)),
      'assignments', jsonb_build_array(jsonb_build_object('user_id', %L, 'is_lead', true))))$$,
    :client_1, :site_1, :tr001, :tr002, :tr001, :tr002, :tech1),
  'el líder A crea una orden preventiva para TR-001 y TR-002'
);
select results_eq(
  $$select status::text, priority::text from public.work_orders where id = (select id from ids where label = 'order')$$,
  $$values ('scheduled', 'high')$$,
  'la orden preventiva nace en scheduled con la prioridad indicada'
);
select matches(
  (select number from public.work_orders where id = (select id from ids where label = 'order')),
  '^OT-[0-9]{4}-[0-9]{6}$',
  'el número de la orden tiene la forma OT-AAAA-NNNNNN'
);
select results_eq(
  $$select equipment_id from public.work_order_equipment
    where work_order_id = (select id from ids where label = 'order') order by equipment_id$$,
  format($$values (%L::uuid), (%L::uuid)$$, :tr001, :tr002),
  'la orden tiene una fila en work_order_equipment por equipo'
);
select results_eq(
  $$select count(s.id) from public.work_order_equipment woe
    left join public.work_order_checklist_steps s on s.work_order_equipment_id = woe.id
    where woe.work_order_id = (select id from ids where label = 'order')
    group by woe.id order by woe.id$$,
  $$select template_steps from ref cross join generate_series(1, 2)$$,
  'cada equipo recibe tantos pasos de checklist como la plantilla activa'
);
select results_eq(
  $$select s.position, s.kind::text, s.instruction, s.is_critical from public.work_order_safety_steps s
    where s.work_order_id = (select id from ids where label = 'order') order by s.position$$,
  $$select s.position, s.kind::text, s.instruction, s.is_critical from public.safety_procedure_steps s
    where s.version_id = (select o.safety_version_id from public.work_orders o where o.id = (select id from ids where label = 'order'))
      and s.is_active order by s.position$$,
  'los pasos de seguridad de la orden son los de la versión usable'
);
select is(
  (select safety_version_id from public.work_orders where id = (select id from ids where label = 'order')),
  public.usable_safety_version(:org_a, (select equipment_type_id from public.equipment where id = :tr001), 'preventive'),
  'la orden guarda la versión de seguridad usable para el tipo del primer equipo'
);

-- 8–9 · publicar una v2 de la plantilla con un paso extra no cambia el snapshot de la orden
select lives_ok(
  $$insert into ids select 'draft', public.publish_template((select template_id from ref))$$,
  'el líder crea el borrador v2 de la plantilla'
);
select lives_ok(
  $$insert into public.maintenance_template_steps (organization_id, template_id, position, control_point_id, instruction)
    select s.organization_id, (select id from ids where label = 'draft'), 1000, s.control_point_id, 'Paso extra v2'
    from public.maintenance_template_steps s where s.template_id = (select template_id from ref) and s.position = 1;
    select public.publish_template((select id from ids where label = 'draft'))$$,
  'el líder agrega un paso a la v2 y la publica'
);
select results_eq(
  $$select count(s.id) from public.work_order_equipment woe
    left join public.work_order_checklist_steps s on s.work_order_equipment_id = woe.id
    where woe.work_order_id = (select id from ids where label = 'order')
    group by woe.id order by woe.id$$,
  $$select template_steps from ref cross join generate_series(1, 2)$$,
  'tras publicar la v2, el snapshot de la orden conserva los pasos de la v1'
);

-- 10 · un equipo sin plantilla en template_ids no recibe pasos de checklist
select lives_ok(
  format($$insert into ids select 'no_template', public.create_work_order(jsonb_build_object(
      'kind', 'preventive', 'client_id', %L, 'site_id', %L, 'equipment_ids', jsonb_build_array(%L)))$$,
    :client_1, :site_1, :tr003),
  'el líder crea una orden para TR-003 sin plantilla'
);
select is_empty(
  $$select id from public.work_order_checklist_steps where work_order_id = (select id from ids where label = 'no_template')$$,
  'un equipo sin entrada en template_ids no recibe pasos de checklist'
);

-- 12 · equipos de dos sedes distintas → MM006
select throws_ok(
  format($$select public.create_work_order(jsonb_build_object(
      'kind', 'preventive', 'client_id', %L, 'site_id', %L, 'equipment_ids', jsonb_build_array(%L, %L)))$$,
    :client_1, :site_1, :tr001, :ups001),
  'MM006', null,
  'equipos de dos sedes distintas → MM006'
);
select tests.clear_auth();

-- 13–14 · el snapshot es inmutable (como postgres, sin RLS de por medio, el trigger responde MM010)
select throws_ok(
  $$update public.work_order_checklist_steps set instruction = 'cambiada'
    where work_order_id = (select id from ids where label = 'order')$$,
  'MM010', null,
  'actualizar un paso del snapshot de checklist → MM010'
);
select throws_ok(
  $$delete from public.work_order_safety_steps where work_order_id = (select id from ids where label = 'order')$$,
  'MM010', null,
  'borrar un paso del snapshot de seguridad → MM010'
);

-- 15 · control A (sin orders.create) → MM012
select tests.authenticate_as(:control_a);
select throws_ok(
  format($$select public.create_work_order(jsonb_build_object(
      'kind', 'preventive', 'client_id', %L, 'site_id', %L, 'equipment_ids', jsonb_build_array(%L)))$$,
    :client_1, :site_1, :tr001),
  'MM012', null,
  'control A (sin orders.create) crea una preventiva → MM012'
);
select tests.clear_auth();

-- 16–17 · admin B: correctiva sin procedimiento usable → MM004; una sede de A → P0002 (invisible)
select tests.authenticate_as(:admin_b);
select throws_ok(
  format($$select public.create_work_order(jsonb_build_object(
      'kind', 'corrective', 'client_id', %L, 'site_id', %L, 'reason', 'Disparo de protección',
      'equipment_ids', jsonb_build_array(%L)))$$,
    :client_b, :site_b, :trb001),
  'MM004', null,
  'el admin de B crea una correctiva sin procedimiento usable → MM004'
);
select throws_ok(
  format($$select public.create_work_order(jsonb_build_object(
      'kind', 'preventive', 'client_id', %L, 'site_id', %L, 'equipment_ids', jsonb_build_array(%L)))$$,
    :client_1, :site_1, :tr001),
  'P0002', null,
  'el admin de B usando una sede de A → P0002'
);
select tests.clear_auth();

-- 18–19 · el técnico 1 (asignado) ve el snapshot de su orden; el técnico 2, 0 filas
select tests.authenticate_as(:tech1);
select isnt_empty(
  $$select id from public.work_order_checklist_steps where work_order_id = (select id from ids where label = 'order')$$,
  'el técnico asignado ve los pasos de checklist de su orden'
);
select tests.clear_auth();
select tests.authenticate_as(:tech2);
select is_empty(
  'select id from public.work_order_safety_steps',
  'el técnico no asignado ve 0 pasos de seguridad'
);
select tests.clear_auth();

select * from finish();
rollback;
