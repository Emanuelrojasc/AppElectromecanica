-- §4.3 · paso 15 · migración "invitations" ----------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email)),
  role_ids uuid[] not null check (cardinality(role_ids) > 0),
  client_id uuid,                                  -- FK en §4.4
  token_hash text not null unique,                 -- sha256 hex del token; el token en claro nunca se guarda
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id)
);
select private.apply_standard('public.invitations');
create policy invitations_rw on public.invitations for all to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')))
  with check (organization_id in (select public.auth_orgs_with('users.manage')));

create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text;
  v_role uuid;
begin
  select * into v_inv from public.invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and is_active
  for update;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.expires_at < now() or v_inv.email <> v_email then
    raise exception 'invitation_invalid' using errcode = 'MM007';
  end if;
  update public.profiles
     set user_type = case when v_inv.client_id is null then 'internal' else 'client' end::public.user_type,
         client_id = v_inv.client_id
   where id = auth.uid();
  insert into public.organization_memberships (organization_id, user_id, status)
  values (v_inv.organization_id, auth.uid(), 'active')
  on conflict (organization_id, user_id) do update set status = 'active', is_active = true;
  foreach v_role in array v_inv.role_ids loop
    insert into public.user_roles (organization_id, user_id, role_id)
    values (v_inv.organization_id, auth.uid(), v_role)
    on conflict (user_id, role_id) do nothing;
  end loop;
  update public.invitations set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  return v_inv.organization_id;
end $$;
revoke execute on function public.accept_invitation(text) from anon, public;
grant execute on function public.accept_invitation(text) to authenticated;

