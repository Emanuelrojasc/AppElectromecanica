-- §4.11 · paso 45 · migración "photos" (work_order_photos, enforce_gps_policy, Storage 'order-photos' y
-- validate_transition con la verificación de requires_photo) -------------------------------------------------
create type public.photo_moment as enum ('before', 'during', 'after');
create type public.gps_status as enum ('ok', 'denied', 'unavailable', 'inaccurate');
create table public.work_order_photos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  work_order_equipment_id uuid,
  step_id uuid,
  storage_path text not null unique,
  moment public.photo_moment not null,
  description text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  accuracy_m numeric(8, 2),
  gps_status public.gps_status not null,
  taken_by uuid not null default auth.uid() references public.profiles (id),
  taken_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id),
  foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id),
  check ((gps_status = 'ok') = (latitude is not null and longitude is not null and accuracy_m is not null and accuracy_m <= 100)
         or gps_status = 'inaccurate'),
  check (storage_path like organization_id::text || '/' || work_order_id::text || '/%')
);
select private.apply_standard('public.work_order_photos');
create index work_order_photos_order_idx on public.work_order_photos (work_order_id);
create index work_order_photos_step_idx on public.work_order_photos (step_id);

-- Con organizations.gps_policy = 'required' solo se aceptan fotos con gps_status = 'ok' → MM005. Se evalúa solo en
-- INSERT: el cambio de política (auditado en organizations) aplica a fotos nuevas.
create or replace function private.enforce_gps_policy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.gps_status <> 'ok' and exists (
       select 1 from public.organizations o where o.id = new.organization_id and o.gps_policy = 'required') then
    raise exception 'gps_required' using errcode = 'MM005';
  end if;
  return new;
end $$;
revoke execute on function private.enforce_gps_policy() from public, anon, authenticated;
create trigger enforce_gps_policy before insert on public.work_order_photos
  for each row execute function private.enforce_gps_policy();

-- Reemplazo de validate_transition (§4.8) con la verificación de fotos requeridas: no se pasa a 'completed' si un
-- paso requires_photo no tiene ninguna foto con ese step_id → MM002.
create or replace function private.validate_transition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_perm text;
begin
  if new.status = old.status then return new; end if;
  select t.permission into v_perm from private.order_transitions t
  where t.from_status = old.status and t.to_status = new.status;
  if v_perm is null then
    raise exception 'invalid_transition % -> %', old.status, new.status using errcode = 'MM001';
  end if;
  if current_setting('mmi.system_transition', true) is distinct from 'on' then
    if not public.has_permission(new.organization_id, v_perm) then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
    if v_perm = 'orders.execute' and new.id not in (select public.auth_assigned_order_ids())
       and not public.has_permission(new.organization_id, 'orders.view_all') then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
  end if;
  if old.status = 'awaiting_approval' and new.status = 'approved'
     and new.quote_id is null and new.authorization_id is null then
    raise exception 'precondition_failed: approval required' using errcode = 'MM002';
  end if;
  if new.status = 'in_progress' and old.status = 'scheduled' and exists (
       select 1 from public.work_order_safety_steps s
       where s.work_order_id = new.id and s.is_critical
         and not exists (select 1 from public.work_order_safety_results r where r.safety_step_id = s.id)) then
    raise exception 'precondition_failed: critical safety steps pending' using errcode = 'MM002';
  end if;
  if new.status = 'completed' and exists (
       select 1 from public.work_order_checklist_steps s
       where s.work_order_id = new.id and s.is_required
         and not exists (select 1 from public.work_order_results r where r.step_id = s.id)) then
    raise exception 'precondition_failed: required checklist steps pending' using errcode = 'MM002';
  end if;
  if new.status = 'completed' and exists (
       select 1 from public.work_order_checklist_steps s
       where s.work_order_id = new.id and s.requires_photo
         and not exists (select 1 from public.work_order_photos p where p.step_id = s.id and p.is_active)) then
    raise exception 'precondition_failed: required checklist photos pending' using errcode = 'MM002';
  end if;
  if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
  if new.status = 'completed' then new.finished_at := now(); end if;
  insert into public.work_order_status_history (organization_id, work_order_id, from_status, to_status, note)
  values (new.organization_id, new.id, old.status, new.status, new.cancel_reason);
  return new;
end $$;
revoke execute on function private.validate_transition() from public, anon;

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- work_order_photos: SELECT P1 orders.view_all · P4 · P3. INSERT P4 con orders.execute, a nombre propio.
create policy work_order_photos_select on public.work_order_photos for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_photos_select_assigned on public.work_order_photos for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_photos_select_portal on public.work_order_photos for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));
create policy work_order_photos_insert on public.work_order_photos for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and taken_by = (select auth.uid()));

-- Storage 'order-photos' ({org}/{work_order_id}/…): INSERT del técnico asignado con orders.execute; SELECT con
-- orders.view_all, asignación o P3 sobre la orden. Se compara como texto para no fallar con segmentos no-uuid.
create policy storage_order_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'order-photos'
              and (storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('orders.execute') o)
              and (storage.foldername(name))[2] in (select a::text from public.auth_assigned_order_ids() a));
create policy storage_order_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'order-photos' and (
    (storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('orders.view_all') o)
    or (storage.foldername(name))[2] in (select a::text from public.auth_assigned_order_ids() a)
    or ((storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('portal.view') o)
        and (storage.foldername(name))[2] in (
          select w.id::text from public.work_orders w where w.client_id = (select public.auth_client_id())))));
