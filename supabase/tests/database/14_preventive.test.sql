-- Paso 38 · migración "preventive_notifications": sugerencias del cron, idempotencia, exclusión de equipos con
-- preventiva abierta, avisos a líderes, función solo para service_role y RLS de sugerencias y notificaciones.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''
\set tr003 '\'eeeeeeee-0000-4000-8000-000000000003\''

create temporary table runs (label text primary key, n int) on commit drop;
grant all on runs to authenticated;

-- Datos: líder A abre una preventiva sobre TR-003; luego, como postgres, TR-001 y TR-003 quedan vencidos.
select tests.authenticate_as(:leader_a);
do $$
begin
  perform public.create_work_order(jsonb_build_object(
    'kind', 'preventive', 'client_id', 'cccccccc-0000-4000-8000-000000000001',
    'site_id', 'dddddddd-0000-4000-8000-000000000001',
    'equipment_ids', jsonb_build_array('eeeeeeee-0000-4000-8000-000000000003'),
    'assignments', jsonb_build_array(jsonb_build_object('user_id', '00000000-0000-4000-8000-00000000a004',
                                                        'is_lead', true))));
end $$;
select tests.clear_auth();

update public.equipment set last_maintenance_on = current_date - 200 where id in (:tr001, :tr003);
delete from public.notifications;
delete from public.preventive_suggestions;

-- 1–6 · primera y segunda ejecución
insert into runs select 'first', public.compute_preventive_suggestions(current_date);
select ok(
  (select n from runs where label = 'first') = (select count(*)::int from public.preventive_suggestions),
  'la función devuelve cuántas sugerencias nuevas creó'
);
select results_eq(
  $$select count(*)::int from public.preventive_suggestions
    where equipment_id = 'eeeeeeee-0000-4000-8000-000000000001' and status = 'open' and source = 'cron'$$,
  $$values (1)$$,
  'TR-001 vencido recibe exactamente una sugerencia open'
);
select is_empty(
  $$select 1 from public.preventive_suggestions where equipment_id = 'eeeeeeee-0000-4000-8000-000000000002'$$,
  'TR-002, al día, no recibe sugerencia'
);
select is_empty(
  $$select 1 from public.preventive_suggestions where equipment_id = 'eeeeeeee-0000-4000-8000-000000000003'$$,
  'TR-003 vencido con una preventiva abierta no recibe sugerencia'
);
insert into runs select 'second', public.compute_preventive_suggestions(current_date);
select is((select n from runs where label = 'second'), 0, 'una segunda ejecución el mismo día devuelve 0');
select is(
  (select count(*)::int from public.preventive_suggestions where equipment_id = :tr001),
  1,
  'la segunda ejecución no duplica la sugerencia de TR-001'
);

-- 7–8 · avisos: uno por líder activo de la organización
select ok(
  (select count(*) from public.notifications n
   join public.preventive_suggestions s on s.id = n.reference_id
   where s.equipment_id = :tr001 and n.type = 'preventive_due' and n.channel = 'in_app')
  = (select count(*) from public.user_roles ur
     join public.roles r on r.id = ur.role_id
     where r.organization_id = :org_a and r.system_key = 'leader' and ur.is_active)
  and (select count(*) from public.notifications where type = 'preventive_due') > 0,
  'cada líder de la organización recibe un aviso preventive_due por la sugerencia de TR-001'
);
select results_eq(
  $$select count(*)::int from public.notifications n
    join public.preventive_suggestions s on s.id = n.reference_id
    where n.user_id = '00000000-0000-4000-8000-00000000a002'
      and s.equipment_id = 'eeeeeeee-0000-4000-8000-000000000001' and n.type = 'preventive_due'$$,
  $$values (1)$$,
  'el líder A tiene un aviso preventive_due de TR-001'
);

-- 9 · un usuario autenticado no puede ejecutar la función del cron
select tests.authenticate_as(:leader_a);
select throws_ok(
  $$select public.compute_preventive_suggestions(current_date)$$,
  '42501', null,
  'authenticated llamando compute_preventive_suggestions → 42501'
);

-- 10–12 · preventive_suggestions: SELECT e INSERT con orders.create
select isnt_empty(
  $$select 1 from public.preventive_suggestions where equipment_id = 'eeeeeeee-0000-4000-8000-000000000001'$$,
  'el líder A (orders.create) ve la sugerencia de TR-001'
);
select lives_ok(
  $$insert into public.preventive_suggestions (organization_id, equipment_id, due_on, source)
    values ('aaaaaaaa-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002',
            current_date + 10, 'client_request')$$,
  'el líder A inserta una sugerencia client_request para TR-002'
);

-- 12–15 · notifications: solo las propias; UPDATE solo de read_at
select ok(
  (select count(*) from public.notifications) > 0
  and not exists (select 1 from public.notifications where user_id <> :leader_a),
  'el líder A ve sus avisos y ninguno ajeno'
);
select lives_ok(
  $$update public.notifications set read_at = now() where user_id = '00000000-0000-4000-8000-00000000a002'$$,
  'el líder A marca sus avisos como leídos'
);
select throws_ok(
  $$update public.notifications set type = 'otro' where user_id = '00000000-0000-4000-8000-00000000a002'$$,
  '42501', null,
  'el líder A no puede cambiar otra columna que read_at'
);
select throws_ok(
  $$insert into public.notifications (organization_id, user_id, type)
    values ('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000a002', 'preventive_due')$$,
  '42501', null,
  'authenticated no inserta avisos'
);
select tests.clear_auth();

-- 16–18 · técnico 1: sin orders.create no ve ni crea sugerencias; no ve avisos ajenos
select tests.authenticate_as(:tech1);
select is_empty($$select 1 from public.preventive_suggestions$$, 'el técnico 1 ve 0 sugerencias');
select throws_ok(
  $$insert into public.preventive_suggestions (organization_id, equipment_id, due_on)
    values ('aaaaaaaa-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002', current_date)$$,
  '42501', null,
  'el técnico 1 no inserta sugerencias'
);
update public.notifications set read_at = null where user_id = :leader_a;
select tests.clear_auth();
select is(
  (select count(*)::int from public.notifications where user_id = :leader_a and read_at is null),
  0,
  'el técnico 1 no puede cambiar avisos del líder A'
);

-- 19–20 · usuario del cliente: solo sugerencias client_request de sus equipos
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  $$select 1 from public.preventive_suggestions where source = 'client_request'$$,
  'el jefe del cliente 1 ve la sugerencia client_request de su equipo'
);
select is_empty(
  $$select 1 from public.preventive_suggestions where source = 'cron'$$,
  'el jefe del cliente 1 no ve sugerencias del cron'
);
select tests.clear_auth();

select * from finish();
rollback;
