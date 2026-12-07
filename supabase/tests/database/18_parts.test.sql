-- Paso 51 · migración "parts": costo separado del precio, snapshot de precio y costo en la orden, visibilidad por
-- permiso y aislamiento de técnicos y clientes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Orden de TR-001 con el técnico 1 como líder, seguridad respondida e iniciada (in_progress).
select tests.authenticate_as(:leader_a);
insert into ids select 'order', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();
select tests.authenticate_as(:tech1);
insert into public.work_order_safety_results (organization_id, work_order_id, safety_step_id, response)
select s.organization_id, s.work_order_id, s.id, 'confirmado' from public.work_order_safety_steps s
where s.work_order_id = (select id from ids where label = 'order');
update public.work_orders set status = 'in_progress' where id = (select id from ids where label = 'order');
select tests.clear_auth();

-- 1–4 · el admin A crea FUS-10A (precio 2500) y su costo (1200); el técnico 1 no crea repuestos
select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$insert into public.parts (organization_id, code, name, sale_price) values (%L, 'FUS-10A', 'Fusible 10A', 2500)$$, :org_a),
  'el admin A crea el repuesto FUS-10A'
);
insert into ids select 'part', p.id from public.parts p where p.organization_id = :org_a and p.code = 'FUS-10A';
select lives_ok(
  format($$insert into public.part_costs (organization_id, part_id, unit_cost) values (%L, %L, 1200)$$,
         :org_a, (select id from ids where label = 'part')),
  'el admin A registra el costo 1200'
);
select tests.clear_auth();
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into public.parts (organization_id, code, name, sale_price) values (%L, 'FUS-20A', 'Fusible 20A', 3000)$$, :org_a),
  '42501', null,
  'el técnico 1 (sin templates.edit) no crea repuestos'
);
select throws_ok(
  format($$insert into public.part_costs (organization_id, part_id, unit_cost) values (%L, %L, 1)$$,
         :org_a, (select id from ids where label = 'part')),
  '42501', null,
  'el técnico 1 (sin costs.view) no registra costos'
);
select tests.clear_auth();

-- 5–7 · visibilidad del costo: líder sin costs.view ni parts.view_cost → 0 filas; admin sí
select tests.authenticate_as(:leader_a);
select isnt_empty(
  $$select 1 from public.parts where code = 'FUS-10A'$$,
  'el líder A ve el repuesto (P2)'
);
select is_empty(
  $$select 1 from public.part_costs$$,
  'el líder A ve 0 filas de part_costs'
);
select tests.clear_auth();
select tests.authenticate_as(:admin_a);
select is(
  (select unit_cost from public.part_costs where part_id = (select id from ids where label = 'part')),
  1200.00::numeric,
  'el admin A ve el costo'
);
select tests.clear_auth();

-- 8–9 · snapshot: el técnico 1 registra 2 unidades; el precio enviado se ignora y se copia el vigente
select tests.authenticate_as(:tech1);
select lives_ok(
  format($$insert into public.work_order_parts (organization_id, work_order_id, part_id, quantity, unit_price_at_time, currency)
           values (%L, %L, %L, 2, 1, 'USD')$$,
         :org_a, (select id from ids where label = 'order'), (select id from ids where label = 'part')),
  'el técnico 1 registra 2 unidades en su orden en progreso'
);
select tests.clear_auth();
insert into ids select 'wop', w.id from public.work_order_parts w where w.work_order_id = (select id from ids where label = 'order');
select results_eq(
  format($$select w.unit_price_at_time, w.currency::text, c.unit_cost_at_time
           from public.work_order_parts w join public.work_order_part_costs c on c.work_order_part_id = w.id
           where w.id = %L$$, (select id from ids where label = 'wop')),
  format($$select p.sale_price, p.currency::text, c.unit_cost from public.parts p join public.part_costs c on c.part_id = p.id
           where p.id = %L$$, (select id from ids where label = 'part')),
  'unit_price_at_time, moneda y unit_cost_at_time son los vigentes del catálogo'
);

-- 10–11 · cambiar precio y costo después no altera la orden
select tests.authenticate_as(:admin_a);
update public.parts set sale_price = 3100 where id = (select id from ids where label = 'part');
update public.part_costs set unit_cost = 1550 where part_id = (select id from ids where label = 'part');
select tests.clear_auth();
select results_eq(
  format($$select w.unit_price_at_time, c.unit_cost_at_time
           from public.work_order_parts w join public.work_order_part_costs c on c.work_order_part_id = w.id
           where w.id = %L$$, (select id from ids where label = 'wop')),
  $$values (2500.00::numeric, 1200.00::numeric)$$,
  'tras cambiar precio y costo, la orden conserva 2500 y 1200'
);
select isnt(
  (select sale_price from public.parts where id = (select id from ids where label = 'part')),
  (select unit_price_at_time from public.work_order_parts where id = (select id from ids where label = 'wop')),
  'el precio vigente del catálogo ya es otro'
);

-- 12–15 · el técnico 1 ve su repuesto pero no el costo, y no puede cambiar el precio copiado
select tests.authenticate_as(:tech1);
select isnt_empty(
  format($$select 1 from public.work_order_parts where id = %L$$, (select id from ids where label = 'wop')),
  'el técnico 1 (asignado) ve el repuesto de su orden'
);
select is_empty(
  $$select 1 from public.work_order_part_costs$$,
  'el técnico 1 ve 0 filas de work_order_part_costs'
);
select throws_ok(
  format($$update public.work_order_parts set unit_price_at_time = 1 where id = %L$$, (select id from ids where label = 'wop')),
  'MM010', null,
  'cambiar el precio copiado → MM010'
);
select lives_ok(
  format($$update public.work_order_parts set is_active = false where id = %L$$, (select id from ids where label = 'wop')),
  'el técnico 1 quita (desactiva) el repuesto'
);
select tests.clear_auth();

-- 16–17 · el técnico 2 (no asignado) no inserta ni ve repuestos de esa orden
select tests.authenticate_as(:tech2);
select throws_ok(
  format($$insert into public.work_order_parts (organization_id, work_order_id, part_id, quantity, unit_price_at_time, currency)
           values (%L, %L, %L, 1, 0, 'CRC')$$,
         :org_a, (select id from ids where label = 'order'), (select id from ids where label = 'part')),
  '42501', null,
  'el técnico 2 insertando en una orden ajena → 42501'
);
select is_empty(
  format($$select 1 from public.work_order_parts where work_order_id = %L$$, (select id from ids where label = 'order')),
  'el técnico 2 no ve los repuestos de esa orden'
);
select tests.clear_auth();

-- 18–19 · el cliente no ve el catálogo ni los costos
select tests.authenticate_as(:client1_mgr);
select is_empty($$select 1 from public.parts$$, 'cliente.jefe ve 0 repuestos');
select is_empty($$select 1 from public.part_costs$$, 'cliente.jefe ve 0 costos');
select tests.clear_auth();

select * from finish();
rollback;
