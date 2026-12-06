-- §4.2 · paso 10 · migración "permissions_roles" ----------------------------------------------
create table public.permissions (
  code text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null,
  scope public.user_type not null
);
alter table public.permissions enable row level security;
revoke all on public.permissions from anon;
create policy permissions_read on public.permissions for select to authenticated using (true);

insert into public.permissions (code, description, scope) values
  ('users.manage', 'Invitar y administrar usuarios y sus roles', 'internal'),
  ('roles.manage', 'Editar los permisos de los roles', 'internal'),
  ('org.settings', 'Configurar la organización (GPS, umbrales, logo, avisos)', 'internal'),
  ('preventive.settings', 'Editar los días de anticipación de preventivos', 'internal'),
  ('clients.view', 'Ver clientes, sedes y contactos', 'internal'),
  ('clients.edit', 'Crear y editar clientes, sedes y contactos', 'internal'),
  ('equipment.view', 'Ver todos los equipos de la organización', 'internal'),
  ('equipment.edit', 'Crear y editar equipos y componentes', 'internal'),
  ('templates.edit', 'Editar catálogos, plantillas y procedimientos (borradores)', 'internal'),
  ('safety.approve', 'Aprobar versiones de procedimientos de seguridad', 'internal'),
  ('orders.create', 'Crear y cancelar órdenes', 'internal'),
  ('orders.assign', 'Asignar cuadrillas y programar órdenes', 'internal'),
  ('orders.execute', 'Ejecutar las órdenes asignadas', 'internal'),
  ('orders.view_all', 'Ver todas las órdenes de la organización', 'internal'),
  ('corrective.create', 'Crear órdenes correctivas', 'internal'),
  ('quotes.create', 'Crear cotizaciones', 'internal'),
  ('quotes.send', 'Enviar cotizaciones al cliente', 'internal'),
  ('fault_reports.manage', 'Gestionar y convertir reportes de falla', 'internal'),
  ('costs.view', 'Ver costos internos y márgenes', 'internal'),
  ('parts.view_cost', 'Ver el costo unitario de repuestos', 'internal'),
  ('expenses.create', 'Registrar viáticos propios', 'internal'),
  ('expenses.approve', 'Aprobar o rechazar viáticos', 'internal'),
  ('expenses.export', 'Exportar viáticos', 'internal'),
  ('complaints.manage', 'Gestionar reclamos', 'internal'),
  ('reports.view_all', 'Ver todos los informes de la organización', 'internal'),
  ('analytics.export', 'Ver dashboards y exportar analítica', 'internal'),
  ('imports.run', 'Importar clientes, sedes, contactos y equipos', 'internal'),
  ('portal.view', 'Ver equipos, historial e informes del propio cliente', 'client'),
  ('portal.quotes', 'Ver las cotizaciones del propio cliente', 'client'),
  ('quotes.approve', 'Aprobar o rechazar cotizaciones del propio cliente', 'client'),
  ('work.accept', 'Dar el recibido de trabajos', 'client'),
  ('fault_reports.create', 'Reportar fallas', 'client'),
  ('ratings.create', 'Calificar servicios', 'client'),
  ('complaints.create', 'Presentar reclamos', 'client');

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  scope public.user_type not null,
  is_system boolean not null default false,
  system_key text check (system_key in ('admin', 'leader', 'control', 'technician', 'client_manager', 'client_responsible')),
  unique (organization_id, name),
  unique (organization_id, system_key),
  unique (organization_id, id)
);
select private.apply_standard('public.roles');

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  role_id uuid not null,
  permission_code text not null references public.permissions (code),
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade,
  unique (role_id, permission_code)
);
select private.apply_standard('public.role_permissions');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null,
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade,
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id) on delete cascade,
  unique (user_id, role_id)
);
select private.apply_standard('public.user_roles');
create index user_roles_user_org_idx on public.user_roles (user_id, organization_id);

create or replace function public.has_permission(p_org uuid, p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id and r.is_active
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.is_active
    join public.organization_memberships m
      on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
    where ur.user_id = auth.uid() and ur.organization_id = p_org and ur.is_active and rp.permission_code = p_code)
$$;

create or replace function public.auth_orgs_with(p_code text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct ur.organization_id
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id and r.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id and rp.is_active
  join public.organization_memberships m
    on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
  where ur.user_id = auth.uid() and ur.is_active and rp.permission_code = p_code
$$;
revoke execute on function public.has_permission(uuid, text), public.auth_orgs_with(text) from anon, public;
grant execute on function public.has_permission(uuid, text), public.auth_orgs_with(text) to authenticated;

-- Alcance: un permiso client solo en roles client; un usuario client solo con roles client
create or replace function private.check_role_scope() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_role_scope public.user_type;
  v_other public.user_type;
begin
  select r.scope into v_role_scope from public.roles r where r.id = new.role_id;
  if tg_table_name = 'role_permissions' then
    select p.scope into v_other from public.permissions p where p.code = new.permission_code;
  else
    select pr.user_type into v_other from public.profiles pr where pr.id = new.user_id;
  end if;
  if v_role_scope is distinct from v_other then
    raise exception 'cross_scope_reference' using errcode = 'MM006';
  end if;
  return new;
end $$;
create trigger check_scope before insert or update on public.role_permissions
  for each row execute function private.check_role_scope();
create trigger check_scope before insert or update on public.user_roles
  for each row execute function private.check_role_scope();

-- Un rol de sistema no se desactiva ni se renombra
create or replace function private.guard_system_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_system and (new.is_active = false or new.name <> old.name or new.system_key is distinct from old.system_key) then
    raise exception 'immutable_record' using errcode = 'MM010';
  end if;
  return new;
end $$;
create trigger guard_system_role before update on public.roles
  for each row execute function private.guard_system_role();

-- Roles de sistema sembrados en cada organización nueva
create or replace function private.seed_system_roles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.roles (organization_id, name, scope, is_system, system_key) values
    (new.id, 'Administrador / Jefatura', 'internal', true, 'admin'),
    (new.id, 'Líder de mantenimiento', 'internal', true, 'leader'),
    (new.id, 'Control de cuadrillas y cotizaciones', 'internal', true, 'control'),
    (new.id, 'Técnico', 'internal', true, 'technician'),
    (new.id, 'Jefe del cliente', 'client', true, 'client_manager'),
    (new.id, 'Responsable designado del cliente', 'client', true, 'client_responsible');
  insert into public.role_permissions (organization_id, role_id, permission_code)
  select new.id, r.id, x.code
  from public.roles r
  join (values
    ('admin', 'users.manage'), ('admin', 'roles.manage'), ('admin', 'org.settings'), ('admin', 'preventive.settings'),
    ('admin', 'clients.view'), ('admin', 'clients.edit'), ('admin', 'equipment.view'), ('admin', 'equipment.edit'),
    ('admin', 'templates.edit'), ('admin', 'safety.approve'), ('admin', 'orders.create'), ('admin', 'orders.assign'),
    ('admin', 'orders.execute'), ('admin', 'orders.view_all'), ('admin', 'corrective.create'), ('admin', 'quotes.create'),
    ('admin', 'quotes.send'), ('admin', 'fault_reports.manage'), ('admin', 'costs.view'), ('admin', 'parts.view_cost'),
    ('admin', 'expenses.create'), ('admin', 'expenses.approve'), ('admin', 'expenses.export'), ('admin', 'complaints.manage'),
    ('admin', 'reports.view_all'), ('admin', 'analytics.export'), ('admin', 'imports.run'),
    ('leader', 'preventive.settings'), ('leader', 'clients.view'), ('leader', 'clients.edit'), ('leader', 'equipment.view'),
    ('leader', 'equipment.edit'), ('leader', 'templates.edit'), ('leader', 'orders.create'), ('leader', 'orders.assign'),
    ('leader', 'orders.execute'), ('leader', 'orders.view_all'), ('leader', 'corrective.create'), ('leader', 'quotes.create'),
    ('leader', 'quotes.send'), ('leader', 'fault_reports.manage'), ('leader', 'expenses.create'), ('leader', 'expenses.approve'),
    ('leader', 'reports.view_all'),
    ('control', 'clients.view'), ('control', 'equipment.view'), ('control', 'orders.assign'), ('control', 'orders.view_all'),
    ('control', 'quotes.create'), ('control', 'quotes.send'),
    ('technician', 'orders.execute'), ('technician', 'expenses.create'),
    ('client_manager', 'portal.view'), ('client_manager', 'portal.quotes'), ('client_manager', 'quotes.approve'),
    ('client_manager', 'fault_reports.create'), ('client_manager', 'ratings.create'), ('client_manager', 'complaints.create'),
    ('client_responsible', 'portal.view'), ('client_responsible', 'work.accept'), ('client_responsible', 'fault_reports.create'),
    ('client_responsible', 'ratings.create'), ('client_responsible', 'complaints.create')
  ) as x (system_key, code) on x.system_key = r.system_key
  where r.organization_id = new.id;
  return new;
end $$;
create trigger seed_system_roles after insert on public.organizations
  for each row execute function private.seed_system_roles();

-- Quien no tiene org.settings solo puede cambiar preventive_lookahead_days (con preventive.settings);
-- el remitente de correo solo lo cambia el superadmin
create or replace function private.guard_org_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or public.is_platform_admin() then
    return new;
  end if;
  if (new.email_from_name, new.email_from_address, new.email_reply_to, new.slug, new.plan)
     is distinct from (old.email_from_name, old.email_from_address, old.email_reply_to, old.slug, old.plan) then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  if not public.has_permission(old.id, 'org.settings')
     and (to_jsonb(new) - 'preventive_lookahead_days' - 'updated_at' - 'updated_by')
         is distinct from (to_jsonb(old) - 'preventive_lookahead_days' - 'updated_at' - 'updated_by') then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  return new;
end $$;
create trigger guard_org_update before update on public.organizations
  for each row execute function private.guard_org_update();

create policy organizations_update on public.organizations for update to authenticated
  using ((select public.is_platform_admin())
      or id in (select public.auth_orgs_with('org.settings'))
      or id in (select public.auth_orgs_with('preventive.settings')));
create policy memberships_select_admin on public.organization_memberships for select to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')));
create policy memberships_write on public.organization_memberships for all to authenticated
  using ((select public.is_platform_admin()) or organization_id in (select public.auth_orgs_with('users.manage')))
  with check ((select public.is_platform_admin()) or organization_id in (select public.auth_orgs_with('users.manage')));
create or replace function public.auth_org_member_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m2.user_id
  from public.organization_memberships m1
  join public.organization_memberships m2 on m2.organization_id = m1.organization_id
  where m1.user_id = auth.uid() and m1.status = 'active' and m1.is_active
$$;
revoke execute on function public.auth_org_member_ids() from anon, public;
grant execute on function public.auth_org_member_ids() to authenticated;
create policy profiles_select_org on public.profiles for select to authenticated
  using ((select public.auth_client_id()) is null and id in (select public.auth_org_member_ids()));
create policy roles_select on public.roles for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy roles_write on public.roles for all to authenticated
  using (organization_id in (select public.auth_orgs_with('roles.manage')))
  with check (organization_id in (select public.auth_orgs_with('roles.manage')));
create policy role_permissions_select on public.role_permissions for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (organization_id in (select public.auth_orgs_with('roles.manage')))
  with check (organization_id in (select public.auth_orgs_with('roles.manage')));
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or organization_id in (select public.auth_orgs_with('users.manage')));
create policy user_roles_write on public.user_roles for all to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')))
  with check (organization_id in (select public.auth_orgs_with('users.manage')));
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage'))
     and (table_name not in ('part_costs', 'work_order_part_costs', 'work_order_labor_costs', 'user_cost_rates')
          or organization_id in (select public.auth_orgs_with('costs.view'))));
