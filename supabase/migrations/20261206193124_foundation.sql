-- §4.1 · paso 9 · migración "foundation" ------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public;

create type public.gps_policy as enum ('required', 'optional');
create type public.user_type as enum ('internal', 'client');
create type public.app_locale as enum ('es', 'en');
create type public.membership_status as enum ('active', 'suspended');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  user_type public.user_type not null default 'internal',
  client_id uuid,                                   -- FK y check en §4.4 (paso 20)
  locale public.app_locale not null default 'es',
  is_platform_admin boolean not null default false,
  gps_consent_at timestamptz,
  last_sign_in_at timestamptz
);

create or replace function private.set_audit_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid,
  user_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon;
revoke insert, update, delete on public.audit_logs from authenticated;

create or replace function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
  values (
    coalesce(nullif(v_row ->> 'organization_id', ''),
             case when tg_table_name = 'organizations' then v_row ->> 'id' end)::uuid,
    auth.uid(), tg_op, tg_table_name, v_row ->> 'id', v_old, v_new);
  return null;
end $$;

create or replace function private.apply_standard(p_table regclass, p_has_org boolean default true)
returns void language plpgsql set search_path = '' as $$
declare
  v_name text := replace(p_table::text, 'public.', '');
begin
  execute format('alter table %s
      add column if not exists created_by uuid references public.profiles (id),
      add column if not exists created_at timestamptz not null default now(),
      add column if not exists updated_by uuid references public.profiles (id),
      add column if not exists updated_at timestamptz not null default now(),
      add column if not exists is_active boolean not null default true', p_table);
  execute format('create trigger set_audit_columns before insert or update on %s
      for each row execute function private.set_audit_columns()', p_table);
  execute format('create trigger audit_row_change after insert or update or delete on %s
      for each row execute function private.audit_row_change()', p_table);
  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on %s from anon', p_table);
  if p_has_org then
    execute format('create index if not exists %I on %s (organization_id)', v_name || '_org_idx', p_table);
  end if;
end $$;

select private.apply_standard('public.profiles', false);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  legal_name text,
  tax_id text,
  logo_path text,
  plan text not null default 'standard',
  tax_rate numeric(5, 2) not null default 13.00 check (tax_rate between 0 and 100),
  default_currency char(3) not null default 'CRC' check (default_currency in ('CRC', 'USD')),
  gps_policy public.gps_policy not null default 'optional',
  preventive_lookahead_days int not null default 30 check (preventive_lookahead_days between 0 and 365),
  lifespan_warn_pct int not null default 70 check (lifespan_warn_pct between 1 and 99),
  lifespan_critical_pct int not null default 90 check (lifespan_critical_pct between 2 and 100),
  complaint_target_hours int not null default 72 check (complaint_target_hours > 0),
  email_from_name text,
  email_from_address text check (email_from_address is null or email_from_address ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_reply_to text,
  notify_management_on_fault_report boolean not null default true,
  allow_example_procedures boolean not null default false,
  check (lifespan_warn_pct < lifespan_critical_pct)
);
select private.apply_standard('public.organizations', false);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.membership_status not null default 'active',
  unique (organization_id, user_id)
);
select private.apply_standard('public.organization_memberships');
create index organization_memberships_user_idx on public.organization_memberships (user_id);

-- Perfil automático al crear un usuario de Auth
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Columnas protegidas del perfil: solo funciones security definer (current_user <> 'authenticated') las cambian
create or replace function private.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and (
       new.is_platform_admin is distinct from old.is_platform_admin
    or new.user_type is distinct from old.user_type
    or new.client_id is distinct from old.client_id
    or new.email is distinct from old.email) then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  return new;
end $$;
create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

-- Helpers de RLS (stable, security definer, search_path fijo). Úsense SIEMPRE envueltos en (select …).
create or replace function public.auth_org_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id from public.organization_memberships m
  where m.user_id = auth.uid() and m.status = 'active' and m.is_active
$$;

create or replace function public.auth_client_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.client_id from public.profiles p where p.id = auth.uid() and p.user_type = 'client'
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_platform_admin from public.profiles p where p.id = auth.uid()), false)
$$;

revoke execute on function public.auth_org_ids(), public.auth_client_id(), public.is_platform_admin() from anon, public;
grant execute on function public.auth_org_ids(), public.auth_client_id(), public.is_platform_admin() to authenticated;

-- Los cuatro patrones de política (se repiten en cada tabla según la matriz):
--  P1 interno con permiso:  organization_id in (select public.auth_orgs_with('<permiso>'))
--  P2 miembro de la org:    organization_id in (select public.auth_org_ids())
--  P3 usuario del cliente:  client_id = (select public.auth_client_id())
--                           and organization_id in (select public.auth_orgs_with('portal.view'))
--  P4 técnico asignado:     work_order_id in (select public.auth_assigned_order_ids())   -- §4.8
create policy organizations_select on public.organizations for select to authenticated
  using (id in (select public.auth_org_ids()) or (select public.is_platform_admin()));
create policy organizations_insert on public.organizations for insert to authenticated
  with check ((select public.is_platform_admin()));
create policy profiles_select_self on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy memberships_select_self on public.organization_memberships for select to authenticated
  using (user_id = (select auth.uid()));

