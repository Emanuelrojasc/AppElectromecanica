-- §4.14 · paso 62 · migración "quality" (calificación 1–5 inmutable de órdenes aceptadas y reclamos con folio, plazo
-- y línea de tiempo; los técnicos nunca ven ninguna de las dos cosas) ----------------------------------------------
create table public.service_ratings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  client_user_id uuid not null default auth.uid() references public.profiles (id),
  score int not null check (score between 1 and 5),
  comment text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, client_user_id)
);
select private.apply_standard('public.service_ratings');
create index service_ratings_order_idx on public.service_ratings (work_order_id);

-- BEFORE INSERT: la orden debe estar 'accepted' y ser del cliente de quien califica (MM002); el autor es quien llama.
-- BEFORE UPDATE / DELETE: la calificación es inmutable para todos (MM010).
create or replace function private.guard_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'immutable_rating' using errcode = 'MM010';
  end if;
  if auth.uid() is not null then new.client_user_id := auth.uid(); end if;
  if not exists (
    select 1 from public.work_orders o
    where o.id = new.work_order_id and o.organization_id = new.organization_id and o.status = 'accepted'
      and o.client_id = public.auth_client_id()
  ) then
    raise exception 'precondition_failed: order not accepted' using errcode = 'MM002';
  end if;
  return new;
end $$;
revoke execute on function private.guard_rating() from public, anon, authenticated;
create trigger guard_rating before insert or update or delete on public.service_ratings
  for each row execute function private.guard_rating();

create type public.complaint_status as enum ('open', 'in_review', 'resolved', 'closed');
create table public.service_complaints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  folio text not null,
  work_order_id uuid not null,
  client_id uuid not null,
  category text not null check (category in ('quality', 'timeliness', 'conduct', 'billing', 'safety', 'other')),
  description text not null,
  attachment_paths text[] not null default '{}',
  status public.complaint_status not null default 'open',
  assigned_to uuid references public.profiles (id),
  due_at timestamptz not null,               -- trigger: created_at + organizations.complaint_target_hours
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  unique (organization_id, folio),
  unique (organization_id, id)
);
select private.apply_standard('public.service_complaints');
create index service_complaints_order_idx on public.service_complaints (work_order_id);
create index service_complaints_client_idx on public.service_complaints (client_id);
create index service_complaints_assigned_idx on public.service_complaints (assigned_to);

-- BEFORE INSERT: folio RC-AAAA-NNNNNN, due_at = created_at + complaint_target_hours, client_id = el de la orden,
-- estado 'open' y sin asignar (lo fija la base, no el cliente). Orden inexistente en la organización → P0002.
create or replace function private.prepare_complaint() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid;
  v_hours int;
begin
  select o.client_id into v_client from public.work_orders o
  where o.id = new.work_order_id and o.organization_id = new.organization_id;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;
  select g.complaint_target_hours into v_hours from public.organizations g where g.id = new.organization_id;
  new.client_id := v_client;
  new.folio := private.next_number(new.organization_id, 'complaint', 'RC');
  new.created_at := coalesce(new.created_at, now());
  new.due_at := new.created_at + make_interval(hours => v_hours);
  new.status := 'open';
  new.assigned_to := null;
  return new;
end $$;
revoke execute on function private.prepare_complaint() from public, anon, authenticated;
create trigger prepare_complaint before insert on public.service_complaints
  for each row execute function private.prepare_complaint();

create table public.complaint_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  complaint_id uuid not null,
  note text,
  from_status public.complaint_status,
  to_status public.complaint_status,
  actor_id uuid not null default auth.uid() references public.profiles (id),
  foreign key (organization_id, complaint_id) references public.service_complaints (organization_id, id)
);
select private.apply_standard('public.complaint_events');
create index complaint_events_complaint_idx on public.complaint_events (complaint_id);

-- AFTER UPDATE: cada cambio de status crea un evento (from_status → to_status) y cada cambio de assigned_to crea otro
-- con note 'assigned_to:<uuid>' (o 'assigned_to:' al quitar la asignación) y avisa in_app 'complaint_assigned' al nuevo
-- asignado. Sin actor (cambio de sistema sin sesión ni updated_by) no hay evento.
create or replace function private.track_complaint() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := coalesce(auth.uid(), new.updated_by, new.created_by);
begin
  if v_actor is null then return new; end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.complaint_events (organization_id, complaint_id, note, from_status, to_status, actor_id)
    values (new.organization_id, new.id, 'assigned_to:' || coalesce(new.assigned_to::text, ''),
            old.status, old.status, v_actor);
    if new.assigned_to is not null then
      insert into public.notifications (organization_id, user_id, type, reference_table, reference_id, channel, payload)
      values (new.organization_id, new.assigned_to, 'complaint_assigned', 'service_complaints', new.id, 'in_app',
              jsonb_build_object('complaint_id', new.id, 'folio', new.folio, 'due_at', new.due_at));
    end if;
  end if;
  if new.status is distinct from old.status then
    insert into public.complaint_events (organization_id, complaint_id, from_status, to_status, actor_id)
    values (new.organization_id, new.id, old.status, new.status, v_actor);
  end if;
  return new;
end $$;
revoke execute on function private.track_complaint() from public, anon, authenticated;
create trigger track_complaint after update on public.service_complaints
  for each row execute function private.track_complaint();

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- service_ratings: SELECT P1 complaints.manage o reports.view_all · P3. INSERT P3 con ratings.create (el trigger
-- exige la orden 'accepted'). UPDATE/DELETE del autor solo para que el trigger responda MM010 en vez de 0 filas.
create policy service_ratings_select on public.service_ratings for select to authenticated
  using (organization_id in (select public.auth_orgs_with('complaints.manage'))
         or organization_id in (select public.auth_orgs_with('reports.view_all')));
create policy service_ratings_select_portal on public.service_ratings for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o
                               where o.client_id = (select public.auth_client_id())));
create policy service_ratings_insert on public.service_ratings for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('ratings.create'))
              and client_user_id = (select auth.uid()));
create policy service_ratings_update_own on public.service_ratings for update to authenticated
  using (client_user_id = (select auth.uid()));
create policy service_ratings_delete_own on public.service_ratings for delete to authenticated
  using (client_user_id = (select auth.uid()));

-- service_complaints: SELECT P1 complaints.manage · P3 (las de su cliente). INSERT P3 con complaints.create.
-- UPDATE P1 complaints.manage. Los técnicos no tienen ninguno de esos permisos.
create policy service_complaints_select on public.service_complaints for select to authenticated
  using (organization_id in (select public.auth_orgs_with('complaints.manage')));
create policy service_complaints_select_portal on public.service_complaints for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and client_id = (select public.auth_client_id()));
create policy service_complaints_insert on public.service_complaints for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('complaints.create'))
              and client_id = (select public.auth_client_id()));
create policy service_complaints_update on public.service_complaints for update to authenticated
  using (organization_id in (select public.auth_orgs_with('complaints.manage')))
  with check (organization_id in (select public.auth_orgs_with('complaints.manage')));

-- complaint_events: SELECT como su reclamo. INSERT/UPDATE P1 complaints.manage (notas de seguimiento).
create policy complaint_events_select on public.complaint_events for select to authenticated
  using (organization_id in (select public.auth_orgs_with('complaints.manage')));
create policy complaint_events_select_portal on public.complaint_events for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and complaint_id in (select c.id from public.service_complaints c
                              where c.client_id = (select public.auth_client_id())));
create policy complaint_events_insert on public.complaint_events for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('complaints.manage'))
              and actor_id = (select auth.uid()));
create policy complaint_events_update on public.complaint_events for update to authenticated
  using (organization_id in (select public.auth_orgs_with('complaints.manage')))
  with check (organization_id in (select public.auth_orgs_with('complaints.manage')));
