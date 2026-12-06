-- Paso 10 · migración "permissions_roles": catálogo, roles de sistema, has_permission y guards.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- UUID sembrados (§4 Seed data)
\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set org_b '\'bbbbbbbb-0000-4000-8000-000000000002\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech_a '\'00000000-0000-4000-8000-00000000a004\''
-- Organización propia de la prueba
\set org_t '\'20000000-0000-4000-8000-0000000000c1\''

-- 1 · catálogo de permisos, literal
select set_eq(
  'select code from public.permissions',
  array[
    'users.manage', 'roles.manage', 'org.settings', 'preventive.settings', 'clients.view', 'clients.edit',
    'equipment.view', 'equipment.edit', 'templates.edit', 'safety.approve', 'orders.create', 'orders.assign',
    'orders.execute', 'orders.view_all', 'corrective.create', 'quotes.create', 'quotes.send',
    'fault_reports.manage', 'costs.view', 'parts.view_cost', 'expenses.create', 'expenses.approve',
    'expenses.export', 'complaints.manage', 'reports.view_all', 'analytics.export', 'imports.run',
    'portal.view', 'portal.quotes', 'quotes.approve', 'work.accept', 'fault_reports.create',
    'ratings.create', 'complaints.create'
  ],
  'el catálogo de permisos contiene exactamente los códigos de §4.2'
);

-- 2 · una organización nueva recibe los 6 roles de sistema
insert into public.organizations (id, name, slug) values (:org_t, 'Org Permisos', 'org-permisos');
select set_eq(
  format('select system_key from public.roles where organization_id = %L and is_system', :org_t),
  array['admin', 'leader', 'control', 'technician', 'client_manager', 'client_responsible'],
  'insertar una organización crea los 6 roles de sistema'
);

-- 3–8 · conjuntos de permisos por rol
create temporary table role_perms on commit drop as
  select r.system_key, rp.permission_code
  from public.roles r join public.role_permissions rp on rp.role_id = r.id
  where r.organization_id = :org_t;

select set_eq(
  $$select permission_code from role_perms where system_key = 'admin'$$,
  array[
    'users.manage', 'roles.manage', 'org.settings', 'preventive.settings', 'clients.view', 'clients.edit',
    'equipment.view', 'equipment.edit', 'templates.edit', 'safety.approve', 'orders.create', 'orders.assign',
    'orders.execute', 'orders.view_all', 'corrective.create', 'quotes.create', 'quotes.send',
    'fault_reports.manage', 'costs.view', 'parts.view_cost', 'expenses.create', 'expenses.approve',
    'expenses.export', 'complaints.manage', 'reports.view_all', 'analytics.export', 'imports.run'
  ],
  'permisos del rol admin'
);
select set_eq(
  $$select permission_code from role_perms where system_key = 'leader'$$,
  array[
    'preventive.settings', 'clients.view', 'clients.edit', 'equipment.view', 'equipment.edit',
    'templates.edit', 'orders.create', 'orders.assign', 'orders.execute', 'orders.view_all',
    'corrective.create', 'quotes.create', 'quotes.send', 'fault_reports.manage', 'expenses.create',
    'expenses.approve', 'reports.view_all'
  ],
  'permisos del rol leader'
);
select set_eq(
  $$select permission_code from role_perms where system_key = 'control'$$,
  array['clients.view', 'equipment.view', 'orders.assign', 'orders.view_all', 'quotes.create', 'quotes.send'],
  'permisos del rol control'
);
select set_eq(
  $$select permission_code from role_perms where system_key = 'technician'$$,
  array['orders.execute', 'expenses.create'],
  'permisos del rol technician'
);
select set_eq(
  $$select permission_code from role_perms where system_key = 'client_manager'$$,
  array['portal.view', 'portal.quotes', 'quotes.approve', 'fault_reports.create', 'ratings.create', 'complaints.create'],
  'permisos del rol client_manager'
);
select set_eq(
  $$select permission_code from role_perms where system_key = 'client_responsible'$$,
  array['portal.view', 'work.accept', 'fault_reports.create', 'ratings.create', 'complaints.create'],
  'permisos del rol client_responsible'
);

-- 9 · ningún rol tiene permisos de otro alcance
select is_empty(
  format($$select 1 from public.role_permissions rp
           join public.roles r on r.id = rp.role_id
           join public.permissions p on p.code = rp.permission_code
           where r.organization_id = %L and r.scope <> p.scope$$, :org_t),
  'cada permiso sembrado coincide con el alcance de su rol'
);

-- 10 · MM010 al desactivar un rol de sistema
select throws_ok(
  format($$update public.roles set is_active = false where organization_id = %L and system_key = 'admin'$$, :org_t),
  'MM010',
  null,
  'un rol de sistema no se puede desactivar'
);

-- 11 · MM006 al dar un permiso client a un rol internal
select throws_ok(
  format($$insert into public.role_permissions (organization_id, role_id, permission_code)
           select organization_id, id, 'portal.view' from public.roles
           where organization_id = %L and system_key = 'technician'$$, :org_t),
  'MM006',
  null,
  'un permiso client no se asigna a un rol internal'
);

-- 12–13 · has_permission del admin de A
select tests.authenticate_as(:admin_a);
select ok(public.has_permission(:org_a, 'costs.view'), 'el admin de A tiene costs.view en A');
select ok(not public.has_permission(:org_b, 'costs.view'), 'el admin de A no tiene costs.view en B');

-- 14–15 · roles: el admin crea un rol propio (permitido) y no ve los de B
select lives_ok(
  format($$insert into public.roles (organization_id, name, scope) values (%L, 'Rol de prueba', 'internal')$$, :org_a),
  'el admin de A puede crear un rol en A'
);
select is_empty(
  format('select id from public.roles where organization_id = %L', :org_b),
  'el admin de A no ve los roles de B'
);
select tests.clear_auth();

-- 16–19 · el técnico: permisos y escrituras denegadas
select tests.authenticate_as(:tech_a);
select ok(not public.has_permission(:org_a, 'costs.view'), 'el técnico no tiene costs.view');
select ok(public.has_permission(:org_a, 'orders.execute'), 'el técnico tiene orders.execute');
select throws_ok(
  format($$insert into public.roles (organization_id, name, scope) values (%L, 'Rol intruso', 'internal')$$, :org_a),
  '42501',
  null,
  'el técnico no puede crear roles'
);
select throws_ok(
  format($$insert into public.user_roles (organization_id, user_id, role_id)
           values (%L, %L, (select id from public.roles where organization_id = %L and system_key = 'admin'))$$,
         :org_a, :tech_a, :org_a),
  '42501',
  null,
  'el técnico no puede asignarse roles'
);
select tests.clear_auth();

-- 20–22 · el líder: tax_rate prohibido, preventive_lookahead_days permitido
select tests.authenticate_as(:leader_a);
select throws_ok(
  format('update public.organizations set tax_rate = 10 where id = %L', :org_a),
  'MM011',
  null,
  'el líder no puede cambiar tax_rate'
);
select lives_ok(
  format('update public.organizations set preventive_lookahead_days = 45 where id = %L', :org_a),
  'el líder puede cambiar preventive_lookahead_days'
);
select is(
  (select preventive_lookahead_days from public.organizations where id = :org_a),
  45,
  'el cambio de preventive_lookahead_days quedó guardado'
);
select tests.clear_auth();

select * from finish();
rollback;
