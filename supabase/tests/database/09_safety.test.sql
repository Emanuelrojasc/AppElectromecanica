-- Paso 30 · migración "safety": ejemplos no usables sin permiso de la organización, aprobación con
-- safety.approve, versiones aprobadas inmutables y aislamiento.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set org_b '\'bbbbbbbb-0000-4000-8000-000000000002\''
\set admin_a '\'00000000-0000-4000-8000-00000000a001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set admin_b '\'00000000-0000-4000-8000-00000000b001\''

-- Referencias tomadas como postgres (sin RLS).
create temporary table ref on commit drop as
  select v.organization_id, v.id as version_id, v.template_id,
         (select t.id from public.equipment_types t
          where t.organization_id = v.organization_id and t.code = 'transformer') as transformer_id,
         (select t.id from public.equipment_types t
          where t.organization_id = v.organization_id and t.code = 'ups') as ups_id
  from public.safety_procedure_versions v
  join public.safety_procedure_templates p on p.id = v.template_id
  where p.name = 'EJEMPLO – NO APROBADO · Transformador';
create temporary table drafts (label text primary key, id uuid) on commit drop;
grant all on ref, drafts to authenticated;

-- 1 · la semilla: un ejemplo aprobado por organización, con 4 pasos y 2 críticos
select results_eq(
  format($$select v.status::text, v.is_example, v.approved_by,
                  (select count(*) from public.safety_procedure_steps s where s.version_id = v.id),
                  (select count(*) from public.safety_procedure_steps s where s.version_id = v.id and s.is_critical)
           from public.safety_procedure_versions v where v.id = (select version_id from ref where organization_id = %L)$$, :org_a),
  format($$values ('approved', true, %L::uuid, 4::bigint, 2::bigint)$$, :admin_a),
  'la org A tiene el ejemplo aprobado por su admin, con 4 pasos y 2 críticos'
);

-- 2–4 · usable_safety_version: org A (permite ejemplos) recibe el ejemplo; org B y un tipo sin procedimiento, null
select tests.authenticate_as(:admin_a);
select is(
  public.usable_safety_version(:org_a, (select transformer_id from ref where organization_id = :org_a), 'preventive'),
  (select version_id from ref where organization_id = :org_a),
  'org A con allow_example_procedures = true recibe la versión de ejemplo aprobada'
);
select is(
  public.usable_safety_version(:org_a, (select ups_id from ref where organization_id = :org_a), 'preventive'),
  null,
  'un tipo de equipo sin procedimiento aprobado → null'
);
select tests.clear_auth();
select tests.authenticate_as(:admin_b);
select is(
  public.usable_safety_version(:org_b, (select transformer_id from ref where organization_id = :org_b), 'corrective'),
  null,
  'org B (allow_example_procedures = false) no puede usar su ejemplo aprobado → null'
);

-- 5 · el admin de B no ve procedimientos de A
select is_empty(
  format('select id from public.safety_procedure_templates where organization_id = %L', :org_a),
  'el admin de B ve 0 procedimientos de A'
);
select tests.clear_auth();

-- 6 · el técnico no crea procedimientos
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into public.safety_procedure_templates (organization_id, name) values (%L, 'Intruso')$$, :org_a),
  '42501',
  null,
  'el técnico que crea un procedimiento → 42501'
);
select tests.clear_auth();

-- 7–10 · el líder redacta una versión 2 (borrador) pero no puede aprobarla
select tests.authenticate_as(:leader_a);
with v as (
  insert into public.safety_procedure_versions (organization_id, template_id, version, declared_risks)
  select organization_id, template_id, 2, '{electrical_energy}' from ref where organization_id = :org_a
  returning id
)
insert into drafts select 'v2', id from v;
select lives_ok(
  $$insert into public.safety_procedure_steps (organization_id, version_id, position, kind, instruction, is_critical)
    select organization_id, (select id from drafts where label = 'v2'), 1, 'loto', 'Bloquee y etiquete el interruptor principal.', true
    from ref where organization_id = 'aaaaaaaa-0000-4000-8000-000000000001'$$,
  'el líder agrega pasos al borrador'
);
select throws_ok(
  $$select public.approve_safety_version((select id from drafts where label = 'v2'))$$,
  'MM012',
  null,
  'el líder que llama approve_safety_version → MM012'
);
select throws_ok(
  format($$update public.safety_procedure_versions set status = 'approved', approved_by = %L, approved_at = now()
           where id = (select id from drafts where label = 'v2')$$, :leader_a),
  'MM012',
  null,
  'el líder tampoco puede aprobar con un UPDATE directo → MM012'
);
select throws_ok(
  format($$insert into public.safety_procedure_versions (organization_id, template_id, version, status, approved_by, approved_at)
           select organization_id, template_id, 3, 'approved', %L, now() from ref where organization_id = %L$$, :leader_a, :org_a),
  'MM010',
  null,
  'una versión no puede nacer aprobada → MM010'
);
select tests.clear_auth();

-- 11–13 · el admin aprueba la v2: queda aprobada por él y la v1 se retira; ahora es la usable
select tests.authenticate_as(:admin_a);
select is(
  public.approve_safety_version((select id from drafts where label = 'v2')),
  (select id from drafts where label = 'v2'),
  'el admin aprueba el borrador v2'
);
select results_eq(
  format($$select (select status::text from public.safety_procedure_versions where id = (select id from drafts where label = 'v2')),
                  (select approved_by from public.safety_procedure_versions where id = (select id from drafts where label = 'v2')),
                  (select status::text from public.safety_procedure_versions where id = (select version_id from ref where organization_id = %L))$$, :org_a),
  format($$values ('approved', %L::uuid, 'retired')$$, :admin_a),
  'la v2 queda aprobada por el admin y la v1 retirada'
);
select is(
  public.usable_safety_version(:org_a, (select transformer_id from ref where organization_id = :org_a), 'preventive'),
  (select id from drafts where label = 'v2'),
  'usable_safety_version devuelve la versión recién aprobada'
);

-- 14–16 · una versión aprobada no cambia: pasos, riesgos ni vuelta a borrador
select throws_ok(
  $$update public.safety_procedure_steps set instruction = 'Cambiada' where version_id = (select id from drafts where label = 'v2')$$,
  'MM010',
  null,
  'actualizar un paso de una versión aprobada → MM010'
);
select throws_ok(
  $$update public.safety_procedure_versions set declared_risks = '{height}' where id = (select id from drafts where label = 'v2')$$,
  'MM010',
  null,
  'cambiar los riesgos de una versión aprobada → MM010'
);
select throws_ok(
  $$update public.safety_procedure_versions set status = 'draft' where id = (select id from drafts where label = 'v2')$$,
  'MM010',
  null,
  'una versión aprobada no vuelve a borrador → MM010'
);
select tests.clear_auth();

-- 17 · check de la tabla: aprobada sin approved_by → 23514 (también como postgres)
select throws_ok(
  format($$insert into public.safety_procedure_versions (organization_id, template_id, version, status)
           select organization_id, template_id, 9, 'approved' from ref where organization_id = %L$$, :org_a),
  '23514',
  null,
  'una versión aprobada sin approved_by → 23514'
);

select * from finish();
rollback;
