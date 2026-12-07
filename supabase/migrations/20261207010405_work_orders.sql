-- §4.8 · paso 33 · migración "work_orders" (desde order_kind hasta auth_assigned_order_ids) ---------------
create type public.order_kind as enum ('preventive', 'corrective');
create type public.order_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.order_status as enum ('diagnosis', 'awaiting_approval', 'approved', 'scheduled', 'in_progress',
  'stopped', 'completed', 'pending_acceptance', 'accepted', 'rejected', 'cancelled');
create type public.woe_status as enum ('pending', 'in_progress', 'done', 'not_done');

create table public.org_counters (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('work_order', 'quote', 'complaint')),
  year int not null,
  last_value int not null default 0,
  primary key (organization_id, kind, year)
);
alter table public.org_counters enable row level security;  -- sin políticas: solo next_number() (security definer) la toca
revoke all on public.org_counters from anon, authenticated;

create or replace function private.next_number(p_org uuid, p_kind text, p_prefix text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from (now() at time zone 'America/Costa_Rica'))::int;
  v_value int;
begin
  insert into public.org_counters (organization_id, kind, year, last_value) values (p_org, p_kind, v_year, 1)
  on conflict (organization_id, kind, year) do update set last_value = public.org_counters.last_value + 1
  returning last_value into v_value;
  return p_prefix || '-' || v_year || '-' || lpad(v_value::text, 6, '0');   -- p. ej. OT-2026-000123
end $$;
revoke execute on function private.next_number(uuid, text, text) from public, anon, authenticated;

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  number text not null,
  kind public.order_kind not null,
  client_id uuid not null,
  site_id uuid not null,
  priority public.order_priority not null default 'medium',
  reason text,
  fault_report_id uuid,                -- FK en §4.10
  quote_id uuid,                       -- FK en §4.12
  authorization_id uuid,               -- FK en §4.12
  safety_version_id uuid,
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  status public.order_status not null,
  general_notes text,
  cancel_reason text,
  report_pdf_path text,
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, safety_version_id) references public.safety_procedure_versions (organization_id, id),
  unique (organization_id, number),
  unique (organization_id, id),
  check (kind = 'preventive' or length(trim(coalesce(reason, ''))) > 0),
  check (status <> 'cancelled' or length(trim(coalesce(cancel_reason, ''))) > 0)
);
select private.apply_standard('public.work_orders');
create index work_orders_client_idx on public.work_orders (client_id);
create index work_orders_status_idx on public.work_orders (organization_id, status, scheduled_at);

create table public.work_order_equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  equipment_id uuid not null,
  maintenance_template_version_id uuid,
  status public.woe_status not null default 'pending',
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, maintenance_template_version_id) references public.maintenance_templates (organization_id, id),
  unique (work_order_id, equipment_id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_equipment');
create index work_order_equipment_equipment_idx on public.work_order_equipment (equipment_id);

-- El equipo debe pertenecer al client_id y site_id de la orden → MM006. security definer: quien inserta
-- (create_work_order, security invoker) puede no ver el equipo por RLS en el momento del INSERT.
create or replace function private.check_same_site() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.work_orders o
    join public.equipment e on e.organization_id = o.organization_id
      and e.client_id = o.client_id and e.site_id = o.site_id
    where o.id = new.work_order_id and e.id = new.equipment_id
  ) then
    raise exception 'equipment_not_in_order_site' using errcode = 'MM006';
  end if;
  return new;
end $$;
revoke execute on function private.check_same_site() from public, anon;
create trigger check_same_site before insert or update of work_order_id, equipment_id on public.work_order_equipment
  for each row execute function private.check_same_site();

create table public.work_order_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  user_id uuid not null,
  is_lead boolean not null default false,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id),
  unique (work_order_id, user_id)
);
select private.apply_standard('public.work_order_assignments');
create index work_order_assignments_user_idx on public.work_order_assignments (user_id, work_order_id);
create unique index work_order_assignments_one_lead on public.work_order_assignments (work_order_id) where is_lead and is_active;

create or replace function public.auth_assigned_order_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.work_order_id from public.work_order_assignments a where a.user_id = auth.uid() and a.is_active
$$;
revoke execute on function public.auth_assigned_order_ids() from anon, public;
grant execute on function public.auth_assigned_order_ids() to authenticated;

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- work_orders: SELECT P1 orders.view_all · P4 · P3. INSERT solo vía create_work_order (paso 34): sin política
-- de INSERT. UPDATE P1 orders.assign o P4 (el trigger validate_transition del paso 35 valida la transición).
create policy work_orders_select on public.work_orders for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_orders_select_assigned on public.work_orders for select to authenticated
  using (id in (select public.auth_assigned_order_ids()));
create policy work_orders_select_portal on public.work_orders for select to authenticated
  using (client_id = (select public.auth_client_id())
         and organization_id in (select public.auth_orgs_with('portal.view')));
create policy work_orders_update on public.work_orders for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.assign')))
  with check (organization_id in (select public.auth_orgs_with('orders.assign')));
create policy work_orders_update_assigned on public.work_orders for update to authenticated
  using (id in (select public.auth_assigned_order_ids()))
  with check (id in (select public.auth_assigned_order_ids()));

-- work_order_equipment: SELECT P1 orders.view_all · P4 · P3; escritura solo desde funciones.
create policy work_order_equipment_select on public.work_order_equipment for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_equipment_select_assigned on public.work_order_equipment for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_equipment_select_portal on public.work_order_equipment for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o
                               where o.client_id = (select public.auth_client_id())));

-- work_order_assignments: SELECT P1 orders.view_all · las propias; INSERT / UPDATE P1 orders.assign.
create policy work_order_assignments_select on public.work_order_assignments for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_assignments_select_own on public.work_order_assignments for select to authenticated
  using (user_id = (select auth.uid()));
create policy work_order_assignments_insert on public.work_order_assignments for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.assign')));
create policy work_order_assignments_update on public.work_order_assignments for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.assign')))
  with check (organization_id in (select public.auth_orgs_with('orders.assign')));

-- Política pendiente desde el paso 23: el técnico ve los equipos de sus órdenes asignadas.
create policy equipment_select_assigned on public.equipment for select to authenticated
  using (id in (select woe.equipment_id from public.work_order_equipment woe
                where woe.work_order_id in (select public.auth_assigned_order_ids())));
