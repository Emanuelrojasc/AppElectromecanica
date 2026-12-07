-- §4.12 · paso 51 · migración "parts" (catálogo de repuestos sin existencias, costo separado del precio y
-- repuestos usados en las órdenes con snapshot de precio y costo) --------------------------------------------
create table public.parts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  name text not null,
  unit text not null default 'unidad',
  sale_price numeric(14, 2) not null check (sale_price >= 0),
  currency char(3) not null default 'CRC' check (currency in ('CRC', 'USD')),
  unique (organization_id, code),
  unique (organization_id, id)
);
select private.apply_standard('public.parts');

create table public.part_costs (                       -- costo separado: RLS con costs.view o parts.view_cost
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  part_id uuid not null unique,
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  foreign key (organization_id, part_id) references public.parts (organization_id, id)
);
select private.apply_standard('public.part_costs');

create table public.work_order_parts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  part_id uuid not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price_at_time numeric(14, 2) not null,
  currency char(3) not null check (currency in ('CRC', 'USD')),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_parts');
create index work_order_parts_order_idx on public.work_order_parts (work_order_id);

create table public.work_order_part_costs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_part_id uuid not null unique,
  unit_cost_at_time numeric(14, 2) not null,
  foreign key (organization_id, work_order_part_id) references public.work_order_parts (organization_id, id)
);
select private.apply_standard('public.work_order_part_costs');

-- Snapshot al registrar un repuesto en una orden. BEFORE: precio y moneda vigentes del catálogo (lo que mande el
-- cliente se ignora). AFTER: costo vigente a work_order_part_costs, que authenticated no puede escribir. Un repuesto
-- sin costo registrado no deja fila de costo.
create or replace function private.snapshot_part_cost() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_when = 'BEFORE' then
    select p.sale_price, p.currency into new.unit_price_at_time, new.currency
    from public.parts p where p.id = new.part_id and p.organization_id = new.organization_id;
    return new;
  end if;
  insert into public.work_order_part_costs (organization_id, work_order_part_id, unit_cost_at_time)
  select new.organization_id, new.id, c.unit_cost
  from public.part_costs c where c.part_id = new.part_id and c.organization_id = new.organization_id;
  return new;
end $$;
revoke execute on function private.snapshot_part_cost() from public, anon, authenticated;
create trigger snapshot_part_price before insert on public.work_order_parts
  for each row execute function private.snapshot_part_cost();
create trigger snapshot_part_cost after insert on public.work_order_parts
  for each row execute function private.snapshot_part_cost();

-- Los valores copiados son inmutables: cambiar repuesto, precio o moneda de una fila ya registrada → MM010.
-- Quitar un repuesto de la orden es desactivarlo (is_active = false).
create or replace function private.guard_part_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.part_id <> old.part_id or new.unit_price_at_time <> old.unit_price_at_time
     or new.currency <> old.currency or new.work_order_id <> old.work_order_id then
    raise exception 'immutable_snapshot' using errcode = 'MM010';
  end if;
  return new;
end $$;
revoke execute on function private.guard_part_snapshot() from public, anon, authenticated;
create trigger guard_part_snapshot before update on public.work_order_parts
  for each row execute function private.guard_part_snapshot();
create trigger guard_snapshot before update or delete on public.work_order_part_costs
  for each row execute function private.guard_snapshot();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- parts: SELECT P2 interno (miembros que no son usuarios de cliente). INSERT / UPDATE P1 templates.edit.
create policy parts_select on public.parts for select to authenticated
  using (organization_id in (select public.auth_org_ids()) and (select public.auth_client_id()) is null);
create policy parts_insert on public.parts for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy parts_update on public.parts for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

-- part_costs: SELECT P1 costs.view o parts.view_cost. INSERT / UPDATE P1 costs.view.
create policy part_costs_select on public.part_costs for select to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view'))
         or organization_id in (select public.auth_orgs_with('parts.view_cost')));
create policy part_costs_insert on public.part_costs for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('costs.view')));
create policy part_costs_update on public.part_costs for update to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view')))
  with check (organization_id in (select public.auth_orgs_with('costs.view')));

-- work_order_parts: SELECT P1 orders.view_all · P4. INSERT P4 con orders.execute; UPDATE (desactivar) igual. Solo
-- mientras la orden está en progreso, como los resultados del checklist.
create policy work_order_parts_select on public.work_order_parts for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_parts_select_assigned on public.work_order_parts for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_parts_insert on public.work_order_parts for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and work_order_id in (select o.id from public.work_orders o where o.status = 'in_progress'));
create policy work_order_parts_update on public.work_order_parts for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.execute'))
         and work_order_id in (select public.auth_assigned_order_ids())
         and work_order_id in (select o.id from public.work_orders o where o.status = 'in_progress'))
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids()));

-- work_order_part_costs: SELECT P1 costs.view o parts.view_cost. Escritura solo desde el trigger.
create policy work_order_part_costs_select on public.work_order_part_costs for select to authenticated
  using (organization_id in (select public.auth_orgs_with('costs.view'))
         or organization_id in (select public.auth_orgs_with('parts.view_cost')));
