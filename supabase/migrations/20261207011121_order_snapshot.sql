-- §4.8 · paso 34 · migración "order_snapshot": snapshot de checklist y seguridad, y create_work_order ------
create table public.work_order_checklist_steps (           -- snapshot por equipo
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  work_order_equipment_id uuid not null,
  position int not null,
  control_point_id uuid,
  cp_name text not null,
  cp_data_type public.control_data_type not null,
  cp_unit text,
  cp_min numeric,
  cp_max numeric,
  cp_options jsonb,
  instruction text not null,
  is_required boolean not null,
  requires_photo boolean not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id),
  unique (work_order_equipment_id, position),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_checklist_steps');
create index work_order_checklist_steps_order_idx on public.work_order_checklist_steps (work_order_id);

create table public.work_order_safety_steps (              -- snapshot por orden
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  safety_version_id uuid not null,
  position int not null,
  kind public.safety_step_kind not null,
  instruction text not null,
  requires_evidence boolean not null,
  is_critical boolean not null,
  response_type public.safety_response_type not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, position),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_safety_steps');

-- El snapshot es inmutable: UPDATE / DELETE → MM010 (solo INSERT desde create_work_order).
create or replace function private.guard_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'immutable_snapshot' using errcode = 'MM010';
end $$;
revoke execute on function private.guard_snapshot() from public, anon;
create trigger guard_snapshot before update or delete on public.work_order_checklist_steps
  for each row execute function private.guard_snapshot();
create trigger guard_snapshot before update or delete on public.work_order_safety_steps
  for each row execute function private.guard_snapshot();

-- public.create_work_order(p jsonb) returns uuid; p = {kind, client_id, site_id, priority, reason, scheduled_at,
--   fault_report_id, equipment_ids[], template_ids{equipment_id: template_id}, assignments[{user_id,is_lead}]}
--
-- security definer (y no invoker, como dice el comentario de §4.8): work_orders, work_order_equipment y las dos
-- tablas de snapshot no tienen política de INSERT ("INSERT solo vía create_work_order"; el paso 33 exige 42501
-- al insertar directo), así que una función invoker no podría escribirlas. La función hace a mano lo que haría
-- RLS: la sede debe ser de una organización del usuario (si no, P0002 → 404) y exige los permisos de cada paso.
create or replace function public.create_work_order(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.order_kind := (p ->> 'kind')::public.order_kind;
  v_client uuid := (p ->> 'client_id')::uuid;
  v_site uuid := (p ->> 'site_id')::uuid;
  v_org uuid;
  v_first_type uuid;
  v_safety uuid;
  v_order uuid;
  v_equipment uuid;
  v_woe uuid;
  v_template uuid;
  v_tpl_type uuid;
  v_equipment_type uuid;
  v_assignment jsonb;
begin
  -- Alcance: la sede del cliente debe pertenecer a una organización de quien llama (otra org → invisible).
  select s.organization_id into v_org
  from public.client_sites s
  where s.id = v_site and s.client_id = v_client and s.is_active
    and s.organization_id in (select public.auth_org_ids());
  if v_org is null then
    raise exception 'site_not_found' using errcode = 'P0002';
  end if;

  -- 1. orders.create (preventivo) o corrective.create (correctivo)
  if not public.has_permission(v_org, case v_kind when 'preventive' then 'orders.create' else 'corrective.create' end) then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if jsonb_typeof(p -> 'equipment_ids') is distinct from 'array' or jsonb_array_length(p -> 'equipment_ids') = 0 then
    raise exception 'equipment_required' using errcode = '22023';
  end if;

  -- 3. procedimiento de seguridad usable para el tipo del primer equipo; null → MM004
  select e.equipment_type_id into v_first_type
  from public.equipment e
  where e.organization_id = v_org and e.id = (p -> 'equipment_ids' ->> 0)::uuid and e.is_active;
  if v_first_type is null then
    raise exception 'equipment_not_found' using errcode = 'P0002';
  end if;
  v_safety := public.usable_safety_version(v_org, v_first_type, v_kind::text::public.maintenance_kind);
  if v_safety is null then
    raise exception 'no_usable_safety_procedure' using errcode = 'MM004';
  end if;

  -- 2. número y estado inicial
  insert into public.work_orders
    (organization_id, number, kind, client_id, site_id, priority, reason, fault_report_id, safety_version_id,
     scheduled_at, status)
  values (
    v_org, private.next_number(v_org, 'work_order', 'OT'), v_kind, v_client, v_site,
    coalesce((p ->> 'priority')::public.order_priority, 'medium'), nullif(btrim(p ->> 'reason'), ''),
    (p ->> 'fault_report_id')::uuid, v_safety, (p ->> 'scheduled_at')::timestamptz,
    case v_kind when 'preventive' then 'scheduled'::public.order_status else 'diagnosis'::public.order_status end
  )
  returning id into v_order;

  for v_equipment in select (x #>> '{}')::uuid from jsonb_array_elements(p -> 'equipment_ids') x loop
    -- 4. equipo de la orden (check_same_site rechaza otra sede o cliente → MM006)
    insert into public.work_order_equipment (organization_id, work_order_id, equipment_id)
    values (v_org, v_order, v_equipment)
    returning id into v_woe;

    -- 5. pasos de la plantilla activa indicada para este equipo (sin plantilla → sin pasos de checklist)
    v_template := (p -> 'template_ids' ->> v_equipment::text)::uuid;
    if v_template is not null then
      select t.equipment_type_id into v_tpl_type
      from public.maintenance_templates t
      where t.id = v_template and t.organization_id = v_org and t.status = 'active' and t.is_active;
      if v_tpl_type is null then
        raise exception 'active_template_not_found' using errcode = 'P0002';
      end if;
      select e.equipment_type_id into v_equipment_type from public.equipment e where e.id = v_equipment;
      if v_tpl_type <> v_equipment_type then
        raise exception 'template_type_mismatch' using errcode = 'MM006';
      end if;
      update public.work_order_equipment set maintenance_template_version_id = v_template where id = v_woe;
      insert into public.work_order_checklist_steps
        (organization_id, work_order_id, work_order_equipment_id, position, control_point_id, cp_name, cp_data_type,
         cp_unit, cp_min, cp_max, cp_options, instruction, is_required, requires_photo)
      select v_org, v_order, v_woe, row_number() over (order by s.position)::int, cp.id, cp.name, cp.data_type,
             cp.unit, cp.min_value, cp.max_value, cp.options, s.instruction, s.is_required, s.requires_photo
      from public.maintenance_template_steps s
      join public.control_points cp on cp.organization_id = s.organization_id and cp.id = s.control_point_id
      where s.template_id = v_template and s.is_active;
    end if;
  end loop;

  -- 6. pasos de la versión de seguridad
  insert into public.work_order_safety_steps
    (organization_id, work_order_id, safety_version_id, position, kind, instruction, requires_evidence, is_critical,
     response_type)
  select v_org, v_order, v_safety, row_number() over (order by s.position)::int, s.kind, s.instruction,
         s.requires_evidence, s.is_critical, s.response_type
  from public.safety_procedure_steps s
  where s.version_id = v_safety and s.is_active;

  -- 7. asignaciones (exigen orders.assign si viene alguna)
  if jsonb_typeof(p -> 'assignments') = 'array' and jsonb_array_length(p -> 'assignments') > 0 then
    if not public.has_permission(v_org, 'orders.assign') then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
    for v_assignment in select x from jsonb_array_elements(p -> 'assignments') x loop
      insert into public.work_order_assignments (organization_id, work_order_id, user_id, is_lead)
      values (v_org, v_order, (v_assignment ->> 'user_id')::uuid, coalesce((v_assignment ->> 'is_lead')::boolean, false));
    end loop;
  end if;

  return v_order;
end $$;
revoke execute on function public.create_work_order(jsonb) from public, anon;
grant execute on function public.create_work_order(jsonb) to authenticated;

-- Políticas RLS (Matriz de políticas RLS, §4): SELECT P1 orders.view_all · P4 · P3; escritura solo funciones.
create policy work_order_checklist_steps_select on public.work_order_checklist_steps for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_checklist_steps_select_assigned on public.work_order_checklist_steps for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_checklist_steps_select_portal on public.work_order_checklist_steps for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o
                               where o.client_id = (select public.auth_client_id())));

create policy work_order_safety_steps_select on public.work_order_safety_steps for select to authenticated
  using (organization_id in (select public.auth_orgs_with('orders.view_all')));
create policy work_order_safety_steps_select_assigned on public.work_order_safety_steps for select to authenticated
  using (work_order_id in (select public.auth_assigned_order_ids()));
create policy work_order_safety_steps_select_portal on public.work_order_safety_steps for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and work_order_id in (select o.id from public.work_orders o
                               where o.client_id = (select public.auth_client_id())));
