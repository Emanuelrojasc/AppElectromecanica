-- §4.13 · paso 58 · migración "expenses" (viáticos vinculados a la orden, comprobantes y revisión por el líder de la
-- orden o el admin; nadie revisa lo propio; un gasto rechazado que su autor edita pasa a 'corrected') ------------------
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  unique (organization_id, name),
  unique (organization_id, id)
);
select private.apply_standard('public.expense_categories');

-- 7 categorías sembradas por organización (trigger + relleno para organizaciones existentes)
create or replace function private.seed_expense_categories() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.expense_categories (organization_id, name)
  select new.id, x.name
  from unnest(array['Combustible', 'Alimentación', 'Hospedaje', 'Peajes', 'Parqueo', 'Materiales/insumos', 'Otros'])
    as x (name)
  on conflict (organization_id, name) do nothing;
  return new;
end $$;
revoke execute on function private.seed_expense_categories() from public, anon, authenticated;
create trigger seed_expense_categories after insert on public.organizations
  for each row execute function private.seed_expense_categories();
insert into public.expense_categories (organization_id, name)
select o.id, x.name from public.organizations o
cross join unnest(array['Combustible', 'Alimentación', 'Hospedaje', 'Peajes', 'Parqueo', 'Materiales/insumos', 'Otros'])
  as x (name)
on conflict (organization_id, name) do nothing;

create type public.expense_status as enum ('draft', 'submitted', 'approved', 'rejected', 'corrected');
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  category_id uuid not null,
  spent_on date not null,
  vendor text,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null check (currency in ('CRC', 'USD')),
  notes text,
  reimbursable boolean not null default true,
  billable boolean not null default false,
  status public.expense_status not null default 'draft',
  submitted_by uuid not null default auth.uid() references public.profiles (id),
  client_request_id uuid not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, category_id) references public.expense_categories (organization_id, id),
  unique (submitted_by, client_request_id),
  unique (organization_id, id)
);
select private.apply_standard('public.expenses');
create index expenses_order_idx on public.expenses (work_order_id);
create index expenses_submitted_by_idx on public.expenses (submitted_by);
create index expenses_category_idx on public.expenses (category_id);

create table public.expense_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  expense_id uuid not null,
  storage_path text not null unique,
  foreign key (organization_id, expense_id) references public.expenses (organization_id, id)
);
select private.apply_standard('public.expense_receipts');
create index expense_receipts_expense_idx on public.expense_receipts (expense_id);

create table public.expense_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  expense_id uuid not null,
  reviewer_id uuid not null default auth.uid() references public.profiles (id),
  decision text not null check (decision in ('approved', 'rejected')),
  reason text,
  reviewed_at timestamptz not null default now(),
  foreign key (organization_id, expense_id) references public.expenses (organization_id, id),
  check (decision = 'approved' or length(trim(coalesce(reason, ''))) > 0)
);
select private.apply_standard('public.expense_reviews');
create index expense_reviews_expense_idx on public.expense_reviews (expense_id);

-- ¿Quien llama puede revisar los gastos de esta orden? Exige expenses.approve en la organización y ser el líder
-- (is_lead) asignado a la orden o tener el rol 'admin' de la organización. No mira al autor (eso lo hace el trigger).
create or replace function public.auth_can_review_expenses(p_org uuid, p_order uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_permission(p_org, 'expenses.approve')
    and (
      exists (
        select 1 from public.work_order_assignments a
        where a.work_order_id = p_order and a.organization_id = p_org
          and a.user_id = auth.uid() and a.is_lead and a.is_active)
      or exists (
        select 1 from public.user_roles ur
        join public.roles r on r.id = ur.role_id and r.is_active and r.system_key = 'admin'
        where ur.user_id = auth.uid() and ur.organization_id = p_org and ur.is_active))
$$;
revoke execute on function public.auth_can_review_expenses(uuid, uuid) from public, anon;
grant execute on function public.auth_can_review_expenses(uuid, uuid) to authenticated;

-- Al actualizar un gasto: el autor, el pedido de cliente y la orden no cambian; approved/rejected solo llegan desde
-- la revisión; si el autor edita un gasto rechazado, pasa a 'corrected' y queda listo para una nueva revisión.
create or replace function private.guard_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_system boolean := current_setting('mmi.system_transition', true) = 'on';
begin
  if new.submitted_by <> old.submitted_by or new.client_request_id <> old.client_request_id
     or new.work_order_id <> old.work_order_id or new.organization_id <> old.organization_id then
    raise exception 'immutable_expense' using errcode = 'MM010';
  end if;
  if v_system then return new; end if;
  if old.status = 'rejected' then
    new.status := 'corrected';
    return new;
  end if;
  if new.status in ('approved', 'rejected', 'corrected') and new.status <> old.status then
    raise exception 'invalid_expense_transition % -> %', old.status, new.status using errcode = 'MM010';
  end if;
  return new;
end $$;
revoke execute on function private.guard_expense() from public, anon, authenticated;
create trigger guard_expense before update on public.expenses
  for each row execute function private.guard_expense();

-- Al registrar una revisión: el revisor es quien llama; sin expenses.approve → 42501; nadie revisa lo propio (MM003); exige ser
-- líder de la orden o admin (MM012); el gasto debe estar 'submitted' o 'corrected' (MM009). Aplica la decisión.
create or replace function private.guard_expense_review() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_expense public.expenses%rowtype;
begin
  if auth.uid() is not null then new.reviewer_id := auth.uid(); end if;
  select * into v_expense from public.expenses e
  where e.id = new.expense_id and e.organization_id = new.organization_id for update;
  if not found then
    raise exception 'expense_not_found' using errcode = 'P0002';
  end if;
  -- Los triggers BEFORE corren antes del WITH CHECK de RLS: sin expenses.approve responde lo mismo que RLS (42501).
  if auth.uid() is not null and not public.has_permission(v_expense.organization_id, 'expenses.approve') then
    raise exception 'permission denied for table expense_reviews' using errcode = '42501';
  end if;
  if new.reviewer_id = v_expense.submitted_by then
    raise exception 'own_expense' using errcode = 'MM003';
  end if;
  if auth.uid() is not null and not public.auth_can_review_expenses(v_expense.organization_id, v_expense.work_order_id) then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if v_expense.status not in ('submitted', 'corrected') then
    raise exception 'precondition_failed: expense not under review' using errcode = 'MM009';
  end if;
  new.reason := nullif(trim(new.reason), '');
  new.reviewed_at := now();

  perform set_config('mmi.system_transition', 'on', true);
  update public.expenses e set status = new.decision::public.expense_status where e.id = v_expense.id;
  perform set_config('mmi.system_transition', 'off', true);
  return new;
end $$;
revoke execute on function private.guard_expense_review() from public, anon, authenticated;
create trigger guard_expense_review before insert on public.expense_reviews
  for each row execute function private.guard_expense_review();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- expense_categories: SELECT P2 interno; INSERT/UPDATE P1 expenses.approve.
create policy expense_categories_select on public.expense_categories for select to authenticated
  using (organization_id in (select public.auth_org_ids()) and (select public.auth_client_id()) is null);
create policy expense_categories_insert on public.expense_categories for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('expenses.approve')));
create policy expense_categories_update on public.expense_categories for update to authenticated
  using (organization_id in (select public.auth_orgs_with('expenses.approve')))
  with check (organization_id in (select public.auth_orgs_with('expenses.approve')));

-- expenses: SELECT propio · líder de la orden o admin con expenses.approve. INSERT propio con expenses.create en
-- una orden asignada (P4), como borrador o enviado. UPDATE propio en draft/rejected.
create policy expenses_select on public.expenses for select to authenticated
  using (submitted_by = (select auth.uid())
         or public.auth_can_review_expenses(organization_id, work_order_id));
create policy expenses_insert on public.expenses for insert to authenticated
  with check (submitted_by = (select auth.uid())
              and organization_id in (select public.auth_orgs_with('expenses.create'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and status in ('draft', 'submitted'));
create policy expenses_update on public.expenses for update to authenticated
  using (submitted_by = (select auth.uid()) and status in ('draft', 'rejected'))
  with check (submitted_by = (select auth.uid()) and status in ('draft', 'submitted', 'corrected'));

-- expense_receipts: SELECT igual que su gasto. INSERT/UPDATE del autor del gasto en draft/submitted/rejected/corrected
-- para el alta (el comprobante se adjunta tras enviar) y en draft/rejected para el cambio.
create policy expense_receipts_select on public.expense_receipts for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and (e.submitted_by = (select auth.uid())
           or public.auth_can_review_expenses(e.organization_id, e.work_order_id))));
create policy expense_receipts_insert on public.expense_receipts for insert to authenticated
  with check (exists (
    select 1 from public.expenses e
    where e.id = expense_id and e.organization_id = expense_receipts.organization_id
      and e.submitted_by = (select auth.uid()) and e.status in ('draft', 'submitted', 'rejected', 'corrected')));
create policy expense_receipts_update on public.expense_receipts for update to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_id and e.submitted_by = (select auth.uid()) and e.status in ('draft', 'rejected')))
  with check (exists (
    select 1 from public.expenses e
    where e.id = expense_id and e.organization_id = expense_receipts.organization_id
      and e.submitted_by = (select auth.uid()) and e.status in ('draft', 'rejected')));

-- expense_reviews: SELECT igual que su gasto. INSERT con expenses.approve (el trigger impide revisar lo propio).
create policy expense_reviews_select on public.expense_reviews for select to authenticated
  using (exists (
    select 1 from public.expenses e
    where e.id = expense_id
      and (e.submitted_by = (select auth.uid())
           or public.auth_can_review_expenses(e.organization_id, e.work_order_id))));
create policy expense_reviews_insert on public.expense_reviews for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('expenses.approve')));

-- Storage · bucket expense-receipts ({org}/{order}/{id}.{ext}) ----------------------------------------------------
-- Escritura: técnico con expenses.create asignado a la orden. Lectura: quien subió el archivo, el autor del gasto
-- y el líder de la orden o el admin con expenses.approve. Sin update/delete para authenticated.
create policy storage_expense_receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'expense-receipts'
              and (storage.foldername(name))[1] in (select o::text from public.auth_orgs_with('expenses.create') o)
              and (storage.foldername(name))[2] in (select a::text from public.auth_assigned_order_ids() a));
create policy storage_expense_receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'expense-receipts' and (
    owner_id = (select auth.uid())::text
    or exists (
      select 1 from public.expense_receipts er
      join public.expenses e on e.id = er.expense_id
      where er.storage_path = name
        and (e.submitted_by = (select auth.uid())
             or public.auth_can_review_expenses(e.organization_id, e.work_order_id)))));
