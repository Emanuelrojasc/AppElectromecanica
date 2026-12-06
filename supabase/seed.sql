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
