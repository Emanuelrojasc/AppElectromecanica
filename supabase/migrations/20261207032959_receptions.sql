-- §4.11 · paso 48 · migración "receptions" (work_receptions, record_reception, record_onsite_reception,
-- work_order_reports con guard_snapshot y las políticas de Storage del bucket 'signatures') -----------------------
create type public.reception_decision as enum ('accepted', 'accepted_with_notes', 'rejected');
create table public.work_receptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  channel text not null check (channel in ('onsite', 'remote')),
  client_user_id uuid references public.profiles (id),      -- remota: usuario del cliente autenticado
  signer_name text,                                          -- en sitio: nombre de quien firma en el teléfono del técnico
  decision public.reception_decision not null,
  comment text,
  signature_path text,
  signed_at timestamptz not null default now(),
  report_pdf_path text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  check (decision = 'accepted' or length(trim(coalesce(comment, ''))) > 0),
  check ((channel = 'remote' and client_user_id is not null)
      or (channel = 'onsite' and length(trim(coalesce(signer_name, ''))) > 0 and signature_path is not null)),
  -- La firma vive en signatures/{org}/{order}/…: nunca apunta a la carpeta de otra orden.
  check (signature_path is null or signature_path like organization_id::text || '/' || work_order_id::text || '/%')
);
select private.apply_standard('public.work_receptions');
create index work_receptions_order_idx on public.work_receptions (work_order_id);

-- Sugerencias de la próxima preventiva pedidas por el cliente al aceptar: una por equipo de la orden, con fecha de
-- hoy en Costa Rica. Si ya hay una sugerencia abierta para ese equipo y fecha, el índice único la deja como está.
create or replace function private.request_next_preventive(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.preventive_suggestions (organization_id, equipment_id, due_on, source)
  select e.organization_id, e.equipment_id, (now() at time zone 'America/Costa_Rica')::date, 'client_request'
  from public.work_order_equipment e
  where e.work_order_id = p_order and e.is_active
  on conflict do nothing;
end $$;
revoke execute on function private.request_next_preventive(uuid) from public, anon, authenticated;

-- Recepción REMOTA del usuario del cliente. Orden de las verificaciones: cliente dueño y work.accept (MM012),
-- luego estado (MM002). La transición la valida el trigger con el permiso work.accept del propio usuario.
create or replace function public.record_reception(
  p_order uuid,
  p_decision public.reception_decision,
  p_comment text,
  p_signature_path text,
  p_request_next boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_client uuid;
  v_status public.order_status;
  v_id uuid;
begin
  select o.organization_id, o.client_id, o.status into v_org, v_client, v_status
  from public.work_orders o where o.id = p_order;
  if v_org is null or v_client is distinct from public.auth_client_id()
     or not public.has_permission(v_org, 'work.accept') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if v_status <> 'pending_acceptance' then
    raise exception 'precondition_failed: order is not pending acceptance' using errcode = 'MM002';
  end if;

  insert into public.work_receptions
    (organization_id, work_order_id, channel, client_user_id, decision, comment, signature_path)
  values (v_org, p_order, 'remote', auth.uid(), p_decision, nullif(trim(p_comment), ''), p_signature_path)
  returning id into v_id;

  update public.work_orders
  set status = case when p_decision = 'rejected' then 'rejected' else 'accepted' end::public.order_status
  where id = p_order;

  if p_request_next and p_decision <> 'rejected' then
    perform private.request_next_preventive(p_order);
  end if;
  return v_id;
end $$;
revoke execute on function public.record_reception(uuid, public.reception_decision, text, text, boolean) from public, anon;
grant execute on function public.record_reception(uuid, public.reception_decision, text, text, boolean) to authenticated;

-- Firma EN SITIO en el teléfono del técnico: solo el líder asignado con orders.execute. El técnico no tiene
-- work.accept, así que la transición se hace como transición de sistema.
create or replace function public.record_onsite_reception(
  p_order uuid,
  p_decision public.reception_decision,
  p_comment text,
  p_signer_name text,
  p_signature_path text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_status public.order_status;
  v_id uuid;
begin
  select o.organization_id, o.status into v_org, v_status from public.work_orders o where o.id = p_order;
  if v_org is null
     or not public.has_permission(v_org, 'orders.execute')
     or not exists (
       select 1 from public.work_order_assignments a
       where a.work_order_id = p_order and a.user_id = auth.uid() and a.is_lead and a.is_active) then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if v_status <> 'pending_acceptance' then
    raise exception 'precondition_failed: order is not pending acceptance' using errcode = 'MM002';
  end if;

  insert into public.work_receptions
    (organization_id, work_order_id, channel, signer_name, decision, comment, signature_path)
  values (v_org, p_order, 'onsite', trim(p_signer_name), p_decision, nullif(trim(p_comment), ''), p_signature_path)
  returning id into v_id;

  perform set_config('mmi.system_transition', 'on', true);
  update public.work_orders
  set status = case when p_decision = 'rejected' then 'rejected' else 'accepted' end::public.order_status
  where id = p_order;
  perform set_config('mmi.system_transition', 'off', true);
  return v_id;
end $$;
revoke execute on function public.record_onsite_reception(uuid, public.reception_decision, text, text, text) from public, anon;
grant execute on function public.record_onsite_reception(uuid, public.reception_decision, text, text, text) to authenticated;

create table public.work_order_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  version int not null check (version > 0),
  kind text not null check (kind in ('draft', 'final')),
  locale public.app_locale not null,
  storage_path text not null unique,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, version)
);
select private.apply_standard('public.work_order_reports');
-- Inmutable: sin UPDATE/DELETE para nadie (MM010). Solo el servidor (service role) inserta versiones nuevas.
create trigger guard_snapshot before update or delete on public.work_order_reports
  for each row execute function private.guard_snapshot();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- work_receptions: SELECT P1 orders.view_all · P3. Escritura solo con record_reception / record_onsite_reception.
create policy work_receptions_select on public.work_receptions for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_receptions_select_portal on public.work_receptions for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));

-- work_order_reports: SELECT P1 orders.view_all · P4 · P3. Sin escritura para authenticated.
create policy work_order_reports_select on public.work_order_reports for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_reports_select_assigned on public.work_order_reports for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_reports_select_portal on public.work_order_reports for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));

-- Storage 'signatures' ({org}/{work_order_id}/…): lectura con orders.view_all, asignación o P3 sobre la orden.
-- Sin INSERT para authenticated: la firma se sube solo con una URL firmada que emite el servidor.
create policy storage_signatures_read on storage.objects for select to authenticated
  using (bucket_id = 'signatures' and (
    (storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('orders.view_all') o)
    or (storage.foldername(name))[2] in (select a::text from public.auth_assigned_order_ids() a)
    or ((storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('portal.view') o)
        and (storage.foldername(name))[2] in (
          select w.id::text from public.work_orders w where w.client_id = (select public.auth_client_id())))));
