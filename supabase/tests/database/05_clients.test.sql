-- Paso 20 · migración "clients": aislamiento por organización y por cliente, y restricciones.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set org_b '\'bbbbbbbb-0000-4000-8000-000000000002\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set client_2 '\'cccccccc-0000-4000-8000-000000000002\''
\set client_b '\'cccccccc-0000-4000-8000-000000000003\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set jefe_1 '\'00000000-0000-4000-8000-00000000c001\''
\set jefe_2 '\'00000000-0000-4000-8000-00000000c003\''

-- Lo que cada organización tiene, contado como postgres (sin RLS).
create temporary table expected_clients on commit drop as
  select id, organization_id from public.clients;
grant select on expected_clients to authenticated;

-- 1–2 · el admin de A ve exactamente los clientes de A y ninguno de B
select tests.authenticate_as(:admin_a);
select set_eq(
  'select id from public.clients',
  format('select id from expected_clients where organization_id = %L', :org_a),
  'el admin de A ve exactamente los clientes de A'
);
select is_empty(
  format('select id from public.clients where organization_id = %L', :org_b),
  'el admin de A no ve clientes de B'
);
select tests.clear_auth();

-- 3 · el admin de B ve solo los de B
select tests.authenticate_as(:admin_b);
select set_eq(
  'select id from public.clients',
  format('select id from expected_clients where organization_id = %L', :org_b),
  'el admin de B ve solo los clientes de B'
);

-- 4 · el admin de B no puede crear un cliente en A
select throws_ok(
  format($$insert into public.clients (organization_id, trade_name, id_type, id_number)
           values (%L, 'Intruso', 'juridica', '3101999999')$$, :org_a),
  '42501',
  null,
  'el admin de B no puede insertar un cliente en A'
);
select tests.clear_auth();

-- 5–6 · cliente.jefe ve solo su cliente y su sede
select tests.authenticate_as(:jefe_1);
select set_eq('select id from public.clients', array[:client_1::uuid], 'cliente.jefe ve solo Hospital Central');
select set_eq(
  'select id from public.client_sites',
  format('select id from public.client_sites where client_id = %L', :client_1),
  'cliente.jefe ve solo las sedes de Hospital Central'
);

-- 7 · el usuario del cliente no ve contactos (P3 no aplica a client_contacts)
select is_empty('select id from public.client_contacts', 'cliente.jefe no ve contactos');
select tests.clear_auth();

-- 8 · cliente2.jefe no ve Hospital Central
select tests.authenticate_as(:jefe_2);
select is_empty(
  format('select id from public.clients where id = %L', :client_1),
  'cliente2.jefe no ve Hospital Central'
);
select tests.clear_auth();

-- 9 · el técnico no ve clientes
select tests.authenticate_as(:tech1);
select is_empty('select id from public.clients', 'el técnico ve 0 clientes');
select tests.clear_auth();

-- 10 · una sede de A no puede apuntar a un cliente de B (FK compuesta)
select throws_ok(
  format($$insert into public.client_sites (organization_id, client_id, name, province, canton, district)
           values (%L, %L, 'Sede cruzada', 'san_jose', 'San José', 'Carmen')$$, :org_a, :client_b),
  '23503',
  null,
  'una sede de A que apunta a un cliente de B → 23503'
);

-- 11 · dos contactos primarios activos para un cliente → 23505
insert into public.client_contacts (organization_id, client_id, name, email, is_primary)
values (:org_a, :client_2, 'Contacto primario', 'primario@planta.test', true);
select throws_ok(
  format($$insert into public.client_contacts (organization_id, client_id, name, email, is_primary)
           values (%L, %L, 'Otro primario', 'otro@planta.test', true)$$, :org_a, :client_2),
  '23505',
  null,
  'un segundo contacto primario activo → 23505'
);

-- 12 · receives_reports sin correo → 23514
select throws_ok(
  format($$insert into public.client_contacts (organization_id, client_id, name, receives_reports)
           values (%L, %L, 'Sin correo', true)$$, :org_a, :client_2),
  '23514',
  null,
  'receives_reports = true sin correo → 23514'
);

-- 13 · el admin de A sí puede crear un cliente en A (caso permitido de la política de escritura)
select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$insert into public.clients (organization_id, trade_name, id_type, id_number)
           values (%L, 'Cliente nuevo', 'fisica', '101110111')$$, :org_a),
  'el admin de A puede crear un cliente en A'
);
select tests.clear_auth();

select * from finish();
rollback;
