-- Paso 57 · migración "quote_expiry": expire_quotes vence solo las cotizaciones enviadas con valid_until anterior a
-- la fecha dada, una segunda llamada no vence nada y authenticated no puede ejecutarla.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;
create temporary table today (d date) on commit drop;
grant select on today to authenticated;
insert into today select (now() at time zone 'America/Costa_Rica')::date;

-- Tres cotizaciones del líder A: enviada vencida ayer, enviada vigente hoy y borrador vencido ayer.
select tests.authenticate_as(:leader_a);
insert into public.quotes (organization_id, client_id, description, currency, valid_until)
values
  (:org_a, :client_1, 'pgTAP 21 enviada vencida', 'CRC', (select d from today) - 1),
  (:org_a, :client_1, 'pgTAP 21 enviada vigente', 'CRC', (select d from today)),
  (:org_a, :client_1, 'pgTAP 21 borrador vencido', 'CRC', (select d from today) - 1);
insert into ids
select case q.description
         when 'pgTAP 21 enviada vencida' then 'sent_past'
         when 'pgTAP 21 enviada vigente' then 'sent_today'
         else 'draft_past' end, q.id
from public.quotes q where q.description like 'pgTAP 21 %';
update public.quotes set status = 'sent' where id in (select id from ids where label like 'sent_%');
select tests.clear_auth();

-- Cotizaciones enviadas vencidas antes de la llamada, contadas por la propia prueba (incluye las sembradas).
create temporary table due (n int) on commit drop;
insert into due select count(*) from public.quotes where status = 'sent' and valid_until < (select d from today);

-- 1 · la llamada devuelve cuántas cotizaciones enviadas vencidas había
select is(
  public.expire_quotes((select d from today)),
  (select n from due),
  'expire_quotes devuelve el número de cotizaciones enviadas con valid_until anterior a la fecha'
);

-- 2–4 · solo vence la enviada de ayer; la vigente de hoy y el borrador vencido no cambian
select is(
  (select status from public.quotes where id = (select id from ids where label = 'sent_past')),
  'expired'::public.quote_status,
  'la cotización enviada con valid_until de ayer queda expired'
);
select is(
  (select status from public.quotes where id = (select id from ids where label = 'sent_today')),
  'sent'::public.quote_status,
  'la cotización enviada con valid_until de hoy sigue sent'
);
select is(
  (select status from public.quotes where id = (select id from ids where label = 'draft_past')),
  'draft'::public.quote_status,
  'el borrador con valid_until de ayer sigue draft'
);

-- 5 · una segunda llamada el mismo día no vence nada
select is(public.expire_quotes((select d from today)), 0, 'una segunda llamada devuelve 0');

-- 6 · un usuario autenticado no puede ejecutar la función del cron
select tests.authenticate_as(:leader_a);
select throws_ok(
  $$select public.expire_quotes(current_date)$$,
  '42501', null,
  'authenticated llamando expire_quotes → 42501'
);
select tests.clear_auth();

select * from finish();
rollback;
