-- §4.10 · paso 38 · migración "preventive_notifications" (preventive_suggestions, notifications y
-- compute_preventive_suggestions) ------------------------------------------------------------------
create table public.preventive_suggestions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  due_on date not null,
  source text not null default 'cron' check (source in ('cron', 'client_request')),
  status text not null default 'open' check (status in ('open', 'converted', 'dismissed')),
  work_order_id uuid,
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.preventive_suggestions');
create unique index preventive_suggestions_open_uq on public.preventive_suggestions (equipment_id, due_on) where status = 'open';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,                         -- quote_pending | work_ready | preventive_due | expense_pending | fault_report | complaint_assigned | expense_returned
  reference_table text,
  reference_id uuid,
  payload jsonb not null default '{}',
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),   -- 'whatsapp' se añadirá sin migrar la lógica
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sent', 'failed', 'skipped')),
  delivery_attempts int not null default 0,
  read_at timestamptz
);
select private.apply_standard('public.notifications');
create index notifications_user_idx on public.notifications (user_id, read_at);
alter publication supabase_realtime add table public.notifications;

-- Sugerencias preventivas. security definer, la llama SOLO el cron (service_role). Inserta una sugerencia
-- 'open' por equipo activo con last_maintenance_on + preventive_frequency_days <= p_today +
-- organizations.preventive_lookahead_days y sin orden preventiva abierta (status fuera de accepted/cancelled)
-- que lo incluya; on conflict do nothing. Por cada sugerencia nueva, una notificación in_app 'preventive_due'
-- para cada usuario con rol system_key 'leader'. Devuelve cuántas sugerencias nuevas creó.
create or replace function public.compute_preventive_suggestions(p_today date) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  with due as (
    select e.organization_id, e.id as equipment_id,
           e.last_maintenance_on + e.preventive_frequency_days as due_on
    from public.equipment e
    join public.organizations o on o.id = e.organization_id and o.is_active
    where e.is_active
      and e.last_maintenance_on is not null
      and e.preventive_frequency_days is not null
      and e.last_maintenance_on + e.preventive_frequency_days <= p_today + o.preventive_lookahead_days
      and not exists (
        select 1
        from public.work_order_equipment woe
        join public.work_orders wo on wo.id = woe.work_order_id
        where woe.equipment_id = e.id
          and woe.is_active
          and wo.is_active
          and wo.kind = 'preventive'
          and wo.status not in ('accepted', 'cancelled'))
  ),
  inserted as (
    insert into public.preventive_suggestions (organization_id, equipment_id, due_on, source)
    select d.organization_id, d.equipment_id, d.due_on, 'cron' from due d
    on conflict (equipment_id, due_on) where status = 'open' do nothing
    returning id, organization_id, equipment_id, due_on
  ),
  notified as (
    insert into public.notifications (organization_id, user_id, type, reference_table, reference_id, payload, channel)
    select distinct on (i.id, ur.user_id)
           i.organization_id, ur.user_id, 'preventive_due', 'preventive_suggestions', i.id,
           jsonb_build_object('equipment_id', i.equipment_id, 'due_on', i.due_on), 'in_app'
    from inserted i
    join public.roles r on r.organization_id = i.organization_id and r.system_key = 'leader' and r.is_active
    join public.user_roles ur on ur.role_id = r.id and ur.is_active
    join public.organization_memberships m
      on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
    returning id
  )
  -- Los CTE que modifican datos se ejecutan completos aunque la consulta final no los lea.
  select count(*)::int into v_count from inserted;

  return v_count;
end $$;
revoke execute on function public.compute_preventive_suggestions(date) from public, anon, authenticated;
grant execute on function public.compute_preventive_suggestions(date) to service_role;

-- Políticas RLS (Matriz de políticas RLS, §4) ---------------------------------------------------------------
-- preventive_suggestions: SELECT P1 orders.create · P3 (source = 'client_request' de equipos propios).
-- INSERT / UPDATE P1 orders.create.
create policy preventive_suggestions_select on public.preventive_suggestions for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.create')));
create policy preventive_suggestions_select_portal on public.preventive_suggestions for select to authenticated
  using (source = 'client_request'
         and organization_id in (select public.auth_orgs_with('portal.view'))
         and equipment_id in (select e.id from public.equipment e
                              where e.client_id = (select public.auth_client_id())));
create policy preventive_suggestions_insert on public.preventive_suggestions for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('orders.create')));
create policy preventive_suggestions_update on public.preventive_suggestions for update to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.create')))
  with check (organization_id in (select public.auth_orgs_with('orders.create')));

-- notifications: SELECT las propias; UPDATE propio solo de read_at; INSERT solo triggers/servidor.
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
