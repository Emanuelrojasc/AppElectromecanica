-- §4.10 · paso 40 · migración "fault_reports" (fault_reports, notify_fault_report y convert_fault_report) ------
create type public.urgency as enum ('low', 'medium', 'high', 'urgent');
create table public.fault_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid not null,
  equipment_id uuid,
  description text not null check (length(trim(description)) >= 10),
  urgency public.urgency not null default 'medium',
  photo_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'converted', 'dismissed')),
  converted_work_order_id uuid,
  reported_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, converted_work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.fault_reports');
create index fault_reports_client_idx on public.fault_reports (client_id);
alter table public.work_orders add constraint work_orders_fault_fk foreign key (organization_id, fault_report_id)
  references public.fault_reports (organization_id, id);

-- Aviso por correo (delivery_status 'pending') a cada líder activo de la organización, y a cada admin solo si
-- organizations.notify_management_on_fault_report. security definer: el usuario del cliente no inserta avisos.
create or replace function private.notify_fault_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications
    (organization_id, user_id, type, reference_table, reference_id, payload, channel, delivery_status)
  select distinct on (ur.user_id)
         new.organization_id, ur.user_id, 'fault_report', 'fault_reports', new.id,
         jsonb_build_object('client_id', new.client_id, 'site_id', new.site_id,
                            'equipment_id', new.equipment_id, 'urgency', new.urgency),
         'email', 'pending'
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id and r.is_active
  join public.organizations o on o.id = new.organization_id
  join public.organization_memberships m
    on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
  where ur.organization_id = new.organization_id
    and ur.is_active
    and (r.system_key = 'leader' or (r.system_key = 'admin' and o.notify_management_on_fault_report));
  return null;
end $$;
revoke execute on function private.notify_fault_report() from public, anon, authenticated;
create trigger notify_fault_report after insert on public.fault_reports
  for each row execute function private.notify_fault_report();

-- Una orden creada desde un reporte lo marca como convertido. security definer: quien crea la orden puede no
-- tener UPDATE sobre fault_reports.
create or replace function private.convert_fault_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.fault_report_id is not null then
    update public.fault_reports
    set status = 'converted', converted_work_order_id = new.id
    where id = new.fault_report_id and organization_id = new.organization_id;
  end if;
  return null;
end $$;
revoke execute on function private.convert_fault_report() from public, anon, authenticated;
create trigger convert_fault_report after insert on public.work_orders
  for each row execute function private.convert_fault_report();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- fault_reports: SELECT P1 fault_reports.manage · P3. INSERT P3 con fault_reports.create. UPDATE P1
-- fault_reports.manage.
create policy fault_reports_select on public.fault_reports for select to authenticated
  using (organization_id in (select public.auth_orgs_with('fault_reports.manage')));
create policy fault_reports_select_portal on public.fault_reports for select to authenticated
  using (client_id = (select public.auth_client_id())
         and organization_id in (select public.auth_orgs_with('portal.view')));
create policy fault_reports_insert_portal on public.fault_reports for insert to authenticated
  with check (client_id = (select public.auth_client_id())
              and reported_by = (select auth.uid())
              and organization_id in (select public.auth_orgs_with('fault_reports.create')));
create policy fault_reports_update on public.fault_reports for update to authenticated
  using (organization_id in (select public.auth_orgs_with('fault_reports.manage')))
  with check (organization_id in (select public.auth_orgs_with('fault_reports.manage')));
