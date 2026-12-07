-- Paso 58 · migración "expenses": categorías sembradas, alta del técnico asignado, anti-duplicado por
-- client_request_id, visibilidad, revisión del líder de la orden, MM003 al revisar lo propio, 23514 sin motivo,
-- 42501 sin expenses.approve, corrección de un rechazado y Storage del bucket expense-receipts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Orden 1: líder A como líder asignado y técnico 1 en la cuadrilla. Orden 2: solo técnico 2.
select tests.authenticate_as(:leader_a);
insert into ids select 'order1', public.create_work_order(jsonb_build_object(
  'kind', 'corrective', 'client_id', :client_1, 'site_id', :site_1, 'reason', 'Viáticos pgTAP 1',
  'equipment_ids', jsonb_build_array(:tr002),
  'template_ids', jsonb_build_object(:tr002, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(
    jsonb_build_object('user_id', :leader_a, 'is_lead', true),
    jsonb_build_object('user_id', :tech1, 'is_lead', false))));
insert into ids select 'order2', public.create_work_order(jsonb_build_object(
  'kind', 'corrective', 'client_id', :client_1, 'site_id', :site_1, 'reason', 'Viáticos pgTAP 2',
  'equipment_ids', jsonb_build_array(:tr002),
  'template_ids', jsonb_build_object(:tr002, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech2, 'is_lead', true))));
select tests.clear_auth();

-- El admin A también va en la cuadrilla de la orden 1 para registrar un gasto propio.
insert into public.work_order_assignments (organization_id, work_order_id, user_id, is_lead)
values (:org_a, (select id from ids where label = 'order1'), :admin_a, false);

insert into ids values ('crid1', gen_random_uuid()), ('crid2', gen_random_uuid()), ('crid_admin', gen_random_uuid());

-- 1 · la organización A tiene las 7 categorías sembradas
select set_eq(
  $$select name from public.expense_categories where organization_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  array['Combustible', 'Alimentación', 'Hospedaje', 'Peajes', 'Parqueo', 'Materiales/insumos', 'Otros'],
  'la organización A tiene las 7 categorías sembradas'
);

-- 2 · técnico 1 registra un gasto en su orden
select tests.authenticate_as(:tech1);
select lives_ok(
  format($$insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency,
                                        status, client_request_id)
           values (%L, %L, (select id from public.expense_categories where organization_id = %L and name = 'Combustible'),
                   current_date, 15000, 'CRC', 'submitted', %L)$$,
         :org_a, (select id from ids where label = 'order1'), :org_a, (select id from ids where label = 'crid1')),
  'técnico 1 registra un gasto en una orden asignada'
);
insert into ids select 'exp1', e.id from public.expenses e where e.client_request_id = (select id from ids where label = 'crid1');

-- 3 · en una orden no asignada → 42501
select throws_ok(
  format($$insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency,
                                        status, client_request_id)
           values (%L, %L, (select id from public.expense_categories where organization_id = %L and name = 'Peajes'),
                   current_date, 1000, 'CRC', 'submitted', gen_random_uuid())$$,
         :org_a, (select id from ids where label = 'order2'), :org_a),
  '42501', null,
  'técnico 1 en una orden no asignada → 42501'
);

-- 4 · el mismo client_request_id dos veces → 23505
select throws_ok(
  format($$insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency,
                                        status, client_request_id)
           values (%L, %L, (select id from public.expense_categories where organization_id = %L and name = 'Combustible'),
                   current_date, 15000, 'CRC', 'submitted', %L)$$,
         :org_a, (select id from ids where label = 'order1'), :org_a, (select id from ids where label = 'crid1')),
  '23505', null,
  'el mismo client_request_id dos veces → 23505'
);

-- Segundo gasto del técnico 1, para el rechazo y la corrección.
insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency, status, client_request_id)
values (:org_a, (select id from ids where label = 'order1'),
        (select id from public.expense_categories where organization_id = :org_a and name = 'Alimentación'),
        current_date, 4500, 'CRC', 'submitted', (select id from ids where label = 'crid2'));
insert into ids select 'exp2', e.id from public.expenses e where e.client_request_id = (select id from ids where label = 'crid2');

-- 5 · técnico 1 ve sus gastos
select isnt_empty(
  $$select 1 from public.expenses where id = (select id from ids where label = 'exp1')$$,
  'técnico 1 ve su propio gasto'
);
select tests.clear_auth();

-- 6 · técnico 2 no ve los gastos del técnico 1
select tests.authenticate_as(:tech2);
select is_empty(
  $$select 1 from public.expenses where submitted_by = '00000000-0000-4000-8000-00000000a004'$$,
  'técnico 2 → 0 gastos del técnico 1'
);
select tests.clear_auth();

-- 7 · el admin de otra organización no ve los gastos de la organización A
select tests.authenticate_as(:admin_b);
select is_empty(
  $$select 1 from public.expenses where organization_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  'el admin de la organización B → 0 gastos de la organización A'
);
select tests.clear_auth();

-- 8–10 · el líder A (líder de la orden, con expenses.approve) ve el gasto y lo aprueba
select tests.authenticate_as(:leader_a);
select isnt_empty(
  $$select 1 from public.expenses where id = (select id from ids where label = 'exp1')$$,
  'el líder de la orden ve el gasto del técnico 1'
);
select lives_ok(
  format($$insert into public.expense_reviews (organization_id, expense_id, decision) values (%L, %L, 'approved')$$,
         :org_a, (select id from ids where label = 'exp1')),
  'el líder A aprueba el gasto'
);
select is(
  (select status from public.expenses where id = (select id from ids where label = 'exp1')),
  'approved'::public.expense_status,
  'el gasto aprobado queda approved'
);

-- 11 · rechazo sin motivo → 23514 (y el gasto sigue enviado)
select throws_ok(
  format($$insert into public.expense_reviews (organization_id, expense_id, decision, reason) values (%L, %L, 'rejected', '  ')$$,
         :org_a, (select id from ids where label = 'exp2')),
  '23514', null,
  'rechazo sin motivo → 23514'
);
select is(
  (select status from public.expenses where id = (select id from ids where label = 'exp2')),
  'submitted'::public.expense_status,
  'el rechazo fallido no cambia el estado del gasto'
);

-- 13 · rechazo con motivo
select lives_ok(
  format($$insert into public.expense_reviews (organization_id, expense_id, decision, reason)
           values (%L, %L, 'rejected', 'Falta el comprobante')$$,
         :org_a, (select id from ids where label = 'exp2')),
  'el líder A rechaza el gasto con motivo'
);
select tests.clear_auth();

-- 14 · admin A registra un gasto propio y lo revisa → MM003
select tests.authenticate_as(:admin_a);
insert into public.expenses (organization_id, work_order_id, category_id, spent_on, amount, currency, status, client_request_id)
values (:org_a, (select id from ids where label = 'order1'),
        (select id from public.expense_categories where organization_id = :org_a and name = 'Parqueo'),
        current_date, 2000, 'CRC', 'submitted', (select id from ids where label = 'crid_admin'));
insert into ids select 'exp_admin', e.id from public.expenses e
where e.client_request_id = (select id from ids where label = 'crid_admin');
select throws_ok(
  format($$insert into public.expense_reviews (organization_id, expense_id, decision) values (%L, %L, 'approved')$$,
         :org_a, (select id from ids where label = 'exp_admin')),
  'MM003', null,
  'admin A revisando su propio gasto → MM003'
);

-- 15 · el admin A (rol admin con expenses.approve) ve los gastos del técnico 1 aunque no lidere la orden
select isnt_empty(
  $$select 1 from public.expenses where submitted_by = '00000000-0000-4000-8000-00000000a004'$$,
  'el admin A ve los gastos del técnico 1'
);
select tests.clear_auth();

-- 16 · control A (sin expenses.approve) revisando → 42501
select tests.authenticate_as(:control_a);
select throws_ok(
  format($$insert into public.expense_reviews (organization_id, expense_id, decision) values (%L, %L, 'approved')$$,
         :org_a, (select id from ids where label = 'exp_admin')),
  '42501', null,
  'control A revisando un gasto → 42501'
);
select tests.clear_auth();

-- 17 · técnico 1 edita su gasto rechazado → corrected
select tests.authenticate_as(:tech1);
update public.expenses set amount = 4800, notes = 'Comprobante agregado'
where id = (select id from ids where label = 'exp2');
select is(
  (select status from public.expenses where id = (select id from ids where label = 'exp2')),
  'corrected'::public.expense_status,
  'el gasto rechazado que edita su autor queda corrected'
);

-- 18 · técnico 1 no edita un gasto aprobado (la política UPDATE no lo alcanza)
update public.expenses set amount = 1 where id = (select id from ids where label = 'exp1');
select is(
  (select amount from public.expenses where id = (select id from ids where label = 'exp1')),
  15000.00::numeric,
  'un gasto aprobado no cambia al editarlo'
);

-- 19–20 · Storage expense-receipts: técnico 1 sube a {org}/{orden asignada}/ y no a una orden ajena
select lives_ok(
  format($$insert into storage.objects (bucket_id, name) values ('expense-receipts', %L)$$,
         :org_a || '/' || (select id from ids where label = 'order1') || '/' || gen_random_uuid() || '.jpg'),
  'técnico 1 sube un comprobante a expense-receipts/{org}/{orden asignada}/'
);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name) values ('expense-receipts', %L)$$,
         :org_a || '/' || (select id from ids where label = 'order2') || '/' || gen_random_uuid() || '.jpg'),
  '42501', null,
  'técnico 1 no sube comprobantes a la carpeta de una orden no asignada'
);
select tests.clear_auth();

select * from finish();
rollback;
