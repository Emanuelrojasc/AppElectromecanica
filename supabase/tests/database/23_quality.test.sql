-- Paso 62 · migración "quality": calificación de una orden aceptada (única por usuario, inmutable, MM002 si la orden no
-- está aceptada), reclamo con folio RC- y plazo, visibilidad (técnico y otro cliente: 0 filas) y línea de tiempo con
-- aviso complaint_assigned.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Dos órdenes del cliente 1 creadas como postgres: una 'accepted' y otra 'in_progress'.
insert into public.work_orders (organization_id, number, kind, client_id, site_id, status)
values (:org_a, 'OT-PGTAP-23-ACC', 'preventive', :client_1, :site_1, 'accepted'),
       (:org_a, 'OT-PGTAP-23-INP', 'preventive', :client_1, :site_1, 'in_progress');
insert into ids select 'accepted', id from public.work_orders where number = 'OT-PGTAP-23-ACC';
insert into ids select 'in_progress', id from public.work_orders where number = 'OT-PGTAP-23-INP';

-- 1–5 · cliente.jefe califica la orden aceptada; segunda calificación, orden no aceptada y update
select tests.authenticate_as(:client1_mgr);
select lives_ok(
  format($$insert into public.service_ratings (organization_id, work_order_id, score, comment) values (%L, %L, 5, 'Excelente')$$,
         :org_a, (select id from ids where label = 'accepted')),
  'cliente.jefe califica con 5 una orden aceptada de su cliente'
);
select results_eq(
  format($$select score, client_user_id from public.service_ratings where work_order_id = %L$$,
         (select id from ids where label = 'accepted')),
  $$values (5, '00000000-0000-4000-8000-00000000c001'::uuid)$$,
  'la calificación queda guardada a nombre de cliente.jefe'
);
select throws_ok(
  format($$insert into public.service_ratings (organization_id, work_order_id, score) values (%L, %L, 4)$$,
         :org_a, (select id from ids where label = 'accepted')),
  '23505', null,
  'una segunda calificación del mismo usuario → 23505'
);
select throws_ok(
  format($$insert into public.service_ratings (organization_id, work_order_id, score) values (%L, %L, 5)$$,
         :org_a, (select id from ids where label = 'in_progress')),
  'MM002', null,
  'calificar una orden en progreso → MM002'
);
select throws_ok(
  format($$update public.service_ratings set score = 1 where work_order_id = %L$$,
         (select id from ids where label = 'accepted')),
  'MM010', null,
  'modificar una calificación → MM010'
);

-- 6–9 · cliente.jefe presenta un reclamo: folio RC-AAAA-NNNNNN, due_at = created_at + horas objetivo, cliente y estado
select lives_ok(
  format($$insert into public.service_complaints (organization_id, work_order_id, client_id, category, description, due_at)
           values (%L, %L, %L, 'quality', 'El equipo volvió a fallar al día siguiente.', now())$$,
         :org_a, (select id from ids where label = 'accepted'), :client_1),
  'cliente.jefe presenta un reclamo sobre su orden'
);
insert into ids select 'complaint', c.id from public.service_complaints c
where c.work_order_id = (select id from ids where label = 'accepted');
select matches(
  (select folio from public.service_complaints where id = (select id from ids where label = 'complaint')),
  '^RC-' || extract(year from (now() at time zone 'America/Costa_Rica'))::int || '-[0-9]{6}$',
  'el folio tiene la forma RC-<año>-<6 dígitos>'
);
select tests.clear_auth();
select is(
  (select due_at - created_at from public.service_complaints where id = (select id from ids where label = 'complaint')),
  (select make_interval(hours => complaint_target_hours) from public.organizations where id = :org_a),
  'due_at = created_at + complaint_target_hours de la organización A'
);
select results_eq(
  format($$select client_id, status::text, assigned_to from public.service_complaints where id = %L$$,
         (select id from ids where label = 'complaint')),
  $$values ('cccccccc-0000-4000-8000-000000000001'::uuid, 'open', null::uuid)$$,
  'el reclamo queda del cliente de la orden, abierto y sin asignar'
);

-- 10–11 · el técnico 1 no ve calificaciones ni reclamos
select tests.authenticate_as(:tech1);
select is_empty($$select 1 from public.service_ratings$$, 'técnico 1 → 0 calificaciones');
select is_empty($$select 1 from public.service_complaints$$, 'técnico 1 → 0 reclamos');
select tests.clear_auth();

-- 12 · cliente2.jefe no ve los reclamos del cliente 1
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select 1 from public.service_complaints where client_id = 'cccccccc-0000-4000-8000-000000000001'$$,
  'cliente2.jefe → 0 reclamos del cliente 1'
);
select tests.clear_auth();

-- 13 · el líder A (reports.view_all) ve la calificación
select tests.authenticate_as(:leader_a);
select isnt_empty(
  format($$select 1 from public.service_ratings where work_order_id = %L$$, (select id from ids where label = 'accepted')),
  'el líder A ve la calificación de la orden'
);
select tests.clear_auth();

-- 14 · cliente.jefe no puede cambiar el estado de su reclamo (UPDATE solo con complaints.manage)
select tests.authenticate_as(:client1_mgr);
update public.service_complaints set status = 'closed' where id = (select id from ids where label = 'complaint');
select tests.clear_auth();
select is(
  (select status::text from public.service_complaints where id = (select id from ids where label = 'complaint')),
  'open',
  'el cliente no cambia el estado del reclamo'
);

-- 15–17 · admin A asigna el reclamo al líder A y lo pasa a in_review: dos eventos y un aviso complaint_assigned
select tests.authenticate_as(:admin_a);
update public.service_complaints set assigned_to = :leader_a where id = (select id from ids where label = 'complaint');
update public.service_complaints set status = 'in_review' where id = (select id from ids where label = 'complaint');
select tests.clear_auth();
select is(
  (select count(*)::int from public.complaint_events where complaint_id = (select id from ids where label = 'complaint')),
  2,
  'asignar y pasar a in_review crea dos eventos'
);
select results_eq(
  format($$select from_status::text, to_status::text, actor_id from public.complaint_events
           where complaint_id = %L and note is null$$, (select id from ids where label = 'complaint')),
  $$values ('open', 'in_review', '00000000-0000-4000-8000-00000000a001'::uuid)$$,
  'el evento de estado registra open → in_review y al admin A como actor'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = :leader_a and type = 'complaint_assigned'
     and reference_id = (select id from ids where label = 'complaint')),
  1,
  'el líder A tiene un aviso complaint_assigned del reclamo'
);

-- 18–19 · cliente.jefe ve la línea de tiempo de su reclamo; cliente2.jefe no
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  format($$select 1 from public.complaint_events where complaint_id = %L$$, (select id from ids where label = 'complaint')),
  'cliente.jefe ve los eventos de su reclamo'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  format($$select 1 from public.complaint_events where complaint_id = %L$$, (select id from ids where label = 'complaint')),
  'cliente2.jefe → 0 eventos del reclamo del cliente 1'
);
select tests.clear_auth();

select * from finish();
rollback;
