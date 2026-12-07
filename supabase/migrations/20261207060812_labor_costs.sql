-- §4.12 · paso 56 · migración "labor_costs" (tarifas por hora, horas por orden con snapshot de la tarifa, vista de
-- costos por orden y registro de facturación no fiscal; todo lo de costos solo con costs.view) ---------------------
create table public.user_cost_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  hourly_cost numeric(14, 2) not null check (hourly_cost >= 0),
  currency char(3) not null default 'CRC' check (currency in ('CRC', 'USD')),
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id),
  unique (organization_id, user_id)
);
select private.apply_standard('public.user_cost_rates');

create table public.work_order_labor (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  user_id uuid not null references public.profiles (id),
  hours numeric(6, 2) not null check (hours > 0),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_labor');
create index work_order_labor_order_idx on public.work_order_labor (work_order_id);

create table public.work_order_labor_costs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_labor_id uuid not null unique,
  hourly_cost_at_time numeric(14, 2) not null,
  foreign key (organization_id, work_order_labor_id) references public.work_order_labor (organization_id, id)
);
select private.apply_standard('public.work_order_labor_costs');

-- Snapshot de la tarifa vigente al registrar horas (0 si el técnico no tiene tarifa). Lo escribe solo este trigger:
-- authenticated no tiene política de escritura en work_order_labor_costs. Cambiar la tarifa después no lo altera.
create or replace function private.snapshot_labor_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.work_order_labor_costs (organization_id, work_order_labor_id, hourly_cost_at_time)
  values (new.organization_id, new.id, coalesce(
    (select r.hourly_cost from public.user_cost_rates r
     where r.organization_id = new.organization_id and r.user_id = new.user_id and r.is_active), 0));
  return null;
end $$;
revoke execute on function private.snapshot_labor_cost() from public, anon, authenticated;
create trigger snapshot_labor_cost after insert on public.work_order_labor
  for each row execute function private.snapshot_labor_cost();
create trigger guard_snapshot before update or delete on public.work_order_labor_costs
  for each row execute function private.guard_snapshot();

-- Las horas registradas no cambian de técnico ni de orden (el snapshot es de ese técnico); quitar = is_active false.
create or replace function private.guard_labor() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id <> old.user_id or new.work_order_id <> old.work_order_id then
    raise exception 'immutable_labor' using errcode = 'MM010';
  end if;
  return new;
end $$;
revoke execute on function private.guard_labor() from public, anon, authenticated;
create trigger guard_labor before update on public.work_order_labor
  for each row execute function private.guard_labor();

-- Costos por orden. security_invoker: cada subconsulta pasa por la RLS de quien lee, y el where exige costs.view.
create view public.order_cost_summary with (security_invoker = on) as
select wo.organization_id, wo.id as work_order_id, wo.number,
       coalesce((select sum(p.quantity * p.unit_price_at_time) from public.work_order_parts p
                 where p.work_order_id = wo.id and p.is_active), 0) as parts_price,
       coalesce((select sum(p.quantity * c.unit_cost_at_time) from public.work_order_parts p
                 join public.work_order_part_costs c on c.work_order_part_id = p.id
                 where p.work_order_id = wo.id and p.is_active), 0) as parts_cost,
       coalesce((select sum(l.hours * c.hourly_cost_at_time) from public.work_order_labor l
                 join public.work_order_labor_costs c on c.work_order_labor_id = l.id
                 where l.work_order_id = wo.id and l.is_active), 0) as labor_cost
from public.work_orders wo
where wo.organization_id in (select public.auth_orgs_with('costs.view'));
revoke all on public.order_cost_summary from anon;

create table public.billing_records (                 -- registro NO fiscal
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null check (currency in ('CRC', 'USD')),
  external_invoice_ref text not null check (length(trim(external_invoice_ref)) > 0),
  billed_on date not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.billing_records');
create index billing_records_order_idx on public.billing_records (work_order_id);

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- user_cost_rates: todo P1 costs.view.
create policy user_cost_rates_select on public.user_cost_rates for select to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')));
create policy user_cost_rates_insert on public.user_cost_rates for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('costs.view')));
create policy user_cost_rates_update on public.user_cost_rates for update to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')))
  with check (organization_id in (select public.auth_orgs_with('costs.view')));

-- work_order_labor: SELECT P1 orders.view_all · P4. INSERT / UPDATE P1 orders.assign.
create policy work_order_labor_select on public.work_order_labor for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_labor_select_assigned on public.work_order_labor for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_labor_insert on public.work_order_labor for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.assign')));
create policy work_order_labor_update on public.work_order_labor for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.assign')))
  with check (organization_id in (select public.auth_orgs_with('orders.assign')));

-- work_order_labor_costs: SELECT P1 costs.view. Escritura solo desde el trigger.
create policy work_order_labor_costs_select on public.work_order_labor_costs for select to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')));

-- billing_records: todo P1 costs.view.
create policy billing_records_select on public.billing_records for select to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')));
create policy billing_records_insert on public.billing_records for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('costs.view')));
create policy billing_records_update on public.billing_records for update to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')))
  with check (organization_id in (select public.auth_orgs_with('costs.view')));
