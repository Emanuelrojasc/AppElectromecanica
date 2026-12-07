-- §4.7 · pasos 28, 30, 32 · migraciones "templates", "safety", "components" ---------------------
create type public.template_status as enum ('draft', 'active', 'retired');

create table public.maintenance_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  family_id uuid not null default gen_random_uuid(),  -- todas las versiones de una plantilla comparten family_id
  name text not null,
  version int not null default 1 check (version > 0),
  status public.template_status not null default 'draft',
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (family_id, version),
  unique (organization_id, id)
);
select private.apply_standard('public.maintenance_templates');
create unique index maintenance_templates_one_active on public.maintenance_templates (family_id) where status = 'active';

create table public.maintenance_template_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  template_id uuid not null,
  position int not null check (position > 0),
  control_point_id uuid not null,
  instruction text not null,
  is_required boolean not null default true,
  requires_photo boolean not null default false,
  foreign key (organization_id, template_id) references public.maintenance_templates (organization_id, id) on delete cascade,
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (template_id, position)
);
select private.apply_standard('public.maintenance_template_steps');
-- trigger private.guard_template_steps: INSERT/UPDATE/DELETE de pasos cuya plantilla no está en 'draft' → MM010
-- trigger private.guard_template_status: transiciones permitidas draft→active, active→retired; nada vuelve a draft → MM010
-- public.publish_template(p_template uuid) returns uuid (security invoker, exige templates.edit):
--   si la plantilla es 'draft' la activa y retira la versión activa anterior de la familia;
--   si es 'active', crea una copia 'draft' con version = max+1 y copia sus pasos (para editar sin tocar la activa)

-- Pasos: solo se agregan, cambian o borran mientras la plantilla está en 'draft'.
create or replace function private.guard_template_steps() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_template uuid := case when tg_op = 'DELETE' then old.template_id else new.template_id end;
  v_status public.template_status;
begin
  select t.status into v_status from public.maintenance_templates t where t.id = v_template;
  -- Un paso que se mueve a otra plantilla: también la de origen debe estar en borrador.
  if tg_op = 'UPDATE' and old.template_id <> new.template_id then
    if (select t.status from public.maintenance_templates t where t.id = old.template_id) <> 'draft' then
      raise exception 'immutable_template' using errcode = 'MM010';
    end if;
  end if;
  if v_status is distinct from 'draft' then
    raise exception 'immutable_template' using errcode = 'MM010';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke execute on function private.guard_template_steps() from public, anon;
create trigger guard_template_steps before insert or update or delete on public.maintenance_template_steps
  for each row execute function private.guard_template_steps();

-- Estado: una plantilla nace en 'draft'; solo draft→active y active→retired; nada vuelve a 'draft'.
-- Fuera de 'draft' tampoco cambian nombre, tipo, familia ni versión.
create or replace function private.guard_template_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'template_must_start_as_draft' using errcode = 'MM010';
    end if;
    return new;
  end if;
  if old.status <> new.status
     and not ((old.status = 'draft' and new.status = 'active') or (old.status = 'active' and new.status = 'retired')) then
    raise exception 'invalid_template_transition' using errcode = 'MM010';
  end if;
  if old.status <> 'draft'
     and (old.name, old.equipment_type_id, old.family_id, old.version)
         is distinct from (new.name, new.equipment_type_id, new.family_id, new.version) then
    raise exception 'immutable_template' using errcode = 'MM010';
  end if;
  return new;
end $$;
revoke execute on function private.guard_template_status() from public, anon;
create trigger guard_template_status before insert or update on public.maintenance_templates
  for each row execute function private.guard_template_status();

-- Publicar: un borrador pasa a 'active' y retira la activa anterior de su familia; una activa genera un
-- borrador nuevo (version = max + 1) con copia de sus pasos, para editar sin tocar la versión publicada.
create or replace function public.publish_template(p_template uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_tpl public.maintenance_templates%rowtype;
  v_new uuid;
begin
  select * into v_tpl from public.maintenance_templates t where t.id = p_template and t.is_active;
  if not found then
    raise exception 'template_not_found' using errcode = 'P0002';
  end if;
  if not public.has_permission(v_tpl.organization_id, 'templates.edit') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  -- Serializa las publicaciones de una misma familia.
  perform 1 from public.maintenance_templates t where t.family_id = v_tpl.family_id for update;

  if v_tpl.status = 'draft' then
    update public.maintenance_templates set status = 'retired'
    where family_id = v_tpl.family_id and status = 'active';
    update public.maintenance_templates set status = 'active' where id = v_tpl.id;
    return v_tpl.id;
  elsif v_tpl.status = 'active' then
    insert into public.maintenance_templates (organization_id, equipment_type_id, family_id, name, version)
    select v_tpl.organization_id, v_tpl.equipment_type_id, v_tpl.family_id, v_tpl.name, max(t.version) + 1
    from public.maintenance_templates t where t.family_id = v_tpl.family_id
    returning id into v_new;
    insert into public.maintenance_template_steps
      (organization_id, template_id, position, control_point_id, instruction, is_required, requires_photo)
    select s.organization_id, v_new, s.position, s.control_point_id, s.instruction, s.is_required, s.requires_photo
    from public.maintenance_template_steps s
    where s.template_id = v_tpl.id and s.is_active;
    return v_new;
  else
    raise exception 'retired_template' using errcode = 'MM010';
  end if;
end $$;
revoke execute on function public.publish_template(uuid) from public, anon;
grant execute on function public.publish_template(uuid) to authenticated;

-- Políticas RLS (Matriz de políticas RLS, §4): SELECT P2 (catálogo de la org) · INSERT / UPDATE P1 templates.edit.
-- Sin DELETE: una versión se retira; un paso de borrador se desactiva con is_active.
create policy maintenance_templates_select on public.maintenance_templates for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy maintenance_templates_insert on public.maintenance_templates for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy maintenance_templates_update on public.maintenance_templates for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

create policy maintenance_template_steps_select on public.maintenance_template_steps for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy maintenance_template_steps_insert on public.maintenance_template_steps for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy maintenance_template_steps_update on public.maintenance_template_steps for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
