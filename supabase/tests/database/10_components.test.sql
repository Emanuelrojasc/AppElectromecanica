-- Paso 32 · migración "components": reemplazo con historial, visibilidad P3 por cliente, MM012 para el
-- técnico, aislamiento entre organizaciones y vida útil > 0.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set control_a '\'00000000-0000-4000-8000-00000000a003\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set eq1 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- 1 · admin A crea un componente en el equipo 1
select tests.authenticate_as(:admin_a);
select lives_ok(
  format($$with c as (
             insert into public.equipment_components
               (organization_id, equipment_id, name, installed_on, expected_life_years, life_source, life_reference_date)
             values (%L, %L, 'Aceite dieléctrico', '2020-01-15', 10, 'manufacturer', '2020-01-15')
             returning id)
           insert into ids select 'component', id from c$$, :org_a, :eq1),
  'el admin de A crea un componente en el equipo 1'
);

-- 2–5 · replace_component: una fila de historial, cycle + 1, fechas y quién reemplazó
select lives_ok(
  $$insert into ids select 'replacement',
      public.replace_component((select id from ids where label = 'component'), '2026-11-30', 'Aceite degradado', null)$$,
  'el admin de A reemplaza el componente'
);
select results_eq(
  $$select count(*) from public.component_replacements where component_id = (select id from ids where label = 'component')$$,
  $$values (1::bigint)$$,
  'el reemplazo inserta exactamente una fila en component_replacements'
);
select results_eq(
  $$select cycle, life_reference_date, replaced_at from public.equipment_components
    where id = (select id from ids where label = 'component')$$,
  $$values (2, '2026-11-30'::date, '2026-11-30'::date)$$,
  'cycle sube a 2 y life_reference_date y replaced_at quedan en la fecha del reemplazo'
);
select results_eq(
  $$select replaced_by, reason from public.component_replacements where id = (select id from ids where label = 'replacement')$$,
  format($$values (%L::uuid, 'Aceite degradado')$$, :admin_a),
  'el historial guarda quién reemplazó y el motivo'
);

-- 6 · vida útil = 0 → 23514
select throws_ok(
  format($$insert into public.equipment_components (organization_id, equipment_id, name, expected_life_years)
           values (%L, %L, 'Vida cero', 0)$$, :org_a, :eq1),
  '23514', null,
  'expected_life_years = 0 viola el check (23514)'
);

-- 7–8 · component_templates: admin con templates.edit inserta; control sin templates.edit no
select lives_ok(
  format($$insert into public.component_templates (organization_id, equipment_type_id, name, default_life_years)
           select %L, t.id, 'Radiadores', 20 from public.equipment_types t
           where t.organization_id = %L and t.code = 'transformer'$$, :org_a, :org_a),
  'el admin de A crea una plantilla de componente'
);
select tests.clear_auth();
select tests.authenticate_as(:control_a);
select throws_ok(
  format($$insert into public.component_templates (organization_id, equipment_type_id, name, default_life_years)
           select %L, t.id, 'No permitido', 5 from public.equipment_types t
           where t.organization_id = %L and t.code = 'transformer'$$, :org_a, :org_a),
  '42501', null,
  'control (sin templates.edit) no crea plantillas de componente'
);

-- 9 · control (equipment.view) ve el componente
select isnt_empty(
  $$select id from public.equipment_components where id = (select id from ids where label = 'component')$$,
  'control (equipment.view) ve el componente'
);
select tests.clear_auth();

-- 10–13 · P3: el jefe del cliente 1 ve el componente y su historial; el del cliente 2, 0 filas
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  format($$select id from public.equipment_components
           where equipment_id = %L and id = (select id from ids where label = 'component')$$, :eq1),
  'cliente.jefe ve los componentes del equipo 1 (P3)'
);
select isnt_empty(
  $$select id from public.component_replacements where component_id = (select id from ids where label = 'component')$$,
  'cliente.jefe ve el historial de reemplazos del equipo 1'
);
select throws_ok(
  format($$insert into public.equipment_components (organization_id, equipment_id, name) values (%L, %L, 'Del cliente')$$,
         :org_a, :eq1),
  '42501', null,
  'el usuario del cliente no crea componentes'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  format($$select id from public.equipment_components where equipment_id = %L$$, :eq1),
  'cliente2.jefe obtiene 0 filas de componentes del equipo 1'
);
select tests.clear_auth();

-- 14–15 · técnico 1: 0 filas y replace_component → MM012
select tests.authenticate_as(:tech1);
select is_empty(
  $$select id from public.equipment_components$$,
  'el técnico 1 ve 0 componentes'
);
select throws_ok(
  $$select public.replace_component((select id from ids where label = 'component'), current_date, 'Prueba', null)$$,
  'MM012', null,
  'el técnico 1 llama replace_component → MM012'
);
select tests.clear_auth();

-- 16–17 · el admin de B: 0 componentes de A y replace_component → P0002 (invisible, nunca 403)
select tests.authenticate_as(:admin_b);
select is_empty(
  format($$select id from public.equipment_components where organization_id = %L$$, :org_a),
  'el admin de B ve 0 componentes de A'
);
select throws_ok(
  $$select public.replace_component((select id from ids where label = 'component'), current_date, 'Prueba', null)$$,
  'P0002', null,
  'el admin de B llama replace_component sobre un componente de A → P0002'
);
select tests.clear_auth();

select * from finish();
rollback;
