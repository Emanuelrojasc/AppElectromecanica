-- §4.4 · paso 20 · migración "clients" --------------------------------------------------------
create type public.id_type as enum ('fisica', 'juridica', 'dimex', 'nite');
create type public.cr_province as enum ('san_jose', 'alajuela', 'cartago', 'heredia', 'guanacaste', 'puntarenas', 'limon');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  trade_name text not null check (length(trim(trade_name)) > 0),
  legal_name text,
  id_type public.id_type not null,
  id_number text not null,
  economic_activity_code text,
  phone text,
  billing_email text,
  preferred_locale public.app_locale not null default 'es',
  unique (organization_id, id_number),
  unique (organization_id, id)
);
select private.apply_standard('public.clients');

create table public.client_sites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  name text not null,
  province public.cr_province not null,
  canton text not null,
  district text not null,
  address text,
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  unique (organization_id, id),
  unique (organization_id, client_id, id)
);
select private.apply_standard('public.client_sites');
create index client_sites_client_idx on public.client_sites (client_id);

create table public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid,
  name text not null,
  position text,
  email text,
  phone text,
  is_primary boolean not null default false,
  receives_reports boolean not null default false,
  locale public.app_locale not null default 'es',
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  check (not receives_reports or email is not null)
);
select private.apply_standard('public.client_contacts');
create unique index client_contacts_one_primary on public.client_contacts (client_id) where is_primary and is_active;

alter table public.profiles add constraint profiles_client_fk foreign key (client_id) references public.clients (id);
alter table public.profiles add constraint profiles_client_required check (user_type = 'internal' or client_id is not null);

-- Políticas RLS de clients / client_sites / client_contacts (Matriz de políticas RLS, §4):
--   SELECT: P1 clients.view · P3 (solo el cliente propio y sus sedes; los contactos no)
--   INSERT / UPDATE: P1 clients.edit. Sin DELETE: se desactiva con is_active.
create policy clients_select on public.clients for select to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.view')));
create policy clients_select_portal on public.clients for select to authenticated
  using (id = (select public.auth_client_id())
         and organization_id in (select public.auth_orgs_with('portal.view')));
create policy clients_insert on public.clients for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));
create policy clients_update on public.clients for update to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.edit')))
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));

create policy client_sites_select on public.client_sites for select to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.view')));
create policy client_sites_select_portal on public.client_sites for select to authenticated
  using (client_id = (select public.auth_client_id())
         and organization_id in (select public.auth_orgs_with('portal.view')));
create policy client_sites_insert on public.client_sites for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));
create policy client_sites_update on public.client_sites for update to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.edit')))
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));

create policy client_contacts_select on public.client_contacts for select to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.view')));
create policy client_contacts_insert on public.client_contacts for insert to authenticated
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));
create policy client_contacts_update on public.client_contacts for update to authenticated
  using (organization_id in (select public.auth_orgs_with('clients.edit')))
  with check (organization_id in (select public.auth_orgs_with('clients.edit')));
