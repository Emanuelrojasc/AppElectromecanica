-- Paso 26 · import_rows (creada en la migración "equipment"): un archivo = una transacción; cualquier
-- fila inválida aborta el lote completo.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''

-- Conteos de referencia, tomados como postgres (sin RLS) antes de cada lote.
create temporary table counts (label text primary key, n bigint) on commit drop;
grant all on counts to authenticated;

-- 1–2 · el admin de A importa 2 clientes válidos y quedan en A
select tests.authenticate_as(:admin_a);
select is(
  public.import_rows(:org_a, 'clients', $$[
    {"trade_name": "Importado Uno", "id_type": "juridica", "id_number": "3101880001"},
    {"trade_name": "Importado Dos", "id_type": "fisica", "id_number": "188000002", "preferred_locale": "en"}
  ]$$::jsonb),
  2,
  'import_rows devuelve 2 al importar 2 clientes válidos'
);
select tests.clear_auth();
select set_eq(
  format($$select id_number from public.clients
           where organization_id = %L and id_number in ('3101880001', '188000002')$$, :org_a),
  array['3101880001', '188000002'],
  'los 2 clientes importados existen en la org A'
);

-- 3–4 · un lote de sedes con un client_id_number inexistente → 23503 y 0 filas nuevas
insert into counts select 'sites', count(*) from public.client_sites;
select tests.authenticate_as(:admin_a);
select throws_ok(
  format($$select public.import_rows(%L, 'sites', '[
    {"client_id_number": "3101880001", "name": "Sede válida", "province": "san_jose", "canton": "San José", "district": "Carmen"},
    {"client_id_number": "3101999998", "name": "Sede huérfana", "province": "heredia", "canton": "Heredia", "district": "Ulloa"}
  ]'::jsonb)$$, :org_a),
  '23503',
  null,
  'una sede con un cliente inexistente → 23503'
);
select tests.clear_auth();
select is(
  (select count(*) from public.client_sites),
  (select n from counts where label = 'sites'),
  'el lote de sedes con error no insertó ninguna fila'
);

-- 5–6 · identificación repetida dentro del lote → 23505 y 0 clientes nuevos
insert into counts select 'clients', count(*) from public.clients;
select tests.authenticate_as(:admin_a);
select throws_ok(
  format($$select public.import_rows(%L, 'clients', '[
    {"trade_name": "Repetido A", "id_type": "juridica", "id_number": "3101880003"},
    {"trade_name": "Repetido B", "id_type": "juridica", "id_number": "3101880003"}
  ]'::jsonb)$$, :org_a),
  '23505',
  null,
  'una identificación repetida en el lote → 23505'
);
select tests.clear_auth();
select is(
  (select count(*) from public.clients),
  (select n from counts where label = 'clients'),
  'el lote con identificación repetida no insertó ningún cliente'
);

-- 7–8 · sin imports.run: el admin de B en la org A y el técnico → MM012
select tests.authenticate_as(:admin_b);
select throws_ok(
  format($$select public.import_rows(%L, 'clients', '[]'::jsonb)$$, :org_a),
  'MM012',
  null,
  'el admin de B que importa en la org A → MM012'
);
select tests.clear_auth();
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$select public.import_rows(%L, 'clients', '[]'::jsonb)$$, :org_a),
  'MM012',
  null,
  'el técnico de A que importa → MM012'
);
select tests.clear_auth();

-- 9–11 · sedes, contactos y equipos válidos se resuelven por identificación, nombre de sede y código de tipo
select tests.authenticate_as(:admin_a);
select is(
  public.import_rows(:org_a, 'sites', $$[
    {"client_id_number": "3101880001", "name": "Sede importada", "province": "cartago", "canton": "Cartago",
     "district": "Oriental", "latitude": "9.8644", "longitude": "-83.9194"}
  ]$$::jsonb),
  1,
  'una sede válida se importa'
);
select is(
  public.import_rows(:org_a, 'contacts', $$[
    {"client_id_number": "3101880001", "name": "Contacto importado", "email": "contacto@importado.test",
     "is_primary": "true", "receives_reports": "true"}
  ]$$::jsonb),
  1,
  'un contacto válido se importa'
);
select is(
  public.import_rows(:org_a, 'equipment', $$[
    {"client_id_number": "3101880001", "site_name": "Sede importada", "equipment_type_code": "ups",
     "internal_code": "UPS-IMP-01", "preventive_frequency_days": "90"}
  ]$$::jsonb),
  1,
  'un equipo válido se importa'
);

-- 12 · una entidad desconocida → 22023
select throws_ok(
  format($$select public.import_rows(%L, 'facturas', '[]'::jsonb)$$, :org_a),
  '22023',
  null,
  'una entidad desconocida → 22023'
);
select tests.clear_auth();

select * from finish();
rollback;
