-- Paso 9 · migración "foundation": tablas base, perfil automático, aislamiento y auditoría.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Fixtures propios (UUID distintos de los sembrados)
\set org_a '\'10000000-0000-4000-8000-0000000000a1\''
\set org_b '\'10000000-0000-4000-8000-0000000000b1\''
\set user_a '\'10000000-0000-4000-8000-00000000aa01\''
\set user_none '\'10000000-0000-4000-8000-00000000ee01\''

-- 1–4 · las cuatro tablas existen
select has_table('public', 'profiles', 'existe public.profiles');
select has_table('public', 'organizations', 'existe public.organizations');
select has_table('public', 'organization_memberships', 'existe public.organization_memberships');
select has_table('public', 'audit_logs', 'existe public.audit_logs');

-- 5 · el trigger crea exactamente un perfil por usuario de Auth
select tests.create_user(:user_a, 'miembro.a@foundation.test', 'Miembro A');
select tests.create_user(:user_none, 'sin.membresia@foundation.test', 'Sin membresía');
select is(
  (select count(*) from public.profiles where id = :user_a),
  1::bigint,
  'insertar en auth.users crea exactamente un perfil con el mismo id'
);

insert into public.organizations (id, name, slug) values
  (:org_a, 'Org Fundación A', 'org-fundacion-a'),
  (:org_b, 'Org Fundación B', 'org-fundacion-b');
insert into public.organization_memberships (organization_id, user_id) values (:org_a, :user_a);

-- 6 · auditoría del insert de la organización
select is(
  (select count(*) from public.audit_logs
    where table_name = 'organizations' and action = 'INSERT' and record_id = :org_a),
  1::bigint,
  'insertar una organización escribe una fila INSERT en audit_logs'
);

-- 7–8 · un miembro de A ve A y nada más
select tests.authenticate_as(:user_a);
select ok(
  exists (select 1 from public.organizations where id = :org_a),
  'el miembro de A ve su organización'
);
select is_empty(
  format('select id from public.organizations where id <> %L', :org_a),
  'el miembro de A no ve ninguna otra organización'
);

-- 9 · insertar una organización sin ser superadmin → 42501
select throws_ok(
  $$insert into public.organizations (name, slug) values ('Intrusa', 'intrusa')$$,
  '42501',
  null,
  'un usuario que no es superadmin no puede crear organizaciones'
);

-- 10 · auto-promoverse a superadmin → MM011
select throws_ok(
  format('update public.profiles set is_platform_admin = true where id = %L', :user_a),
  'MM011',
  null,
  'un usuario no puede cambiar su propio is_platform_admin'
);
select tests.clear_auth();

-- 11 · un usuario sin membresías no ve organizaciones
select tests.authenticate_as(:user_none);
select is_empty('select id from public.organizations', 'un usuario sin membresías ve 0 organizaciones');
select tests.clear_auth();

select * from finish();
rollback;
