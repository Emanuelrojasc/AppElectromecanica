-- §4.8 · paso 35 · migración "state_machine": historial, resultados, seguridad, actividades, paros y
-- la máquina de estados de la orden --------------------------------------------------------------------------
create table public.work_order_status_history (            -- línea de tiempo
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  from_status public.order_status,
  to_status public.order_status not null,
  note text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_status_history');
create index work_order_status_history_order_idx on public.work_order_status_history (work_order_id, created_at);

create table public.work_order_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  step_id uuid not null unique,
  value_number numeric,
  value_text text,
  value_boolean boolean,
  is_out_of_range boolean not null default false,      -- calculado por trigger private.compute_out_of_range desde cp_min/cp_max del snapshot
  comment text,
  recorded_by uuid not null default auth.uid() references public.profiles (id),
  recorded_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id)
);
select private.apply_standard('public.work_order_results');
create index work_order_results_order_idx on public.work_order_results (work_order_id);

create table public.work_order_safety_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  safety_step_id uuid not null unique,
  response text not null,
  evidence_path text,
  responsible_id uuid not null default auth.uid() references public.profiles (id),
  responded_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, safety_step_id) references public.work_order_safety_steps (organization_id, id)
);
select private.apply_standard('public.work_order_safety_results');
create index work_order_safety_results_order_idx on public.work_order_safety_results (work_order_id);

create table public.work_order_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  description text not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_activities');
create index work_order_activities_order_idx on public.work_order_activities (work_order_id);

create table public.work_order_stops (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  reason text not null,
  unsafe_condition text,
  escalated_to uuid references public.profiles (id),
  stopped_at timestamptz not null default now(),
  resumed_at timestamptz,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_stops');
create index work_order_stops_order_idx on public.work_order_stops (work_order_id);

-- Resultado fuera de rango según cp_min / cp_max del paso del snapshot. El paso debe ser de la misma orden
-- (la FK compuesta solo garantiza la misma organización) → MM006.
create or replace function private.compute_out_of_range() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_step public.work_order_checklist_steps%rowtype;
begin
  select * into v_step from public.work_order_checklist_steps s where s.id = new.step_id;
  if v_step.work_order_id is distinct from new.work_order_id then
    raise exception 'step_not_in_order' using errcode = 'MM006';
  end if;
  new.is_out_of_range := coalesce(new.value_number < v_step.cp_min, false)
                      or coalesce(new.value_number > v_step.cp_max, false);
  return new;
end $$;
revoke execute on function private.compute_out_of_range() from public, anon;
create trigger compute_out_of_range before insert or update on public.work_order_results
  for each row execute function private.compute_out_of_range();

-- El paso de seguridad respondido debe ser de la misma orden → MM006.
create or replace function private.check_safety_result_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select s.work_order_id from public.work_order_safety_steps s where s.id = new.safety_step_id)
     is distinct from new.work_order_id then
    raise exception 'safety_step_not_in_order' using errcode = 'MM006';
  end if;
  return new;
end $$;
revoke execute on function private.check_safety_result_order() from public, anon;
create trigger check_safety_result_order before insert or update on public.work_order_safety_results
  for each row execute function private.check_safety_result_order();

-- Máquina de estados (trigger BEFORE UPDATE OF status en work_orders → private.validate_transition)
create table private.order_transitions (
  from_status public.order_status not null,
  to_status public.order_status not null,
  permission text not null,
  primary key (from_status, to_status)
);
insert into private.order_transitions values
  ('diagnosis', 'awaiting_approval', 'corrective.create'),
  ('awaiting_approval', 'approved', 'corrective.create'),   -- además exige quote_id aprobado o authorization_id (§4.12)
  ('approved', 'scheduled', 'orders.assign'),
  ('scheduled', 'in_progress', 'orders.execute'),
  ('in_progress', 'stopped', 'orders.execute'),
  ('stopped', 'in_progress', 'orders.execute'),
  ('in_progress', 'completed', 'orders.execute'),
  ('completed', 'pending_acceptance', 'orders.execute'),
  ('pending_acceptance', 'accepted', 'work.accept'),
  ('pending_acceptance', 'rejected', 'work.accept'),
  ('rejected', 'in_progress', 'orders.execute'),
  ('diagnosis', 'cancelled', 'orders.create'), ('awaiting_approval', 'cancelled', 'orders.create'),
  ('approved', 'cancelled', 'orders.create'), ('scheduled', 'cancelled', 'orders.create'),
  ('in_progress', 'cancelled', 'orders.create'), ('stopped', 'cancelled', 'orders.create');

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
  -- desde el paso 45 se añade aquí la verificación de fotos requeridas (requires_photo) — ver §4.11
  if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
  if new.status = 'completed' then new.finished_at := now(); end if;
  insert into public.work_order_status_history (organization_id, work_order_id, from_status, to_status, note)
  values (new.organization_id, new.id, old.status, new.status, new.cancel_reason);
  return new;
end $$;
revoke execute on function private.validate_transition() from public, anon;
create trigger validate_transition before update of status on public.work_orders
  for each row execute function private.validate_transition();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- work_order_status_history: SELECT P1 orders.view_all · P4 · P3; escritura solo el trigger.
create policy work_order_status_history_select on public.work_order_status_history for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_status_history_select_assigned on public.work_order_status_history for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_status_history_select_portal on public.work_order_status_history for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));

-- work_order_results: SELECT P1 · P4 · P3; INSERT / UPDATE P4 con orders.execute mientras la orden está in_progress.
create policy work_order_results_select on public.work_order_results for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_results_select_assigned on public.work_order_results for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_results_select_portal on public.work_order_results for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));
create policy work_order_results_insert on public.work_order_results for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and work_order_id in (select o.id from public.work_orders o where o.status = 'in_progress'));
create policy work_order_results_update on public.work_order_results for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.execute'))
         and work_order_id in (select public.auth_assigned_order_ids())
         and work_order_id in (select o.id from public.work_orders o where o.status = 'in_progress'))
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and work_order_id in (select o.id from public.work_orders o where o.status = 'in_progress'));

-- work_order_safety_results: SELECT P1 · P4 · P3; INSERT / UPDATE P4 con orders.execute en scheduled o in_progress.
create policy work_order_safety_results_select on public.work_order_safety_results for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_safety_results_select_assigned on public.work_order_safety_results for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_safety_results_select_portal on public.work_order_safety_results for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));
create policy work_order_safety_results_insert on public.work_order_safety_results for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and work_order_id in (select o.id from public.work_orders o where o.status in ('scheduled', 'in_progress')));
create policy work_order_safety_results_update on public.work_order_safety_results for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.execute'))
         and work_order_id in (select public.auth_assigned_order_ids())
         and work_order_id in (select o.id from public.work_orders o where o.status in ('scheduled', 'in_progress')))
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids())
              and work_order_id in (select o.id from public.work_orders o where o.status in ('scheduled', 'in_progress')));

-- work_order_activities: SELECT P1 · P4 · P3; INSERT / UPDATE P4 con orders.execute.
create policy work_order_activities_select on public.work_order_activities for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_activities_select_assigned on public.work_order_activities for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_activities_select_portal on public.work_order_activities for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o where o.client_id = (select public.auth_client_id())));
create policy work_order_activities_insert on public.work_order_activities for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_activities_update on public.work_order_activities for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.execute'))
         and work_order_id in (select public.auth_assigned_order_ids()))
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids()));

-- work_order_stops: SELECT P1 · P4 (sin P3: el cliente no ve los paros); INSERT / UPDATE P4 con orders.execute.
create policy work_order_stops_select on public.work_order_stops for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_stops_select_assigned on public.work_order_stops for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_stops_insert on public.work_order_stops for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_stops_update on public.work_order_stops for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.execute'))
         and work_order_id in (select public.auth_assigned_order_ids()))
  with check (organization_id in (select public.auth_orgs_with('orders.execute'))
              and work_order_id in (select public.auth_assigned_order_ids()));
