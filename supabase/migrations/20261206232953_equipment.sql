-- §4.5 · paso 23 · migración "equipment" ------------------------------------------------------
create type public.control_data_type as enum ('number', 'boolean', 'text', 'option', 'photo');
create type public.equipment_status as enum ('operational', 'faulty', 'out_of_service');

create table public.equipment_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  code text not null check (code ~ '^[a-z_]+$'),
  unique (organization_id, code),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment_types');

create table public.control_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  data_type public.control_data_type not null,
  unit text,
  min_value numeric,
  max_value numeric,
  options jsonb,
  check (min_value is null or max_value is null or min_value < max_value),
  check (data_type <> 'option' or (jsonb_typeof(options) = 'array' and jsonb_array_length(options) > 0)),
  unique (organization_id, id)
);
select private.apply_standard('public.control_points');

create table public.equipment_type_control_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  control_point_id uuid not null,
  is_nameplate boolean not null default false,   -- true = dato de placa del equipo
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (equipment_type_id, control_point_id)
);
select private.apply_standard('public.equipment_type_control_points');

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid not null,
  equipment_type_id uuid not null,
  internal_code text not null,
  location_detail text,
  brand text,
  model text,
  serial_number text,
  installed_on date,
  last_maintenance_on date,
  preventive_frequency_days int check (preventive_frequency_days is null or preventive_frequency_days > 0),
  status public.equipment_status not null default 'operational',
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, internal_code),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment');
create index equipment_client_idx on public.equipment (client_id);
create index equipment_last_maint_idx on public.equipment (organization_id, last_maintenance_on);

create table public.equipment_attributes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  control_point_id uuid not null,
  value text not null,
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (equipment_id, control_point_id)
);
select private.apply_standard('public.equipment_attributes');

-- 5 tipos sembrados por organización (trigger + relleno para organizaciones existentes)
create or replace function private.seed_equipment_types() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.equipment_types (organization_id, name, code) values
    (new.id, 'Transformador', 'transformer'), (new.id, 'UPS', 'ups'), (new.id, 'Planta eléctrica', 'generator'),
    (new.id, 'Aire acondicionado', 'air_conditioner'), (new.id, 'Chiller', 'chiller')
  on conflict (organization_id, code) do nothing;
  return new;
end $$;
create trigger seed_equipment_types after insert on public.organizations
  for each row execute function private.seed_equipment_types();
insert into public.equipment_types (organization_id, name, code)
select o.id, x.name, x.code from public.organizations o
cross join (values ('Transformador', 'transformer'), ('UPS', 'ups'), ('Planta eléctrica', 'generator'),
                   ('Aire acondicionado', 'air_conditioner'), ('Chiller', 'chiller')) as x (name, code)
on conflict (organization_id, code) do nothing;

-- Equipos visibles para el técnico solo si están en una orden suya (función definida en §4.8; hasta
-- entonces la política de técnico no existe y el técnico no ve equipos)

-- §4.6 · paso 23 · parte final de la migración "equipment" (la usa el paso 26) --------------------------------------------------
-- Importación transaccional por archivo: una llamada = un archivo; cualquier fila inválida aborta todo.
create or replace function public.import_rows(p_org uuid, p_entity text, p_rows jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  v_count int := 0;
begin
  if not public.has_permission(p_org, 'imports.run') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if p_entity = 'clients' then
    insert into public.clients (organization_id, trade_name, legal_name, id_type, id_number, economic_activity_code, phone, billing_email, preferred_locale)
    select p_org, r ->> 'trade_name', r ->> 'legal_name', (r ->> 'id_type')::public.id_type, r ->> 'id_number',
           r ->> 'economic_activity_code', r ->> 'phone', r ->> 'billing_email', coalesce(r ->> 'preferred_locale', 'es')::public.app_locale
    from jsonb_array_elements(p_rows) r;
  elsif p_entity = 'sites' then
    insert into public.client_sites (organization_id, client_id, name, province, canton, district, address, latitude, longitude)
    select p_org, c.id, r ->> 'name', (r ->> 'province')::public.cr_province, r ->> 'canton', r ->> 'district', r ->> 'address',
           nullif(r ->> 'latitude', '')::numeric, nullif(r ->> 'longitude', '')::numeric
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number';
  elsif p_entity = 'contacts' then
    insert into public.client_contacts (organization_id, client_id, name, position, email, phone, is_primary, receives_reports, locale)
    select p_org, c.id, r ->> 'name', r ->> 'position', r ->> 'email', r ->> 'phone',
           coalesce((r ->> 'is_primary')::boolean, false), coalesce((r ->> 'receives_reports')::boolean, false),
           coalesce(r ->> 'locale', 'es')::public.app_locale
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number';
  elsif p_entity = 'equipment' then
    insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code, location_detail,
                                  brand, model, serial_number, installed_on, last_maintenance_on, preventive_frequency_days)
    select p_org, c.id, s.id, t.id, r ->> 'internal_code', r ->> 'location_detail', r ->> 'brand', r ->> 'model',
           r ->> 'serial_number', nullif(r ->> 'installed_on', '')::date, nullif(r ->> 'last_maintenance_on', '')::date,
           nullif(r ->> 'preventive_frequency_days', '')::int
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number'
    join public.client_sites s on s.client_id = c.id and s.name = r ->> 'site_name'
    join public.equipment_types t on t.organization_id = p_org and t.code = r ->> 'equipment_type_code';
  else
    raise exception 'unknown entity %', p_entity using errcode = '22023';
  end if;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_rows) then
    raise exception 'unresolved references: % of % rows', v_count, jsonb_array_length(p_rows) using errcode = '23503';
  end if;
  return v_count;
end $$;
revoke execute on function public.import_rows(uuid, text, jsonb) from anon, public;
grant execute on function public.import_rows(uuid, text, jsonb) to authenticated;

-- Políticas RLS de equipos y catálogos (Matriz de políticas RLS, §4):
--   equipment_types / control_points / equipment_type_control_points:
--     SELECT P2 (catálogo de la org) · INSERT / UPDATE P1 templates.edit
--   equipment / equipment_attributes:
--     SELECT P1 equipment.view · P3 (equipos del cliente propio) · INSERT / UPDATE P1 equipment.edit
--   La política del técnico sobre equipos (órdenes asignadas) llega en E5-T1. Sin DELETE: se desactiva con is_active.
create policy equipment_types_select on public.equipment_types for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy equipment_types_insert on public.equipment_types for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy equipment_types_update on public.equipment_types for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

create policy control_points_select on public.control_points for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy control_points_insert on public.control_points for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy control_points_update on public.control_points for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

create policy equipment_type_control_points_select on public.equipment_type_control_points for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy equipment_type_control_points_insert on public.equipment_type_control_points for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));
create policy equipment_type_control_points_update on public.equipment_type_control_points for update to authenticated
  using (organization_id in (select public.auth_orgs_with('templates.edit')))
  with check (organization_id in (select public.auth_orgs_with('templates.edit')));

create policy equipment_select on public.equipment for select to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.view')));
create policy equipment_select_portal on public.equipment for select to authenticated
  using (client_id = (select public.auth_client_id())
         and organization_id in (select public.auth_orgs_with('portal.view')));
create policy equipment_insert on public.equipment for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));
create policy equipment_update on public.equipment for update to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.edit')))
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));

create policy equipment_attributes_select on public.equipment_attributes for select to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.view')));
create policy equipment_attributes_select_portal on public.equipment_attributes for select to authenticated
  using (organization_id in (select public.auth_orgs_with('portal.view'))
         and equipment_id in (select e.id from public.equipment e
                              where e.client_id = (select public.auth_client_id())));
create policy equipment_attributes_insert on public.equipment_attributes for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));
create policy equipment_attributes_update on public.equipment_attributes for update to authenticated
  using (organization_id in (select public.auth_orgs_with('equipment.edit')))
  with check (organization_id in (select public.auth_orgs_with('equipment.edit')));
