-- Paso 40 · migración "fault_reports": reporte del cliente, avisos por correo a líderes (y admins según la
-- configuración), aislamiento por cliente, validación y conversión a orden correctiva.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

update public.organizations set notify_management_on_fault_report = true where id = :org_a;

-- 1–4 · cliente.jefe reporta en su sede: aviso por correo pendiente al líder A y, con la opción activa, al admin A
select tests.authenticate_as(:client1_mgr);
select lives_ok(
  $$insert into public.fault_reports (organization_id, client_id, site_id, equipment_id, description, urgency)
    values ('aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
            'dddddddd-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002',
            'Falla uno: el transformador hace ruido fuerte', 'high')$$,
  'cliente.jefe (fault_reports.create) reporta una falla en la sede 1'
);
select tests.clear_auth();
insert into ids select 'report1', id from public.fault_reports
where description = 'Falla uno: el transformador hace ruido fuerte';

select ok(
  (select count(*) from public.notifications n
   where n.reference_id = (select id from ids where label = 'report1') and n.type = 'fault_report'
     and n.channel = 'email' and n.delivery_status = 'pending'
     and n.user_id in (select ur.user_id from public.user_roles ur join public.roles r on r.id = ur.role_id
                       where r.organization_id = :org_a and r.system_key = 'leader' and ur.is_active))
  = (select count(*) from public.user_roles ur join public.roles r on r.id = ur.role_id
     where r.organization_id = :org_a and r.system_key = 'leader' and ur.is_active),
  'cada líder de la organización recibe un aviso fault_report por correo en pending'
);
select results_eq(
  $$select count(*)::int from public.notifications
    where reference_id = (select id from ids where label = 'report1')
      and user_id = '00000000-0000-4000-8000-00000000a002' and type = 'fault_report'
      and channel = 'email' and delivery_status = 'pending'$$,
  $$values (1)$$,
  'el líder A tiene un aviso pendiente por correo del reporte'
);
select results_eq(
  $$select count(*)::int from public.notifications
    where reference_id = (select id from ids where label = 'report1')
      and user_id = '00000000-0000-4000-8000-00000000a001' and type = 'fault_report'$$,
  $$values (1)$$,
  'con notify_management_on_fault_report = true el admin A también recibe el aviso'
);

-- 5–6 · con la opción apagada, solo los líderes
update public.organizations set notify_management_on_fault_report = false where id = :org_a;
select tests.authenticate_as(:client1_mgr);
insert into public.fault_reports (organization_id, client_id, site_id, description)
values (:org_a, :client_1, :site_1, 'Falla dos: el UPS no enciende');
select tests.clear_auth();
insert into ids select 'report2', id from public.fault_reports where description = 'Falla dos: el UPS no enciende';
select is_empty(
  $$select 1 from public.notifications
    where reference_id = (select id from ids where label = 'report2')
      and user_id = '00000000-0000-4000-8000-00000000a001'$$,
  'con notify_management_on_fault_report = false el admin A no recibe el aviso'
);
select isnt_empty(
  $$select 1 from public.notifications
    where reference_id = (select id from ids where label = 'report2')
      and user_id = '00000000-0000-4000-8000-00000000a002'$$,
  'con la opción apagada el líder A sí recibe el aviso'
);

-- 7–9 · validación y aislamiento al insertar
select tests.authenticate_as(:client1_mgr);
select throws_ok(
  $$insert into public.fault_reports (organization_id, client_id, site_id, description)
    values ('aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000002',
            'dddddddd-0000-4000-8000-000000000002', 'Falla en la sede de otro cliente')$$,
  '42501', null,
  'cliente.jefe reportando la sede 2 (de otro cliente) → 42501'
);
select throws_ok(
  $$insert into public.fault_reports (organization_id, client_id, site_id, description)
    values ('aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
            'dddddddd-0000-4000-8000-000000000001', 'Ruido')$$,
  '23514', null,
  'una descripción de 5 caracteres → 23514'
);
select isnt_empty(
  $$select 1 from public.fault_reports where client_id = 'cccccccc-0000-4000-8000-000000000001'$$,
  'cliente.jefe ve los reportes de su cliente'
);
select tests.clear_auth();

-- 10–12 · lectura: otro cliente y el técnico no ven nada; el líder sí
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select 1 from public.fault_reports where client_id = 'cccccccc-0000-4000-8000-000000000001'$$,
  'cliente2.jefe ve 0 reportes del cliente 1'
);
select tests.clear_auth();
select tests.authenticate_as(:tech1);
select is_empty($$select 1 from public.fault_reports$$, 'el técnico 1 ve 0 reportes');
select tests.clear_auth();
select tests.authenticate_as(:leader_a);
select isnt_empty(
  $$select 1 from public.fault_reports where id = (select id from ids where label = 'report1')$$,
  'el líder A (fault_reports.manage) ve el reporte'
);

-- 13–14 · una correctiva creada con fault_report_id convierte el reporte
insert into ids select 'order', public.create_work_order(jsonb_build_object(
  'kind', 'corrective', 'client_id', :client_1, 'site_id', :site_1, 'reason', 'Atender el reporte de falla',
  'fault_report_id', (select id from ids where label = 'report1'),
  'equipment_ids', jsonb_build_array(:tr002),
  'template_ids', jsonb_build_object(:tr002, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();
select results_eq(
  $$select status, converted_work_order_id from public.fault_reports
    where id = (select id from ids where label = 'report1')$$,
  $$select 'converted'::text, (select id from ids where label = 'order')$$,
  'el reporte queda converted con converted_work_order_id igual a la orden creada'
);
select is(
  (select status from public.fault_reports where id = (select id from ids where label = 'report2')),
  'open',
  'el otro reporte sigue open'
);

-- 15–16 · UPDATE solo con fault_reports.manage
select tests.authenticate_as(:client1_mgr);
update public.fault_reports set status = 'dismissed' where id = (select id from ids where label = 'report2');
select tests.clear_auth();
select is(
  (select status from public.fault_reports where id = (select id from ids where label = 'report2')),
  'open',
  'el usuario del cliente no puede cambiar el estado de su reporte'
);
select tests.authenticate_as(:leader_a);
select lives_ok(
  $$update public.fault_reports set status = 'dismissed' where id = (select id from ids where label = 'report2')$$,
  'el líder A descarta el reporte'
);
select tests.clear_auth();

select * from finish();
rollback;
