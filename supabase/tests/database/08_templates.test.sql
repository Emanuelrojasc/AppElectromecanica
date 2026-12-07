-- Paso 28 · migración "templates": versiones inmutables al publicarse, publish_template y aislamiento.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''

-- La plantilla sembrada y sus pasos, tomados como postgres (sin RLS).
create temporary table v1 on commit drop as
  select id, family_id, equipment_type_id from public.maintenance_templates
  where organization_id = :org_a and name = 'Transformador – preventivo' and version = 1;
create temporary table published (label text primary key, id uuid) on commit drop;
grant all on v1, published to authenticated;

-- 1 · la semilla es una plantilla activa v1 con un paso por punto de medición
select results_eq(
  'select status::text, (select count(*) from public.maintenance_template_steps s where s.template_id = t.id)
   from public.maintenance_templates t where t.id = (select id from v1)',
  $$values ('active', 4::bigint)$$,
  'la semilla deja "Transformador – preventivo" v1 activa con 4 pasos'
);

-- 2 · el admin de B no ve plantillas de A
select tests.authenticate_as(:admin_b);
select is_empty(
  format('select id from public.maintenance_templates where organization_id = %L', :org_a),
  'el admin de B ve 0 plantillas de A'
);
select tests.clear_auth();

-- 3–4 · el técnico ve el catálogo (P2) pero no puede crear plantillas
select tests.authenticate_as(:tech1);
select set_eq(
  format('select id from public.maintenance_templates where organization_id = %L', :org_a),
  'select id from v1',
  'el técnico ve las plantillas de su organización'
);
select throws_ok(
  format($$insert into public.maintenance_templates (organization_id, equipment_type_id, name)
           select %L, equipment_type_id, 'Intrusa' from v1$$, :org_a),
  '42501',
  null,
  'el técnico que inserta una plantilla → 42501'
);
select tests.clear_auth();

-- 5–7 · la versión activa no se toca: pasos y datos de la plantilla → MM010
select tests.authenticate_as(:leader_a);
select throws_ok(
  $$update public.maintenance_template_steps set instruction = 'Cambiada'
    where template_id = (select id from v1) and position = 1$$,
  'MM010',
  null,
  'actualizar un paso de una plantilla activa → MM010'
);
select throws_ok(
  $$insert into public.maintenance_template_steps (organization_id, template_id, position, control_point_id, instruction)
    select s.organization_id, s.template_id, 99, s.control_point_id, 'Paso extra'
    from public.maintenance_template_steps s where s.template_id = (select id from v1) limit 1$$,
  'MM010',
  null,
  'agregar un paso a una plantilla activa → MM010'
);
select throws_ok(
  $$update public.maintenance_templates set name = 'Renombrada' where id = (select id from v1)$$,
  'MM010',
  null,
  'renombrar una plantilla activa → MM010'
);

-- 8–11 · publish_template sobre la activa crea un borrador v2 con copia de los pasos; la v1 sigue igual
insert into published select 'v2', public.publish_template((select id from v1));
select results_eq(
  'select status::text, version, family_id from public.maintenance_templates where id = (select id from published where label = ''v2'')',
  'select ''draft''::text, 2, family_id from v1',
  'publish_template sobre la activa devuelve un borrador v2 de la misma familia'
);
select set_eq(
  'select position, control_point_id, instruction, is_required, requires_photo
   from public.maintenance_template_steps where template_id = (select id from published where label = ''v2'')',
  'select position, control_point_id, instruction, is_required, requires_photo
   from public.maintenance_template_steps where template_id = (select id from v1)',
  'el borrador v2 tiene una copia exacta de los pasos de la v1'
);
select is(
  (select status::text from public.maintenance_templates where id = (select id from v1)),
  'active',
  'la v1 sigue activa mientras la v2 es borrador'
);
select lives_ok(
  $$update public.maintenance_template_steps set instruction = 'Mida la tensión primaria con el equipo desenergizado.'
    where template_id = (select id from published where label = 'v2') and position = 1$$,
  'los pasos del borrador v2 sí se pueden editar'
);

-- 12–14 · publicar el borrador lo activa y retira la v1; solo una activa por familia
select is(
  public.publish_template((select id from published where label = 'v2')),
  (select id from published where label = 'v2'),
  'publish_template sobre el borrador devuelve su propio id'
);
select results_eq(
  'select (select status::text from public.maintenance_templates where id = (select id from published where label = ''v2'')),
          (select status::text from public.maintenance_templates where id = (select id from v1))',
  $$values ('active', 'retired')$$,
  'la v2 queda activa y la v1 retirada'
);
select is(
  (select count(*) from public.maintenance_templates
   where family_id = (select family_id from v1) and status = 'active'),
  1::bigint,
  'la familia tiene exactamente una versión activa'
);

-- 15 · nada vuelve a borrador
select throws_ok(
  $$update public.maintenance_templates set status = 'draft' where id = (select id from v1)$$,
  'MM010',
  null,
  'una versión retirada no vuelve a borrador → MM010'
);
select tests.clear_auth();

-- 16 · el técnico no puede publicar (sin templates.edit) → MM012
select tests.authenticate_as(:tech1);
select throws_ok(
  $$select public.publish_template((select id from published where label = 'v2'))$$,
  'MM012',
  null,
  'el técnico que publica una plantilla → MM012'
);
select tests.clear_auth();

select * from finish();
rollback;
