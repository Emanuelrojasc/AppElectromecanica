-- §4.7 · paso 30 · migración "safety" (parte de safety_procedure_* del bloque §4.7) ---------------
create type public.maintenance_kind as enum ('preventive', 'corrective', 'any');
create type public.safety_version_status as enum ('draft', 'approved', 'retired');
create type public.safety_step_kind as enum ('risk_assessment', 'loto', 'verification', 'permit', 'ppe', 'other');
create type public.safety_response_type as enum ('confirm', 'yes_no', 'text', 'photo');
create type public.risk_kind as enum ('height', 'electrical_energy', 'unexpected_start', 'residual_energy', 'fluids', 'confined_space', 'other');

create table public.safety_procedure_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  equipment_type_id uuid,
  maintenance_kind public.maintenance_kind not null default 'any',
  name text not null,
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.safety_procedure_templates');

create table public.safety_procedure_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  template_id uuid not null,
  version int not null check (version > 0),
  status public.safety_version_status not null default 'draft',
  is_example boolean not null default false,
  declared_risks public.risk_kind[] not null default '{}',
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  foreign key (organization_id, template_id) references public.safety_procedure_templates (organization_id, id),
  unique (template_id, version),
  unique (organization_id, id),
  check ((status = 'draft') or (approved_by is not null and approved_at is not null))
);
select private.apply_standard('public.safety_procedure_versions');
create unique index safety_versions_one_approved on public.safety_procedure_versions (template_id) where status = 'approved';

create table public.safety_procedure_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  version_id uuid not null,
  position int not null check (position > 0),
  kind public.safety_step_kind not null,
  instruction text not null,
  requires_evidence boolean not null default false,
  is_critical boolean not null default false,
  response_type public.safety_response_type not null default 'confirm',
  foreign key (organization_id, version_id) references public.safety_procedure_versions (organization_id, id) on delete cascade,
  unique (version_id, position)
);
select private.apply_standard('public.safety_procedure_steps');
-- trigger private.guard_safety_steps: cambios a pasos de una versión no 'draft' → MM010
-- public.approve_safety_version(p_version uuid) (security invoker): exige has_permission(org,'safety.approve');
--   pone status='approved', approved_by=auth.uid(), approved_at=now() y retira la aprobada anterior del template.
--   Una versión is_example sigue siendo aprobable, pero nunca "usable" si la organización no lo permite:
create or replace function public.usable_safety_version(p_org uuid, p_equipment_type uuid, p_kind public.maintenance_kind)
returns uuid language sql stable security invoker set search_path = '' as $$
  select v.id
  from public.safety_procedure_versions v
  join public.safety_procedure_templates t on t.id = v.template_id and t.is_active
  join public.organizations o on o.id = v.organization_id
  where v.organization_id = p_org and v.status = 'approved' and v.is_active
    and (not v.is_example or o.allow_example_procedures)
    and (t.equipment_type_id = p_equipment_type or t.equipment_type_id is null)
    and t.maintenance_kind in (p_kind, 'any')
  order by (t.equipment_type_id is null), (t.maintenance_kind = 'any'), v.approved_at desc
  limit 1
$$;

revoke execute on function public.usable_safety_version(uuid, uuid, public.maintenance_kind) from public, anon;
grant execute on function public.usable_safety_version(uuid, uuid, public.maintenance_kind) to authenticated;

-- Pasos: solo cambian mientras su versión está en 'draft'.
create or replace function private.guard_safety_steps() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_version uuid := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
begin
  if tg_op = 'UPDATE' and old.version_id <> new.version_id
     and (select v.status from public.safety_procedure_versions v where v.id = old.version_id) <> 'draft' then
    raise exception 'immutable_safety_version' using errcode = 'MM010';
  end if;
  if (select v.status from public.safety_procedure_versions v where v.id = v_version) is distinct from 'draft' then
    raise exception 'immutable_safety_version' using errcode = 'MM010';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function private.guard_safety_steps() from public, anon;
create trigger guard_safety_steps before insert or update or delete on public.safety_procedure_steps
  for each row execute function private.guard_safety_steps();

-- Versiones. Para un usuario (auth.uid() presente):
--   · una versión nace en 'draft' (nadie se aprueba a sí mismo con un INSERT);
--   · solo draft→approved y approved→retired, y ambas exigen safety.approve (MM012);
--   · al aprobar, approved_by es quien aprueba;
--   · fuera de 'draft' no cambian versión, plantilla, is_example ni riesgos (MM010).
-- Sin usuario (postgres: migraciones y seed) solo rigen los checks de la tabla.
create or replace function private.guard_safety_versions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if v_uid is not null and new.status <> 'draft' then
      raise exception 'safety_version_must_start_as_draft' using errcode = 'MM010';
    end if;
    return new;
  end if;
  if old.status <> new.status then
    if not ((old.status = 'draft' and new.status = 'approved') or (old.status = 'approved' and new.status = 'retired')) then
      raise exception 'invalid_safety_transition' using errcode = 'MM010';
    end if;
    if v_uid is not null and not public.has_permission(new.organization_id, 'safety.approve') then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
    if v_uid is not null and new.status = 'approved' and new.approved_by is distinct from v_uid then
      raise exception 'approver_mismatch' using errcode = 'MM012';
    end if;
  end if;
  if old.status <> 'draft'
     and (old.version, old.template_id, old.is_example, old.declared_risks, old.approved_by, old.approved_at)
         is distinct from (new.version, new.template_id, new.is_example, new.declared_risks, new.approved_by, new.approved_at) then
    raise exception 'immutable_safety_version' using errcode = 'MM010';
  end if;
  return new;
end $$;
revoke execute on function private.guard_safety_versions() from public, anon;
create trigger guard_safety_versions before insert or update on public.safety_procedure_versions
  for each row execute function private.guard_safety_versions();

-- Aprobar: exige safety.approve; aprueba un borrador y retira la versión aprobada anterior del procedimiento.
create or replace function public.approve_safety_version(p_version uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_row public.safety_procedure_versions%rowtype;
begin
  select * into v_row from public.safety_procedure_versions v where v.id = p_version and v.is_active;
  if not found then
    raise exception 'safety_version_not_found' using errcode = 'P0002';
  end if;
  if not public.has_permission(v_row.organization_id, 'safety.approve') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if v_row.status <> 'draft' then
    raise exception 'safety_version_not_draft' using errcode = 'MM010';
  end if;
  -- Serializa las aprobaciones de un mismo procedimiento.
  perform 1 from public.safety_procedure_versions v where v.template_id = v_row.template_id for update;
  update public.safety_procedure_versions set status = 'retired'
  where template_id = v_row.template_id and status = 'approved';
  update public.safety_procedure_versions
  set status = 'approved', approved_by = auth.uid(), approved_at = now()
  where id = v_row.id;
  return v_row.id;
end $$;
revoke execute on function public.approve_safety_version(uuid) from public, anon;
grant execute on function public.approve_safety_version(uuid) to authenticated;

-- Políticas RLS (Matriz de políticas RLS, §4): SELECT P2 · INSERT / UPDATE P1 templates.edit; las versiones
-- también las actualiza quien tiene safety.approve (aprobar/retirar; el trigger valida qué cambia). Sin DELETE.
create policy safety_templates_select on public.safety_procedure_templates for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy safety_templates_insert on public.safety_procedure_templates for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy safety_templates_update on public.safety_procedure_templates for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

create policy safety_versions_select on public.safety_procedure_versions for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy safety_versions_insert on public.safety_procedure_versions for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy safety_versions_update on public.safety_procedure_versions for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy safety_versions_update_approver on public.safety_procedure_versions for update to authenticated
  using (organization_id in (select public.auth_orgs_with('safety.approve')))
  with check (organization_id in (select public.auth_orgs_with('safety.approve')));

create policy safety_steps_select on public.safety_procedure_steps for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy safety_steps_insert on public.safety_procedure_steps for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy safety_steps_update on public.safety_procedure_steps for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
