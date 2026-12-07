-- Paso 53 · migración "quotes": totales calculados por la base, número COT-, visibilidad del cliente según estado,
-- aprobación desde el portal que pasa la orden a 'approved', MM012, MM009, MM010, MM002 y autorización directa.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client1_resp '\'00000000-0000-4000-8000-00000000c002\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr002 '\'eeeeeeee-0000-4000-8000-000000000002\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- IVA de la organización A fijado en 13 para el caso de la fórmula.
update public.organizations set tax_rate = 13 where id = :org_a;

-- Dos correctivas de TR-002 en "Esperando aprobación", creadas por el líder A.
select tests.authenticate_as(:leader_a);
insert into ids select 'order1', public.create_work_order(jsonb_build_object(
  'kind', 'corrective', 'client_id', :client_1, 'site_id', :site_1, 'reason', 'Cambio de bushing',
  'equipment_ids', jsonb_build_array(:tr002),
  'template_ids', jsonb_build_object(:tr002, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
insert into ids select 'order2', public.create_work_order(jsonb_build_object(
  'kind', 'corrective', 'client_id', :client_1, 'site_id', :site_1, 'reason', 'Revisión de fuga',
  'equipment_ids', jsonb_build_array(:tr002),
  'template_ids', jsonb_build_object(:tr002, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
update public.work_orders set status = 'awaiting_approval' where id in (select id from ids where label like 'order%');

-- 1–2 · el líder A crea la cotización enlazada a la orden 1; el número tiene la forma COT-AAAA-NNNNNN
select lives_ok(
  format($$insert into public.quotes (organization_id, client_id, work_order_id, description, currency, valid_until)
           values (%L, %L, %L, 'Cotización pgTAP 1', 'CRC', (now() at time zone 'America/Costa_Rica')::date + 15)$$,
         :org_a, :client_1, (select id from ids where label = 'order1')),
  'el líder A (quotes.create) crea una cotización'
);
insert into ids select 'quote1', q.id from public.quotes q where q.description = 'Cotización pgTAP 1';
select matches(
  (select number from public.quotes where id = (select id from ids where label = 'quote1')),
  '^COT-[0-9]{4}-[0-9]{6}$',
  'el número de la cotización tiene la forma COT-AAAA-NNNNNN'
);

-- 3 · ítems 2 × 1000 gravado y 1 × 500 exento: totales iguales a la fórmula de §4.12 calculada aquí
insert into public.quote_items (organization_id, quote_id, kind, description, quantity, unit_price, is_tax_exempt)
values
  (:org_a, (select id from ids where label = 'quote1'), 'labor', 'Mano de obra', 2, 1000, false),
  (:org_a, (select id from ids where label = 'quote1'), 'other', 'Trámite exento', 1, 500, true);
select results_eq(
  $$select subtotal, tax, total from public.quotes where id = (select id from ids where label = 'quote1')$$,
  $$select round(2 * 1000.00 + 1 * 500.00, 2),
           round(2 * 1000.00 * o.tax_rate / 100, 2),
           round(2 * 1000.00 + 1 * 500.00, 2) + round(2 * 1000.00 * o.tax_rate / 100, 2)
    from public.organizations o where o.id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  'subtotal, tax y total coinciden con la fórmula (2 × 1000 gravado + 1 × 500 exento al 13 %)'
);

-- 4 · un total escrito a mano se descarta: la base lo recalcula desde los ítems
update public.quotes set total = 1 where id = (select id from ids where label = 'quote1');
select isnt(
  (select total from public.quotes where id = (select id from ids where label = 'quote1')),
  1.00::numeric,
  'un total escrito a mano se reemplaza por el calculado'
);
select tests.clear_auth();

-- 5 · el técnico 1 (sin quotes.create) no crea cotizaciones
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into public.quotes (organization_id, client_id, description, currency, valid_until)
           values (%L, %L, 'No permitida', 'CRC', current_date + 15)$$, :org_a, :client_1),
  '42501', null,
  'el técnico 1 (sin quotes.create) no crea cotizaciones'
);
select tests.clear_auth();

-- 6 · cliente.jefe no ve la cotización en borrador
select tests.authenticate_as(:client1_mgr);
select is_empty(
  $$select 1 from public.quotes where id = (select id from ids where label = 'quote1')$$,
  'cliente.jefe no ve una cotización en borrador'
);
select tests.clear_auth();

-- 7 · el líder A la envía (quotes.send)
select tests.authenticate_as(:leader_a);
select lives_ok(
  $$update public.quotes set status = 'sent' where id = (select id from ids where label = 'quote1')$$,
  'el líder A (quotes.send) envía la cotización'
);

-- 8 · ítems de una cotización enviada son inmutables → MM010
select throws_ok(
  $$update public.quote_items set unit_price = 1 where quote_id = (select id from ids where label = 'quote1')$$,
  'MM010', null,
  'editar ítems de una cotización enviada → MM010'
);

-- 9 · el personal no aprueba la cotización por su cuenta → MM010
select throws_ok(
  $$update public.quotes set status = 'approved' where id = (select id from ids where label = 'quote1')$$,
  'MM010', null,
  'el líder A no puede marcar aprobada una cotización (solo decide_quote) → MM010'
);

-- 10 · la orden no pasa a approved con una cotización que no está aprobada → MM002
select throws_ok(
  $$update public.work_orders set quote_id = (select id from ids where label = 'quote1'), status = 'approved'
    where id = (select id from ids where label = 'order1')$$,
  'MM002', null,
  'awaiting_approval → approved con una cotización enviada (no aprobada) → MM002'
);
select tests.clear_auth();

-- 11–12 · cliente.jefe ve la cotización enviada y sus ítems; cliente2.jefe no la ve
select tests.authenticate_as(:client1_mgr);
select results_eq(
  $$select count(*) from public.quote_items where quote_id = (select id from ids where label = 'quote1')$$,
  $$select count(*) from public.quote_items i where i.quote_id = (select id from ids where label = 'quote1')
      and exists (select 1 from public.quotes q where q.id = i.quote_id and q.status = 'sent')$$,
  'cliente.jefe ve la cotización enviada con todos sus ítems'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select 1 from public.quotes where id = (select id from ids where label = 'quote1')$$,
  'cliente2.jefe no ve la cotización del cliente 1'
);

-- 13 · cliente2.jefe no decide la cotización de otro cliente → MM012
select throws_ok(
  $$select public.decide_quote((select id from ids where label = 'quote1'), 'approved', null)$$,
  'MM012', null,
  'cliente2.jefe no decide una cotización de otro cliente → MM012'
);
select tests.clear_auth();

-- 14 · cliente.resp (sin quotes.approve) → MM012
select tests.authenticate_as(:client1_resp);
select throws_ok(
  $$select public.decide_quote((select id from ids where label = 'quote1'), 'approved', null)$$,
  'MM012', null,
  'cliente.resp (sin quotes.approve) no decide la cotización → MM012'
);
select tests.clear_auth();

-- 15–18 · cliente.jefe la aprueba: cotización approved, orden approved con quote_id y decisión registrada
select tests.authenticate_as(:client1_mgr);
select lives_ok(
  $$select public.decide_quote((select id from ids where label = 'quote1'), 'approved', 'Proceder')$$,
  'cliente.jefe aprueba la cotización enviada'
);
select is(
  (select status from public.quotes where id = (select id from ids where label = 'quote1')),
  'approved'::public.quote_status,
  'la cotización queda approved'
);
select results_eq(
  $$select decision, client_user_id from public.quote_approvals
    where quote_id = (select id from ids where label = 'quote1')$$,
  $$values ('approved'::text, '00000000-0000-4000-8000-00000000c001'::uuid)$$,
  'la decisión queda registrada a nombre de cliente.jefe'
);
select tests.clear_auth();
select results_eq(
  $$select status::text, quote_id from public.work_orders where id = (select id from ids where label = 'order1')$$,
  $$select 'approved'::text, (select id from ids where label = 'quote1')$$,
  'la orden enlazada pasa a approved con su quote_id'
);

-- 19 · una cotización ya decidida no se vuelve a decidir → MM009
select tests.authenticate_as(:client1_mgr);
select throws_ok(
  $$select public.decide_quote((select id from ids where label = 'quote1'), 'rejected', null)$$,
  'MM009', null,
  'decidir de nuevo una cotización ya aprobada → MM009'
);
select tests.clear_auth();

-- 20 · una cotización enviada con valid_until de ayer → MM009
select tests.authenticate_as(:leader_a);
insert into public.quotes (organization_id, client_id, description, currency, valid_until)
values (:org_a, :client_1, 'Cotización pgTAP vencida', 'CRC', (now() at time zone 'America/Costa_Rica')::date - 1);
insert into ids select 'quote2', q.id from public.quotes q where q.description = 'Cotización pgTAP vencida';
insert into public.quote_items (organization_id, quote_id, kind, description, quantity, unit_price)
values (:org_a, (select id from ids where label = 'quote2'), 'labor', 'Mano de obra', 1, 1000);
update public.quotes set status = 'sent' where id = (select id from ids where label = 'quote2');
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select throws_ok(
  $$select public.decide_quote((select id from ids where label = 'quote2'), 'approved', null)$$,
  'MM009', null,
  'una cotización con valid_until de ayer → MM009'
);
select tests.clear_auth();

-- 21 · el técnico 1 (sin corrective.create) no autoriza trabajos → MM012
select tests.authenticate_as(:tech1);
select throws_ok(
  $$select public.authorize_work((select id from ids where label = 'order2'), 'Ana Rojas', now(),
      'Autorizo el trabajo.', null, false, null)$$,
  'MM012', null,
  'el técnico 1 (sin corrective.create) no autoriza trabajos → MM012'
);
select tests.clear_auth();

-- 22–23 · trabajo energizado sin autorizador calificado → 23514; con datos completos la orden pasa a approved
select tests.authenticate_as(:leader_a);
select throws_ok(
  $$select public.authorize_work((select id from ids where label = 'order2'), 'Ana Rojas', now(),
      'Autorizo el trabajo energizado.', null, true, '  ')$$,
  '23514', null,
  'authorize_work energizado sin autorizador calificado → 23514'
);
insert into ids select 'auth2', public.authorize_work((select id from ids where label = 'order2'), 'Ana Rojas', now(),
  'Autorizo el trabajo energizado.', null, true, 'Ing. Carlos Mora');
select tests.clear_auth();
select results_eq(
  $$select status::text, authorization_id from public.work_orders where id = (select id from ids where label = 'order2')$$,
  $$select 'approved'::text, (select id from ids where label = 'auth2')$$,
  'con datos completos la orden pasa a approved con su authorization_id'
);

-- 24 · cliente.jefe ve la autorización de su orden
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  $$select 1 from public.work_authorizations where id = (select id from ids where label = 'auth2')$$,
  'cliente.jefe (portal.view) ve la autorización de su orden'
);
select tests.clear_auth();

select * from finish();
rollback;
