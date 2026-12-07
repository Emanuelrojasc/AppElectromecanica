-- §4.12 · paso 53 · migración "quotes" (cotizaciones con totales calculados en la base, aprobación del cliente
-- desde el portal, autorización directa sin presupuesto y la verificación de cotización aprobada en la máquina de
-- estados) ------------------------------------------------------------------------------------------------------
create type public.quote_status as enum ('draft', 'sent', 'approved', 'rejected', 'expired');
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  number text not null,
  client_id uuid not null,
  work_order_id uuid,
  equipment_id uuid,
  description text not null,
  subtotal numeric(14, 2) not null default 0,
  tax numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  currency char(3) not null check (currency in ('CRC', 'USD')),
  valid_until date not null,
  status public.quote_status not null default 'draft',
  sent_at timestamptz,
  pdf_path text,
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  unique (organization_id, number),
  unique (organization_id, id)
);
select private.apply_standard('public.quotes');
create index quotes_client_idx on public.quotes (client_id);
create index quotes_order_idx on public.quotes (work_order_id);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  quote_id uuid not null,
  kind text not null check (kind in ('labor', 'part', 'other')),
  part_id uuid,
  description text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  is_tax_exempt boolean not null default false,
  foreign key (organization_id, quote_id) references public.quotes (organization_id, id) on delete cascade,
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  check (kind <> 'part' or part_id is not null)
);
select private.apply_standard('public.quote_items');
create index quote_items_quote_idx on public.quote_items (quote_id);

create table public.quote_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  quote_id uuid not null,
  client_user_id uuid not null default auth.uid() references public.profiles (id),
  decision text not null check (decision in ('approved', 'rejected')),
  comment text,
  decided_at timestamptz not null default now(),
  foreign key (organization_id, quote_id) references public.quotes (organization_id, id)
);
select private.apply_standard('public.quote_approvals');
create index quote_approvals_quote_idx on public.quote_approvals (quote_id);

create table public.work_authorizations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  client_actor_name text not null check (length(trim(client_actor_name)) > 0),
  client_user_id uuid references public.profiles (id),
  authorized_at timestamptz not null,
  accepted_text text not null check (length(trim(accepted_text)) > 0),
  evidence_path text,
  is_energized_work boolean not null default false,
  qualified_authorizer_name text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id),
  check (not is_energized_work or length(trim(coalesce(qualified_authorizer_name, ''))) > 0)
);
select private.apply_standard('public.work_authorizations');
create index work_authorizations_order_idx on public.work_authorizations (work_order_id);

alter table public.work_orders add constraint work_orders_quote_fk foreign key (organization_id, quote_id)
  references public.quotes (organization_id, id);
alter table public.work_orders add constraint work_orders_authorization_fk foreign key (organization_id, authorization_id)
  references public.work_authorizations (organization_id, id);

-- Totales de una cotización con la fórmula de §4.12: subtotal = round(Σ cantidad × precio, 2); tax = round(Σ de los
-- ítems gravados × tax_rate / 100, 2); total = subtotal + tax. computeQuoteTotals (src/lib/money/tax.ts) la replica.
create or replace function private.quote_totals(p_quote uuid, out subtotal numeric, out tax numeric, out total numeric)
language sql stable security definer set search_path = '' as $$
  select s.subtotal, s.tax, s.subtotal + s.tax
  from (
    select
      round(coalesce(sum(i.quantity * i.unit_price), 0), 2) as subtotal,
      round(coalesce(sum(i.quantity * i.unit_price) filter (where not i.is_tax_exempt), 0)
            * (select o.tax_rate from public.organizations o
               join public.quotes q on q.organization_id = o.id where q.id = p_quote) / 100, 2) as tax
    from public.quote_items i
    where i.quote_id = p_quote and i.is_active
  ) s
$$;
revoke execute on function private.quote_totals(uuid) from public, anon, authenticated;

-- Al insertar: número COT-AAAA-NNNNNN, estado borrador y totales en cero (los fija la base, no el cliente).
create or replace function private.prepare_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.number := private.next_number(new.organization_id, 'quote', 'COT');
  new.status := 'draft';
  new.subtotal := 0;
  new.tax := 0;
  new.total := 0;
  return new;
end $$;
revoke execute on function private.prepare_quote() from public, anon, authenticated;
create trigger prepare_quote before insert on public.quotes
  for each row execute function private.prepare_quote();

-- Al actualizar: los totales siempre salen de los ítems (un cambio manual se descarta) y el estado solo avanza
-- draft → sent con quotes.send; approved / rejected solo desde decide_quote y expired solo desde el sistema.
create or replace function private.guard_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_system boolean := current_setting('mmi.system_transition', true) = 'on' or auth.uid() is null;
begin
  select t.subtotal, t.tax, t.total into new.subtotal, new.tax, new.total from private.quote_totals(new.id) t;
  if new.number <> old.number then
    raise exception 'immutable_number' using errcode = 'MM010';
  end if;
  if new.status = old.status then return new; end if;
  if old.status = 'draft' and new.status = 'sent' then
    if not v_system and not public.has_permission(new.organization_id, 'quotes.send') then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
    if new.sent_at is null then new.sent_at := now(); end if;
    return new;
  end if;
  if old.status = 'sent' and new.status in ('approved', 'rejected', 'expired') and v_system then
    return new;
  end if;
  raise exception 'invalid_quote_transition % -> %', old.status, new.status using errcode = 'MM010';
end $$;
revoke execute on function private.guard_quote() from public, anon, authenticated;
create trigger guard_quote before update on public.quotes
  for each row execute function private.guard_quote();

-- Ítems solo editables mientras la cotización está en borrador → MM010.
create or replace function private.guard_quote_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_quote uuid := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
begin
  if tg_op = 'UPDATE' and new.quote_id <> old.quote_id then
    raise exception 'immutable_quote_item' using errcode = 'MM010';
  end if;
  if exists (select 1 from public.quotes q where q.id = v_quote and q.status <> 'draft') then
    raise exception 'quote_not_draft' using errcode = 'MM010';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function private.guard_quote_items() from public, anon, authenticated;
create trigger guard_quote_items before insert or update or delete on public.quote_items
  for each row execute function private.guard_quote_items();

-- Recalcula los totales de la cotización tras cada cambio de ítems (guard_quote los vuelve a calcular al guardar).
create or replace function private.recalc_quote_totals() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_quote uuid := case when tg_op = 'DELETE' then old.quote_id else new.quote_id end;
  v_totals record;
begin
  select t.subtotal, t.tax, t.total into v_totals from private.quote_totals(v_quote) t;
  update public.quotes q
  set subtotal = v_totals.subtotal, tax = v_totals.tax, total = v_totals.total
  where q.id = v_quote;
  return null;
end $$;
revoke execute on function private.recalc_quote_totals() from public, anon, authenticated;
create trigger recalc_quote_totals after insert or update or delete on public.quote_items
  for each row execute function private.recalc_quote_totals();

-- Decisión del cliente sobre una cotización enviada. Solo el usuario del cliente de la cotización con quotes.approve
-- (si no → MM012); la cotización debe estar 'sent' y vigente hoy en Costa Rica (si no → MM009). Aprobada y enlazada a
-- una orden en 'awaiting_approval': la orden toma el quote_id y pasa a 'approved' como transición del sistema.
create or replace function public.decide_quote(p_quote uuid, p_decision text, p_comment text)
returns public.quote_status
language plpgsql security definer set search_path = '' as $$
declare
  v_quote public.quotes%rowtype;
  v_today date := (now() at time zone 'America/Costa_Rica')::date;
begin
  select * into v_quote from public.quotes q where q.id = p_quote for update;
  if not found or v_quote.client_id is distinct from public.auth_client_id()
     or not public.has_permission(v_quote.organization_id, 'quotes.approve') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if v_quote.status <> 'sent' or v_quote.valid_until < v_today then
    raise exception 'precondition_failed: quote not open' using errcode = 'MM009';
  end if;
  insert into public.quote_approvals (organization_id, quote_id, client_user_id, decision, comment)
  values (v_quote.organization_id, v_quote.id, auth.uid(), p_decision, nullif(trim(p_comment), ''));

  perform set_config('mmi.system_transition', 'on', true);
  update public.quotes q set status = p_decision::public.quote_status where q.id = v_quote.id;
  if p_decision = 'approved' and v_quote.work_order_id is not null then
    update public.work_orders o set quote_id = v_quote.id, status = 'approved'
    where o.id = v_quote.work_order_id and o.status = 'awaiting_approval';
  end if;
  perform set_config('mmi.system_transition', 'off', true);
  return p_decision::public.quote_status;
end $$;
revoke execute on function public.decide_quote(uuid, text, text) from public, anon;
grant execute on function public.decide_quote(uuid, text, text) to authenticated;

-- Autorización directa sin presupuesto (orden en 'awaiting_approval'). Exige corrective.create (si no → MM012); un
-- trabajo energizado sin autorizador calificado lo rechaza el check de la tabla (23514). Es security definer porque
-- work_authorizations no tiene política de escritura: solo esta función la escribe. La transición a 'approved' la
-- valida el trigger de la orden con los permisos del usuario.
create or replace function public.authorize_work(
  p_order uuid, p_actor text, p_authorized_at timestamptz, p_text text, p_evidence text,
  p_energized boolean, p_authorizer text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_id uuid;
begin
  select o.organization_id into v_org from public.work_orders o where o.id = p_order for update;
  if v_org is null or not public.has_permission(v_org, 'corrective.create') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  insert into public.work_authorizations (organization_id, work_order_id, client_actor_name, authorized_at,
    accepted_text, evidence_path, is_energized_work, qualified_authorizer_name)
  values (v_org, p_order, p_actor, p_authorized_at, p_text, nullif(trim(p_evidence), ''), coalesce(p_energized, false),
    nullif(trim(p_authorizer), ''))
  returning id into v_id;
  update public.work_orders o set authorization_id = v_id, status = 'approved' where o.id = p_order;
  return v_id;
end $$;
revoke execute on function public.authorize_work(uuid, text, timestamptz, text, text, boolean, text) from public, anon;
grant execute on function public.authorize_work(uuid, text, timestamptz, text, text, boolean, text) to authenticated;

-- Reemplazo de validate_transition (§4.8): igual que la versión de "photos", más la verificación de la cotización:
-- awaiting_approval → approved con quote_id exige que esa cotización esté 'approved' → si no, MM002.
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
  if old.status = 'awaiting_approval' and new.status = 'approved' and new.quote_id is not null
     and not exists (select 1 from public.quotes q where q.id = new.quote_id and q.status = 'approved') then
    raise exception 'precondition_failed: quote not approved' using errcode = 'MM002';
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
-- quotes: SELECT P1 quotes.create · P3 con portal.quotes y status <> 'draft'. INSERT / UPDATE P1 quotes.create
-- (enviar exige además quotes.send, en guard_quote). Sin DELETE.
create policy quotes_select on public.quotes for select to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quotes_select_portal on public.quotes for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.quotes'))
         and client_id = (select public.auth_client_id()) and status <> 'draft');
create policy quotes_insert on public.quotes for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quotes_update on public.quotes for update to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')))
  with check (organization_id in (select public.auth_orgs_with('quotes.create')));

-- quote_items: SELECT P1 quotes.create · P3 de cotizaciones visibles en el portal. Escritura P1 quotes.create
-- (solo en borrador, en guard_quote_items).
create policy quote_items_select on public.quote_items for select to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quote_items_select_portal on public.quote_items for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.quotes'))
         and quote_id in (select q.id from public.quotes q
                          where q.client_id = (select public.auth_client_id()) and q.status <> 'draft'));
create policy quote_items_insert on public.quote_items for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quote_items_update on public.quote_items for update to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')))
  with check (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quote_items_delete on public.quote_items for delete to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')));

-- quote_approvals: SELECT P1 quotes.create · P3. Escritura solo desde decide_quote.
create policy quote_approvals_select on public.quote_approvals for select to authenticated
  using (organization_id in (select public.auth_orgs_with('quotes.create')));
create policy quote_approvals_select_portal on public.quote_approvals for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.quotes'))
         and quote_id in (select q.id from public.quotes q where q.client_id = (select public.auth_client_id())));

-- work_authorizations: SELECT P1 orders.view_all · P3. Escritura solo desde authorize_work.
create policy work_authorizations_select on public.work_authorizations for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_authorizations_select_portal on public.work_authorizations for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));
