-- Paso 15 · migración "invitations": aceptación de un solo uso y visibilidad por rol.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set org_b '\'bbbbbbbb-0000-4000-8000-000000000002\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set nuevo '\'30000000-0000-4000-8000-00000000dd01\''

-- Fixtures como postgres
select tests.create_user(:nuevo, 'nuevo@demo.mmi.test', 'Usuario Nuevo');

insert into public.invitations (organization_id, email, role_ids, token_hash) values
  (:org_a, 'nuevo@demo.mmi.test',
   array[(select id from public.roles where organization_id = :org_a and system_key = 'technician')],
   encode(extensions.digest('tok-ok', 'sha256'), 'hex'));
insert into public.invitations (organization_id, email, role_ids, token_hash, expires_at) values
  (:org_a, 'nuevo@demo.mmi.test',
   array[(select id from public.roles where organization_id = :org_a and system_key = 'technician')],
   encode(extensions.digest('tok-old', 'sha256'), 'hex'), now() - interval '1 day');
insert into public.invitations (organization_id, email, role_ids, token_hash) values
  (:org_a, 'otro@demo.mmi.test',
   array[(select id from public.roles where organization_id = :org_a and system_key = 'control')],
   encode(extensions.digest('tok-otro', 'sha256'), 'hex'));

-- Lo que debe ver quien tiene users.manage en A: todas las invitaciones de A.
create temporary table expected_org_a_invitations on commit drop as
  select id from public.invitations where organization_id = :org_a;
grant select on expected_org_a_invitations to authenticated;

-- 1 · aceptación correcta devuelve la organización
select tests.authenticate_as(:nuevo);
select is(public.accept_invitation('tok-ok'), :org_a::uuid, 'accept_invitation devuelve el id de la organización');
select tests.clear_auth();

-- 2–4 · efectos de la aceptación
select ok(
  exists (select 1 from public.organization_memberships
          where organization_id = :org_a and user_id = :nuevo and status = 'active' and is_active),
  'la aceptación crea una membresía activa'
);
select set_eq(
  format('select role_id from public.user_roles where organization_id = %L and user_id = %L', :org_a, :nuevo),
  format($$select unnest(role_ids) from public.invitations
           where token_hash = encode(extensions.digest('tok-ok', 'sha256'), 'hex')$$),
  'la aceptación crea exactamente los user_roles de la invitación'
);
select isnt(
  (select accepted_at from public.invitations
    where token_hash = encode(extensions.digest('tok-ok', 'sha256'), 'hex')),
  null,
  'la invitación queda marcada como aceptada'
);

-- 5–7 · tokens inválidos → MM007
select tests.authenticate_as(:nuevo);
select throws_ok($$select public.accept_invitation('tok-ok')$$, 'MM007', null, 'un token ya usado → MM007');
select throws_ok($$select public.accept_invitation('tok-old')$$, 'MM007', null, 'un token vencido → MM007');
select tests.clear_auth();

select tests.authenticate_as(:tech2);
select throws_ok(
  $$select public.accept_invitation('tok-otro')$$,
  'MM007',
  null,
  'un token emitido para otro correo → MM007'
);
select tests.clear_auth();

-- 8–9 · el técnico no ve ni crea invitaciones
select tests.authenticate_as(:tech1);
select is_empty(
  format('select id from public.invitations where organization_id = %L', :org_a),
  'el técnico de A no ve invitaciones'
);
select throws_ok(
  format($$insert into public.invitations (organization_id, email, role_ids, token_hash)
           values (%L, 'intruso@demo.mmi.test', array[gen_random_uuid()], 'hash-intruso')$$, :org_a),
  '42501',
  null,
  'el técnico de A no puede crear invitaciones'
);
select tests.clear_auth();

-- 10 · el admin de A ve todas las de A
select tests.authenticate_as(:admin_a);
select set_eq(
  format('select id from public.invitations where organization_id = %L', :org_a),
  'select id from expected_org_a_invitations',
  'el admin de A ve todas las invitaciones de A'
);
select tests.clear_auth();

-- 11 · el admin de B no ve las de A
select tests.authenticate_as(:admin_b);
select is_empty(
  format('select id from public.invitations where organization_id = %L', :org_a),
  'el admin de B no ve invitaciones de A'
);
select tests.clear_auth();

select * from finish();
rollback;
