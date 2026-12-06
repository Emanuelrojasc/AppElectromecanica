-- Paso 18 · migración "storage": buckets privados y aislamiento por organización en storage.objects.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''

-- 1–2 · los 7 buckets existen y ninguno es público
select set_eq(
  $$select id from storage.buckets
    where id in ('order-photos', 'signatures', 'expense-receipts', 'reports', 'quotes', 'org-assets', 'imports')$$,
  array['order-photos', 'signatures', 'expense-receipts', 'reports', 'quotes', 'org-assets', 'imports'],
  'existen los 7 buckets de la aplicación'
);
select is_empty(
  $$select id from storage.buckets
    where id in ('order-photos', 'signatures', 'expense-receipts', 'reports', 'quotes', 'org-assets', 'imports')
      and public$$,
  'ningún bucket de la aplicación es público'
);

-- 3–4 · el admin de A escribe y lee en org-assets/<orgA>/
select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$insert into storage.objects (bucket_id, name) values ('org-assets', %L)$$, :org_a || '/logo.png'),
  'el admin de A sube org-assets/<orgA>/logo.png'
);
select ok(
  exists (select 1 from storage.objects where bucket_id = 'org-assets' and name = :org_a || '/logo.png'),
  'el admin de A ve el archivo de su organización'
);
select tests.clear_auth();

-- 5–6 · el admin de B no escribe ni ve el prefijo de A
select tests.authenticate_as(:admin_b);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name) values ('org-assets', %L)$$, :org_a || '/intruso.png'),
  '42501',
  null,
  'el admin de B no puede escribir en org-assets/<orgA>/'
);
select is_empty(
  format($$select name from storage.objects where bucket_id = 'org-assets' and name like %L$$, :org_a || '/%'),
  'el admin de B no ve archivos de A'
);
select tests.clear_auth();

-- 7–8 · imports: el técnico no escribe; el admin (imports.run) sí
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name) values ('imports', %L)$$, :org_a || '/archivo.csv'),
  '42501',
  null,
  'el técnico de A no puede escribir en imports/<orgA>/'
);
select tests.clear_auth();

select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$insert into storage.objects (bucket_id, name) values ('imports', %L)$$, :org_a || '/archivo.csv'),
  'el admin de A (imports.run) puede escribir en imports/<orgA>/'
);
select tests.clear_auth();

-- 9 · anon no ve ningún objeto (existen al menos los dos insertados arriba)
set local role anon;
select is_empty('select id from storage.objects', 'anon ve 0 objetos de Storage');
reset role;

select * from finish();
rollback;
