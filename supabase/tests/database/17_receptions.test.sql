-- Paso 48 · migración "receptions": recepción remota y en sitio, sugerencias pedidas por el cliente, informes
-- inmutables, visibilidad de recepciones e informes y Storage 'signatures'.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client1_resp '\'00000000-0000-4000-8000-00000000c002\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Lleva una orden de 'scheduled' a 'pending_acceptance' como postgres: responde la seguridad, registra todos los
-- resultados y una foto por paso requires_photo a nombre del técnico 1, y transiciona con mmi.system_transition.
create function pg_temp.to_pending(p_order uuid, p_until public.order_status) returns void
language plpgsql as $$
begin
  perform set_config('mmi.system_transition', 'on', true);
  insert into public.work_order_safety_results (organization_id, work_order_id, safety_step_id, response, responsible_id)
  select s.organization_id, s.work_order_id, s.id, 'confirmado', '00000000-0000-4000-8000-00000000a004'::uuid
  from public.work_order_safety_steps s where s.work_order_id = p_order;
  update public.work_orders set status = 'in_progress' where id = p_order;
  if p_until = 'in_progress' then
    perform set_config('mmi.system_transition', 'off', true);
    return;
  end if;
  insert into public.work_order_results (organization_id, work_order_id, step_id, value_number, value_text, recorded_by)
  select s.organization_id, s.work_order_id, s.id,
         case when s.cp_data_type = 'number' then 1500 end,
         case when s.cp_data_type = 'option' then (s.cp_options ->> 0)
              when s.cp_data_type = 'text' then 'OK' end, '00000000-0000-4000-8000-00000000a004'::uuid
  from public.work_order_checklist_steps s where s.work_order_id = p_order;
  insert into public.work_order_photos (organization_id, work_order_id, step_id, storage_path, moment, gps_status, taken_by)
  select s.organization_id, s.work_order_id, s.id,
         s.organization_id::text || '/' || p_order::text || '/' || s.id::text || '.jpg', 'during', 'unavailable', '00000000-0000-4000-8000-00000000a004'::uuid
  from public.work_order_checklist_steps s where s.work_order_id = p_order and s.requires_photo;
  update public.work_orders set status = 'completed' where id = p_order;
  update public.work_orders set status = 'pending_acceptance' where id = p_order;
  perform set_config('mmi.system_transition', 'off', true);
end $$;

-- Datos: líder A crea tres preventivas de TR-001 para el cliente 1, con el técnico 1 como líder y el técnico 2 en
-- la cuadrilla. 'remote' y 'onsite' quedan en pending_acceptance; 'started' queda en in_progress.
select tests.authenticate_as(:leader_a);
insert into ids
select label, public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(
    jsonb_build_object('user_id', :tech1, 'is_lead', true),
    jsonb_build_object('user_id', :tech2, 'is_lead', false))))
from (values ('remote'), ('onsite'), ('started')) as v (label);
select tests.clear_auth();

select pg_temp.to_pending((select id from ids where label = 'remote'), 'pending_acceptance');
select pg_temp.to_pending((select id from ids where label = 'onsite'), 'pending_acceptance');
select pg_temp.to_pending((select id from ids where label = 'started'), 'in_progress');

-- 1–4 · cliente.resp (work.accept) acepta en remoto y pide la próxima preventiva
select tests.authenticate_as(:client1_resp);
select lives_ok(
  format($$select public.record_reception(%L, 'accepted', null, null, true)$$, (select id from ids where label = 'remote')),
  'cliente.resp registra una recepción aceptada'
);
select tests.clear_auth();
select is(
  (select status::text from public.work_orders where id = (select id from ids where label = 'remote')),
  'accepted',
  'la orden queda accepted'
);
select is(
  (select count(*) from public.work_receptions
   where work_order_id = (select id from ids where label = 'remote') and channel = 'remote'
     and client_user_id = :client1_resp),
  1::bigint,
  'existe una recepción remote de cliente.resp'
);
select is(
  (select count(*) from public.preventive_suggestions p
   where p.source = 'client_request' and p.status = 'open'
     and p.due_on = (now() at time zone 'America/Costa_Rica')::date
     and p.equipment_id in (select e.equipment_id from public.work_order_equipment e
                            where e.work_order_id = (select id from ids where label = 'remote'))),
  (select count(*) from public.work_order_equipment e where e.work_order_id = (select id from ids where label = 'remote')),
  'con p_request_next hay una sugerencia client_request por equipo de la orden'
);

-- 5–9 · rechazos: sin comentario, sin work.accept, otro cliente, fuera de estado, escritura directa
select tests.authenticate_as(:client1_resp);
select throws_ok(
  format($$select public.record_reception(%L, 'accepted_with_notes', '  ', null)$$, (select id from ids where label = 'onsite')),
  '23514', null,
  'accepted_with_notes sin comentario → 23514'
);
select throws_ok(
  format($$select public.record_reception(%L, 'accepted', null, null)$$, (select id from ids where label = 'started')),
  'MM002', null,
  'una orden en in_progress → MM002'
);
select throws_ok(
  format($$insert into public.work_receptions (organization_id, work_order_id, channel, client_user_id, decision)
           values (%L, %L, 'remote', %L, 'accepted')$$,
         :org_a, (select id from ids where label = 'onsite'), :client1_resp),
  '42501', null,
  'insertar una recepción directamente → 42501'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select throws_ok(
  format($$select public.record_reception(%L, 'accepted', null, null)$$, (select id from ids where label = 'onsite')),
  'MM012', null,
  'cliente.jefe (sin work.accept) → MM012'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select throws_ok(
  format($$select public.record_reception(%L, 'accepted', null, null)$$, (select id from ids where label = 'onsite')),
  'MM012', null,
  'cliente2.jefe (otro cliente) → MM012'
);
select tests.clear_auth();

-- 10–13 · en sitio: el técnico 2 (no líder) no puede; el técnico 1 (líder) sí
select tests.authenticate_as(:tech2);
select throws_ok(
  format($$select public.record_onsite_reception(%L, 'accepted', null, 'Ana Rojas', %L)$$,
         (select id from ids where label = 'onsite'),
         :org_a || '/' || (select id from ids where label = 'onsite') || '/firma.png'),
  'MM012', null,
  'técnico 2 (no líder) → MM012'
);
select tests.clear_auth();
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$select public.record_onsite_reception(%L, 'accepted', null, ' ', %L)$$,
         (select id from ids where label = 'onsite'),
         :org_a || '/' || (select id from ids where label = 'onsite') || '/firma.png'),
  '23514', null,
  'en sitio sin nombre de quien firma → 23514'
);
select lives_ok(
  format($$select public.record_onsite_reception(%L, 'accepted', null, 'Ana Rojas', %L)$$,
         (select id from ids where label = 'onsite'),
         :org_a || '/' || (select id from ids where label = 'onsite') || '/firma.png'),
  'técnico 1 (líder) registra la recepción en sitio con nombre y firma'
);
select tests.clear_auth();
select results_eq(
  format($$select o.status::text, r.channel, r.signer_name from public.work_orders o
           join public.work_receptions r on r.work_order_id = o.id where o.id = %L$$,
         (select id from ids where label = 'onsite')),
  $$values ('accepted', 'onsite', 'Ana Rojas')$$,
  'la orden queda accepted con una recepción channel = onsite'
);

-- 14–16 · lectura de recepciones: líder A y cliente dueño sí; otro cliente no
select tests.authenticate_as(:leader_a);
select isnt_empty(
  format($$select 1 from public.work_receptions where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'el líder A (orders.view_all) ve la recepción'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  format($$select 1 from public.work_receptions where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'cliente.jefe ve la recepción de la orden de su cliente'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  format($$select 1 from public.work_receptions where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'cliente2.jefe no ve la recepción'
);
select tests.clear_auth();

-- 17–20 · work_order_reports: inmutable, legible por el técnico asignado y el cliente dueño, no por otro cliente
insert into public.work_order_reports (organization_id, work_order_id, version, kind, locale, storage_path)
values (:org_a, (select id from ids where label = 'remote'), 1, 'final', 'es',
        :org_a || '/' || :client_1 || '/' || (select id from ids where label = 'remote') || '/v1-es.pdf');
select throws_ok(
  format($$update public.work_order_reports set kind = 'draft' where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'MM010', null,
  'update de work_order_reports → MM010'
);
select tests.authenticate_as(:tech1);
select isnt_empty(
  format($$select 1 from public.work_order_reports where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'el técnico 1 (asignado) ve el informe'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_resp);
select isnt_empty(
  format($$select 1 from public.work_order_reports where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'cliente.resp ve el informe de su orden'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  format($$select 1 from public.work_order_reports where work_order_id = %L$$, (select id from ids where label = 'remote')),
  'cliente2.jefe no ve el informe'
);
select tests.clear_auth();

-- 21–24 · Storage 'signatures': nadie autenticado escribe; lee el cliente dueño y el asignado, no otro cliente
insert into storage.objects (bucket_id, name)
values ('signatures', :org_a || '/' || (select id from ids where label = 'onsite') || '/firma.png');
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name) values ('signatures', %L)$$,
         :org_a || '/' || (select id from ids where label = 'onsite') || '/otra.png'),
  '42501', null,
  'el técnico 1 no sube firmas directamente (solo con URL firmada del servidor)'
);
select isnt_empty(
  $$select 1 from storage.objects where bucket_id = 'signatures'
    and name like '%' || (select id from ids where label = 'onsite')::text || '/firma.png'$$,
  'el técnico 1 (asignado) lee la firma de su orden'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  $$select 1 from storage.objects where bucket_id = 'signatures'
    and name like '%' || (select id from ids where label = 'onsite')::text || '/firma.png'$$,
  'cliente.jefe lee la firma de la orden de su cliente'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select 1 from storage.objects where bucket_id = 'signatures'
    and name like '%' || (select id from ids where label = 'onsite')::text || '/firma.png'$$,
  'cliente2.jefe no lee la firma'
);
select tests.clear_auth();

select * from finish();
rollback;
