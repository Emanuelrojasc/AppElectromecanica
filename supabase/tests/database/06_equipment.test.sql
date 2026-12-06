-- Paso 23 · migración "equipment": tipos sembrados, aislamiento por organización y por cliente,
-- restricciones e import_rows.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set org_b '\'bbbbbbbb-0000-4000-8000-000000000002\''
\set org_n '\'eeeeeeee-ffff-4000-8000-000000000099\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set client_2 '\'cccccccc-0000-4000-8000-000000000002\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set site_b '\'dddddddd-0000-4000-8000-000000000003\''
\set tr_001 '\'eeeeeeee-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set jefe_1 '\'00000000-0000-4000-8000-00000000c001\''
\set jefe_2 '\'00000000-0000-4000-8000-00000000c003\''

\set seeded_types 'array[\'transformer\', \'ups\', \'generator\', \'air_conditioner\', \'chiller\']'

-- Lo que existe, contado como postgres (sin RLS).
create temporary table expected_equipment on commit drop as
  select id, organization_id, client_id, site_id from public.equipment;
create temporary table expected_attributes on commit drop as
  select a.id, e.client_id from public.equipment_attributes a join public.equipment e on e.id = a.equipment_id;
create temporary table expected_types on commit drop as
  select id, organization_id from public.equipment_types;
grant select on expected_equipment, expected_attributes, expected_types to authenticated;

-- 1–2 · los 5 tipos existen en las organizaciones sembradas y en una organización nueva
select set_eq(
  format('select code from public.equipment_types where organization_id = %L', :org_a),
  :seeded_types,
  'la org A tiene los 5 tipos sembrados'
);
insert into public.organizations (id, name, slug) values (:org_n, 'Org Equipos', 'org-equipos');
select set_eq(
  format('select code from public.equipment_types where organization_id = %L', :org_n),
  :seeded_types,
  'una organización nueva recibe los 5 tipos de equipo'
);

-- 3–4 · el admin de A ve exactamente los equipos de A y ninguno de B
select tests.authenticate_as(:admin_a);
select set_eq(
  'select id from public.equipment',
  format('select id from expected_equipment where organization_id = %L', :org_a),
  'el admin de A ve exactamente los equipos de A'
);
select is_empty(
  format('select id from public.equipment where organization_id = %L', :org_b),
  'el admin de A no ve equipos de B'
);
select tests.clear_auth();

-- 5 · el admin de B ve solo los de B
select tests.authenticate_as(:admin_b);
select set_eq(
  'select id from public.equipment',
  format('select id from expected_equipment where organization_id = %L', :org_b),
  'el admin de B ve solo los equipos de B'
);
select tests.clear_auth();

-- 6–7 · cliente.jefe ve solo los equipos de la sede 1 y los datos de placa de su cliente
select tests.authenticate_as(:jefe_1);
select set_eq(
  'select id from public.equipment',
  format('select id from expected_equipment where site_id = %L', :site_1),
  'cliente.jefe ve solo los equipos de la sede 1'
);
select set_eq(
  'select id from public.equipment_attributes',
  format('select id from expected_attributes where client_id = %L', :client_1),
  'cliente.jefe ve solo los datos de placa de los equipos de su cliente'
);
select tests.clear_auth();

-- 8 · cliente2.jefe no ve equipos de Hospital Central
select tests.authenticate_as(:jefe_2);
select set_eq(
  'select id from public.equipment',
  format('select id from expected_equipment where client_id = %L', :client_2),
  'cliente2.jefe ve solo los equipos de su cliente'
);
select tests.clear_auth();

-- 9–10 · el técnico no ve equipos (su política llega en E5-T1), pero sí el catálogo de tipos (P2)
select tests.authenticate_as(:tech1);
select is_empty('select id from public.equipment', 'el técnico ve 0 equipos');
select set_eq(
  'select id from public.equipment_types',
  format('select id from expected_types where organization_id = %L', :org_a),
  'el técnico ve el catálogo de tipos de su organización'
);

-- 11 · el técnico no puede crear equipos (sin equipment.edit)
select throws_ok(
  format($$insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code)
           select %L, %L, %L, id, 'TR-TEC' from public.equipment_types
           where organization_id = %L and code = 'transformer'$$, :org_a, :client_1, :site_1, :org_a),
  '42501',
  null,
  'el técnico no puede insertar equipos'
);

-- 12 · el técnico no puede importar
select throws_ok(
  format($$select public.import_rows(%L, 'clients', '[]'::jsonb)$$, :org_a),
  'MM012',
  null,
  'el técnico que llama import_rows → MM012'
);
select tests.clear_auth();

-- 13 · el líder de A sí puede crear un equipo en A
select tests.authenticate_as(:leader_a);
select lives_ok(
  format($$insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code)
           select %L, %L, %L, id, 'TR-NUEVO' from public.equipment_types
           where organization_id = %L and code = 'transformer'$$, :org_a, :client_1, :site_1, :org_a),
  'el líder de A puede crear un equipo en A'
);

-- 14 · un equipo de A que apunta a una sede de B → 23503 (FK compuesta)
select throws_ok(
  format($$insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code)
           select %L, %L, %L, id, 'TR-CRUZADO' from public.equipment_types
           where organization_id = %L and code = 'transformer'$$, :org_a, :client_1, :site_b, :org_a),
  '23503',
  null,
  'un equipo de A que apunta a una sede de B → 23503'
);

-- 15 · internal_code repetido en la misma organización → 23505
select throws_ok(
  format($$insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code)
           select %L, %L, %L, id, 'TR-001' from public.equipment_types
           where organization_id = %L and code = 'transformer'$$, :org_a, :client_1, :site_1, :org_a),
  '23505',
  null,
  'internal_code repetido en una organización → 23505'
);

-- 16 · un punto de control con mínimo ≥ máximo → 23514
select throws_ok(
  format($$insert into public.control_points (organization_id, name, data_type, min_value, max_value)
           values (%L, 'Rango invertido', 'number', 10, 5)$$, :org_a),
  '23514',
  null,
  'min_value >= max_value → 23514'
);
select tests.clear_auth();

-- 17–18 · el admin de A importa un lote; un lote con una sede sin cliente no escribe nada
select tests.authenticate_as(:admin_a);
select is(
  public.import_rows(:org_a, 'clients',
    '[{"trade_name": "Importado E2E", "id_type": "juridica", "id_number": "3101777777"}]'::jsonb),
  1,
  'el admin de A importa un cliente con import_rows'
);
select throws_ok(
  format($$select public.import_rows(%L, 'sites',
           '[{"client_id_number": "0000000000", "name": "Sin cliente", "province": "san_jose",
              "canton": "San José", "district": "Carmen"}]'::jsonb)$$, :org_a),
  '23503',
  null,
  'una sede con un cliente inexistente → 23503'
);
select tests.clear_auth();

select * from finish();
rollback;
