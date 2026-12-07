-- §4.7 · paso 32 · migración "components" (parte de component_* del bloque §4.7) -------------------------
create type public.life_source as enum ('manufacturer', 'internal_policy', 'client');

create table public.component_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  name text not null,
  default_life_years numeric(5, 2) check (default_life_years is null or default_life_years > 0),
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.component_templates');
create index component_templates_type_idx on public.component_templates (organization_id, equipment_type_id);

create table public.equipment_components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  component_template_id uuid,
  name text not null,
  manufacturer text,
  model text,
  installed_on date,
  expected_life_years numeric(5, 2) check (expected_life_years is null or expected_life_years > 0),
  life_source public.life_source,
  life_reference_date date,
  replaced_at date,
  cycle int not null default 1 check (cycle > 0),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, component_template_id) references public.component_templates (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment_components');
create index equipment_components_equipment_idx on public.equipment_components (organization_id, equipment_id);

create table public.component_replacements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  component_id uuid not null,
  replaced_on date not null,
  reason text not null,
  evidence_path text,
  replaced_by uuid references public.profiles (id),
  foreign key (organization_id, component_id) references public.equipment_components (organization_id, id)
);
select private.apply_standard('public.component_replacements');
create index component_replacements_component_idx on public.component_replacements (organization_id, component_id);

-- Organización de un componente, solo si quien llama es miembro de ella. Sirve para distinguir
-- "sin permiso" (MM012, miembro sin equipment.edit, que por RLS no ve la fila) de "no existe" (P0002,
-- otra organización: invisible, nunca 403).
create or replace function public.auth_component_org(p_component uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select c.organization_id from public.equipment_components c
  where c.id = p_component and c.is_active
    and c.organization_id in (select public.auth_org_ids())
$$;
revoke execute on function public.auth_component_org(uuid) from public, anon;
grant execute on function public.auth_component_org(uuid) to authenticated;

-- public.replace_component(p_component uuid, p_replaced_on date, p_reason text, p_evidence text)
--   (security invoker, exige equipment.edit): inserta component_replacements, pone replaced_at,
--   cycle = cycle + 1, life_reference_date = p_replaced_on. El trigger de auditoría guarda el valor anterior.
create or replace function public.replace_component(
  p_component uuid, p_replaced_on date, p_reason text, p_evidence text default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_org uuid := public.auth_component_org(p_component);
  v_id uuid;
begin
  if v_org is null then
    raise exception 'component_not_found' using errcode = 'P0002';
  end if;
  if not public.has_permission(v_org, 'equipment.edit') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if p_replaced_on is null or nullif(btrim(p_reason), '') is null then
    raise exception 'replacement_requires_date_and_reason' using errcode = '23502';
  end if;
  insert into public.component_replacements (organization_id, component_id, replaced_on, reason, evidence_path, replaced_by)
  values (v_org, p_component, p_replaced_on, btrim(p_reason), p_evidence, auth.uid())
  returning id into v_id;
  update public.equipment_components
  set replaced_at = p_replaced_on, cycle = cycle + 1, life_reference_date = p_replaced_on
  where id = p_component;
  return v_id;
end $$;
revoke execute on function public.replace_component(uuid, date, text, text) from public, anon;
grant execute on function public.replace_component(uuid, date, text, text) to authenticated;

-- Políticas RLS (Matriz de políticas RLS, §4).
-- component_templates: SELECT P2 · INSERT / UPDATE P1 templates.edit
create policy component_templates_select on public.component_templates for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy component_templates_insert on public.component_templates for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy component_templates_update on public.component_templates for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

-- equipment_components / component_replacements: SELECT P1 equipment.view · P3 · INSERT / UPDATE P1 equipment.edit
create policy equipment_components_select on public.equipment_components for select to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.view')));
create policy equipment_components_select_portal on public.equipment_components for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and equipment_id in (select e.id from public.equipment e
                              where e.client_id = (select public.auth_client_id())));
create policy equipment_components_insert on public.equipment_components for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));
create policy equipment_components_update on public.equipment_components for update to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.edit')))
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));

create policy component_replacements_select on public.component_replacements for select to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.view')));
create policy component_replacements_select_portal on public.component_replacements for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and component_id in (select c.id from public.equipment_components c
                              join public.equipment e on e.id = c.equipment_id
                              where e.client_id = (select public.auth_client_id())));
create policy component_replacements_insert on public.component_replacements for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));
create policy component_replacements_update on public.component_replacements for update to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.edit')))
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));

-- Semilla de catálogo (también en producción): plantillas de componentes del transformador para toda
-- organización existente con el tipo 'transformer'.
insert into public.component_templates (organization_id, equipment_type_id, name, default_life_years)
select t.organization_id, t.id, x.name, x.years
from public.equipment_types t
cross join (values ('Aceite dieléctrico', 10::numeric), ('Bushings', 25::numeric)) as x (name, years)
where t.code = 'transformer'
  and not exists (
    select 1 from public.component_templates ct
    where ct.organization_id = t.organization_id and ct.equipment_type_id = t.id and ct.name = x.name
  );
