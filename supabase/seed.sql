-- Datos locales y de CI (pnpm db:reset). Nunca corre en staging ni producción.

-- ---------------------------------------------------------------------------------------------
-- Paso 9 · esquema `tests`: ayudantes para pgTAP y fixtures
-- ---------------------------------------------------------------------------------------------
create schema if not exists tests;
revoke all on schema tests from public, anon;
grant usage on schema tests to authenticated;

-- Crea un usuario de Auth con correo confirmado y la contraseña de demo.
-- El trigger on_auth_user_created crea su fila en public.profiles.
create or replace function tests.create_user(p_id uuid, p_email text, p_full_name text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', lower(p_email),
    extensions.crypt('Mmi-Demo-2026!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_full_name), now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), p_id, 'email', p_id::text,
    jsonb_build_object('sub', p_id::text, 'email', lower(p_email)), now(), now(), now()
  );

  return p_id;
end $$;
revoke execute on function tests.create_user(uuid, text, text) from public, anon, authenticated;

-- Actúa como un usuario autenticado hasta el final de la transacción (o hasta tests.clear_auth()).
create or replace function tests.authenticate_as(p_user uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
revoke execute on function tests.authenticate_as(uuid) from public, anon, authenticated;

-- Vuelve al rol de la sesión (postgres) y borra los claims.
create or replace function tests.clear_auth() returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims', '', true);
  reset role;
end $$;
revoke execute on function tests.clear_auth() from public, anon;
grant execute on function tests.clear_auth() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Paso 10 · organizaciones y usuarios internos (UUID fijos de §4 Seed data)
-- ---------------------------------------------------------------------------------------------
-- El trigger seed_system_roles crea los 6 roles de sistema de cada organización.
insert into public.organizations (id, name, slug, allow_example_procedures) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Demo Mantenimiento', 'demo-mantenimiento', true),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'Otra Empresa', 'otra-empresa', false);

select tests.create_user('00000000-0000-4000-8000-00000000f001', 'plataforma@mmi.test', 'Superadmin de plataforma');
select tests.create_user('00000000-0000-4000-8000-00000000a001', 'admin@demo.mmi.test', 'Admin Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a002', 'lider@demo.mmi.test', 'Líder Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a003', 'control@demo.mmi.test', 'Control Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a004', 'tecnico1@demo.mmi.test', 'Técnico Uno');
select tests.create_user('00000000-0000-4000-8000-00000000a005', 'tecnico2@demo.mmi.test', 'Técnico Dos');
select tests.create_user('00000000-0000-4000-8000-00000000b001', 'admin@otra.mmi.test', 'Admin Otra Empresa');

-- El superadmin no tiene membresía.
update public.profiles set is_platform_admin = true
where id = '00000000-0000-4000-8000-00000000f001';

with seeded (user_id, organization_id, system_key) as (
  values
    ('00000000-0000-4000-8000-00000000a001'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'admin'),
    ('00000000-0000-4000-8000-00000000a002'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'leader'),
    ('00000000-0000-4000-8000-00000000a003'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'control'),
    ('00000000-0000-4000-8000-00000000a004'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'technician'),
    ('00000000-0000-4000-8000-00000000a005'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'technician'),
    ('00000000-0000-4000-8000-00000000b001'::uuid, 'bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'admin')
),
memberships as (
  insert into public.organization_memberships (organization_id, user_id, status)
  select organization_id, user_id, 'active' from seeded
  returning organization_id, user_id
)
insert into public.user_roles (organization_id, user_id, role_id)
select s.organization_id, s.user_id, r.id
from seeded s
join memberships m on m.organization_id = s.organization_id and m.user_id = s.user_id
join public.roles r on r.organization_id = s.organization_id and r.system_key = s.system_key;

-- ---------------------------------------------------------------------------------------------
-- Paso 20 · clientes, sedes y usuarios del cliente (UUID fijos de §4 Seed data)
-- ---------------------------------------------------------------------------------------------
insert into public.clients (id, organization_id, trade_name, legal_name, id_type, id_number, phone, billing_email) values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Hospital Central', 'Hospital Central S.A.', 'juridica', '3101000001', '2222-0001', 'facturas@hospital.test'),
  ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Planta Industrial Norte', 'Planta Industrial Norte S.A.', 'juridica', '3101000002', '2222-0002', 'facturas@planta.test'),
  ('cccccccc-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000002',
   'Cliente Otra Empresa', 'Cliente Otra Empresa S.A.', 'juridica', '3101000003', '2222-0003', 'facturas@otra.test');

insert into public.client_sites (id, organization_id, client_id, name, province, canton, district, address) values
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000001', 'Edificio principal', 'san_jose', 'San José', 'Carmen', 'Avenida 2, calle 14'),
  ('dddddddd-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002', 'Planta Heredia', 'heredia', 'Heredia', 'Ulloa', 'Zona industrial'),
  ('dddddddd-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000002',
   'cccccccc-0000-4000-8000-000000000003', 'Sede Cartago', 'cartago', 'Cartago', 'Oriental', 'Centro');

select tests.create_user('00000000-0000-4000-8000-00000000c001', 'cliente.jefe@demo.mmi.test', 'Jefe Hospital Central');
select tests.create_user('00000000-0000-4000-8000-00000000c002', 'cliente.resp@demo.mmi.test', 'Responsable Hospital Central');
select tests.create_user('00000000-0000-4000-8000-00000000c003', 'cliente2.jefe@demo.mmi.test', 'Jefe Planta Norte');

-- Como postgres: guard_profile_update solo bloquea al rol authenticated.
update public.profiles set user_type = 'client', client_id = 'cccccccc-0000-4000-8000-000000000001'
where id in ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002');
update public.profiles set user_type = 'client', client_id = 'cccccccc-0000-4000-8000-000000000002'
where id = '00000000-0000-4000-8000-00000000c003';

with seeded (user_id, system_key) as (
  values
    ('00000000-0000-4000-8000-00000000c001'::uuid, 'client_manager'),
    ('00000000-0000-4000-8000-00000000c002'::uuid, 'client_responsible'),
    ('00000000-0000-4000-8000-00000000c003'::uuid, 'client_manager')
),
memberships as (
  insert into public.organization_memberships (organization_id, user_id, status)
  select 'aaaaaaaa-0000-4000-8000-000000000001', user_id, 'active' from seeded
  returning organization_id, user_id
)
insert into public.user_roles (organization_id, user_id, role_id)
select m.organization_id, s.user_id, r.id
from seeded s
join memberships m on m.user_id = s.user_id
join public.roles r on r.organization_id = m.organization_id and r.system_key = s.system_key;
