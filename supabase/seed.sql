-- Datos locales y de CI (pnpm db:reset). Nunca corre en staging ni producción.

-- ---------------------------------------------------------------------------------------------
-- Paso 9 · esquema `tests`: ayudantes para pgTAP y fixtures
-- ---------------------------------------------------------------------------------------------
create schema if not exists tests;
revoke all on schema tests from public, anon;
grant usage on schema tests to authenticated;

-- Crea un usuario de Auth con correo confirmado y la contraseña de demo.
-- El trigger on_auth_user_created crea su fila en public.profiles.
create or replace function tests.create_user(p_id uuid, p_email text, p_full_name text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', lower(p_email),
    extensions.crypt('Mmi-Demo-2026!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', p_full_name), now(), now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), p_id, 'email', p_id::text,
    jsonb_build_object('sub', p_id::text, 'email', lower(p_email)), now(), now(), now()
  );

  return p_id;
end $$;
revoke execute on function tests.create_user(uuid, text, text) from public, anon, authenticated;

-- Actúa como un usuario autenticado hasta el final de la transacción (o hasta tests.clear_auth()).
create or replace function tests.authenticate_as(p_user uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', p_user::text, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
revoke execute on function tests.authenticate_as(uuid) from public, anon, authenticated;

-- Vuelve al rol de la sesión (postgres) y borra los claims.
create or replace function tests.clear_auth() returns void
language plpgsql set search_path = '' as $$
begin
  perform set_config('request.jwt.claims', '', true);
  reset role;
end $$;
revoke execute on function tests.clear_auth() from public, anon;
grant execute on function tests.clear_auth() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Paso 10 · organizaciones y usuarios internos (UUID fijos de §4 Seed data)
-- ---------------------------------------------------------------------------------------------
-- El trigger seed_system_roles crea los 6 roles de sistema de cada organización.
insert into public.organizations (id, name, slug, allow_example_procedures) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Demo Mantenimiento', 'demo-mantenimiento', true),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'Otra Empresa', 'otra-empresa', false);

select tests.create_user('00000000-0000-4000-8000-00000000f001', 'plataforma@mmi.test', 'Superadmin de plataforma');
select tests.create_user('00000000-0000-4000-8000-00000000a001', 'admin@demo.mmi.test', 'Admin Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a002', 'lider@demo.mmi.test', 'Líder Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a003', 'control@demo.mmi.test', 'Control Demo');
select tests.create_user('00000000-0000-4000-8000-00000000a004', 'tecnico1@demo.mmi.test', 'Técnico Uno');
select tests.create_user('00000000-0000-4000-8000-00000000a005', 'tecnico2@demo.mmi.test', 'Técnico Dos');
select tests.create_user('00000000-0000-4000-8000-00000000b001', 'admin@otra.mmi.test', 'Admin Otra Empresa');

-- El superadmin no tiene membresía.
update public.profiles set is_platform_admin = true
where id = '00000000-0000-4000-8000-00000000f001';

with seeded (user_id, organization_id, system_key) as (
  values
    ('00000000-0000-4000-8000-00000000a001'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'admin'),
    ('00000000-0000-4000-8000-00000000a002'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'leader'),
    ('00000000-0000-4000-8000-00000000a003'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'control'),
    ('00000000-0000-4000-8000-00000000a004'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'technician'),
    ('00000000-0000-4000-8000-00000000a005'::uuid, 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'technician'),
    ('00000000-0000-4000-8000-00000000b001'::uuid, 'bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'admin')
),
memberships as (
  insert into public.organization_memberships (organization_id, user_id, status)
  select organization_id, user_id, 'active' from seeded
  returning organization_id, user_id
)
insert into public.user_roles (organization_id, user_id, role_id)
select s.organization_id, s.user_id, r.id
from seeded s
join memberships m on m.organization_id = s.organization_id and m.user_id = s.user_id
join public.roles r on r.organization_id = s.organization_id and r.system_key = s.system_key;

-- ---------------------------------------------------------------------------------------------
-- Paso 20 · clientes, sedes y usuarios del cliente (UUID fijos de §4 Seed data)
-- ---------------------------------------------------------------------------------------------
insert into public.clients (id, organization_id, trade_name, legal_name, id_type, id_number, phone, billing_email) values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Hospital Central', 'Hospital Central S.A.', 'juridica', '3101000001', '2222-0001', 'facturas@hospital.test'),
  ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Planta Industrial Norte', 'Planta Industrial Norte S.A.', 'juridica', '3101000002', '2222-0002', 'facturas@planta.test'),
  ('cccccccc-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000002',
   'Cliente Otra Empresa', 'Cliente Otra Empresa S.A.', 'juridica', '3101000003', '2222-0003', 'facturas@otra.test');

insert into public.client_sites (id, organization_id, client_id, name, province, canton, district, address) values
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000001', 'Edificio principal', 'san_jose', 'San José', 'Carmen', 'Avenida 2, calle 14'),
  ('dddddddd-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
   'cccccccc-0000-4000-8000-000000000002', 'Planta Heredia', 'heredia', 'Heredia', 'Ulloa', 'Zona industrial'),
  ('dddddddd-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000002',
   'cccccccc-0000-4000-8000-000000000003', 'Sede Cartago', 'cartago', 'Cartago', 'Oriental', 'Centro');

select tests.create_user('00000000-0000-4000-8000-00000000c001', 'cliente.jefe@demo.mmi.test', 'Jefe Hospital Central');
select tests.create_user('00000000-0000-4000-8000-00000000c002', 'cliente.resp@demo.mmi.test', 'Responsable Hospital Central');
select tests.create_user('00000000-0000-4000-8000-00000000c003', 'cliente2.jefe@demo.mmi.test', 'Jefe Planta Norte');

-- Como postgres: guard_profile_update solo bloquea al rol authenticated.
update public.profiles set user_type = 'client', client_id = 'cccccccc-0000-4000-8000-000000000001'
where id in ('00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002');
update public.profiles set user_type = 'client', client_id = 'cccccccc-0000-4000-8000-000000000002'
where id = '00000000-0000-4000-8000-00000000c003';

with seeded (user_id, system_key) as (
  values
    ('00000000-0000-4000-8000-00000000c001'::uuid, 'client_manager'),
    ('00000000-0000-4000-8000-00000000c002'::uuid, 'client_responsible'),
    ('00000000-0000-4000-8000-00000000c003'::uuid, 'client_manager')
),
memberships as (
  insert into public.organization_memberships (organization_id, user_id, status)
  select 'aaaaaaaa-0000-4000-8000-000000000001', user_id, 'active' from seeded
  returning organization_id, user_id
)
insert into public.user_roles (organization_id, user_id, role_id)
select m.organization_id, s.user_id, r.id
from seeded s
join memberships m on m.user_id = s.user_id
join public.roles r on r.organization_id = m.organization_id and r.system_key = s.system_key;

-- ---------------------------------------------------------------------------------------------
-- Paso 23 · puntos de control del transformador, equipos y datos de placa (UUID fijos de §4 Seed data)
-- ---------------------------------------------------------------------------------------------
-- Los 5 tipos de equipo de cada organización los crea el trigger seed_equipment_types.
with cp (name, data_type, unit, min_value, max_value, options, is_nameplate) as (
  values
    ('Tensión primaria', 'number'::public.control_data_type, 'kV', null::numeric, null::numeric, null::jsonb, false),
    ('Resistencia de aislamiento', 'number', 'MΩ', 1000, null, null, false),
    ('Temperatura de aceite', 'number', '°C', null, 90, null, false),
    ('Nivel de aceite', 'option', null, null, null, '["Normal", "Bajo", "Alto"]'::jsonb, false),
    ('Potencia nominal', 'number', 'kVA', null, null, null, true),
    ('Tensión secundaria', 'number', 'V', null, null, null, true)
),
inserted as (
  insert into public.control_points (organization_id, name, data_type, unit, min_value, max_value, options)
  select 'aaaaaaaa-0000-4000-8000-000000000001', name, data_type, unit, min_value, max_value, options from cp
  returning id, organization_id, name
)
insert into public.equipment_type_control_points (organization_id, equipment_type_id, control_point_id, is_nameplate)
select i.organization_id, t.id, i.id, cp.is_nameplate
from inserted i
join cp on cp.name = i.name
join public.equipment_types t on t.organization_id = i.organization_id and t.code = 'transformer';

insert into public.equipment (id, organization_id, client_id, site_id, equipment_type_id, internal_code, location_detail,
                              brand, model, serial_number, last_maintenance_on, preventive_frequency_days)
select x.id::uuid, x.org::uuid, x.client::uuid, x.site::uuid, t.id, x.code, x.location, x.brand, x.model, x.serial,
       current_date - 30, 180
from (values
  ('eeeeeeee-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'dddddddd-0000-4000-8000-000000000001', 'transformer', 'TR-001', 'Subestación principal', 'ABB', 'TRP-500', 'ABB-0001'),
  ('eeeeeeee-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'dddddddd-0000-4000-8000-000000000001', 'transformer', 'TR-002', 'Torre de emergencias', 'Siemens', 'GEAFOL-400', 'SIE-0002'),
  ('eeeeeeee-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'dddddddd-0000-4000-8000-000000000001', 'transformer', 'TR-003', 'Edificio de consulta externa', 'ABB', 'TRP-300', 'ABB-0003'),
  ('eeeeeeee-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000002',
   'dddddddd-0000-4000-8000-000000000002', 'ups', 'UPS-001', 'Cuarto de control', 'Eaton', '93PM-50', 'EAT-0004'),
  ('eeeeeeee-0000-4000-8000-000000000005', 'bbbbbbbb-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000003',
   'dddddddd-0000-4000-8000-000000000003', 'transformer', 'TR-B-001', 'Patio de transformadores', 'WEG', 'TPS-250', 'WEG-0005')
) as x (id, org, client, site, type_code, code, location, brand, model, serial)
join public.equipment_types t on t.organization_id = x.org::uuid and t.code = x.type_code;

-- Datos de placa del equipo 1 (TR-001)
insert into public.equipment_attributes (organization_id, equipment_id, control_point_id, value)
select cp.organization_id, 'eeeeeeee-0000-4000-8000-000000000001', cp.id, v.value
from (values ('Potencia nominal', '500'), ('Tensión secundaria', '480')) as v (name, value)
join public.control_points cp
  on cp.organization_id = 'aaaaaaaa-0000-4000-8000-000000000001' and cp.name = v.name;

-- ---------------------------------------------------------------------------------------------
-- Paso 28 · plantilla activa "Transformador – preventivo" v1 (org A), un paso por punto de medición
-- ---------------------------------------------------------------------------------------------
-- Nace en 'draft' (guard_template_status), recibe sus pasos y luego pasa a 'active'.
with tpl as (
  insert into public.maintenance_templates (organization_id, equipment_type_id, name)
  select t.organization_id, t.id, 'Transformador – preventivo'
  from public.equipment_types t
  where t.organization_id = 'aaaaaaaa-0000-4000-8000-000000000001' and t.code = 'transformer'
  returning id, organization_id
)
insert into public.maintenance_template_steps
  (organization_id, template_id, position, control_point_id, instruction, requires_photo)
select tpl.organization_id, tpl.id, s.position, cp.id, s.instruction, s.requires_photo
from tpl
cross join (values
  (1, 'Tensión primaria', 'Mida la tensión primaria en el lado de alta.', false),
  (2, 'Resistencia de aislamiento', 'Mida la resistencia de aislamiento con megóhmetro y fotografíe la lectura.', true),
  (3, 'Temperatura de aceite', 'Registre la temperatura del aceite en el termómetro del tanque.', false),
  (4, 'Nivel de aceite', 'Revise el nivel de aceite en el indicador.', false)
) as s (position, point_name, instruction, requires_photo)
join public.control_points cp on cp.organization_id = tpl.organization_id and cp.name = s.point_name;

update public.maintenance_templates set status = 'active'
where organization_id = 'aaaaaaaa-0000-4000-8000-000000000001' and name = 'Transformador – preventivo';

-- ---------------------------------------------------------------------------------------------
-- Paso 30 · procedimiento de seguridad de ejemplo "EJEMPLO – NO APROBADO · Transformador" (org A y org B)
-- ---------------------------------------------------------------------------------------------
-- Como postgres: la versión nace en 'draft', recibe sus pasos (guard_safety_steps) y luego se marca
-- aprobada con approved_by / approved_at directos. Org B tiene allow_example_procedures = false: su copia
-- está aprobada pero usable_safety_version nunca la devuelve.
with orgs (org_id) as (
  values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid), ('bbbbbbbb-0000-4000-8000-000000000002'::uuid)
),
procs as (
  insert into public.safety_procedure_templates (organization_id, equipment_type_id, maintenance_kind, name)
  select o.org_id, t.id, 'any', 'EJEMPLO – NO APROBADO · Transformador'
  from orgs o join public.equipment_types t on t.organization_id = o.org_id and t.code = 'transformer'
  returning id, organization_id
),
versions as (
  insert into public.safety_procedure_versions (organization_id, template_id, version, is_example, declared_risks)
  select p.organization_id, p.id, 1, true, '{electrical_energy, residual_energy}'
  from procs p
  returning id, organization_id
)
insert into public.safety_procedure_steps
  (organization_id, version_id, position, kind, instruction, requires_evidence, is_critical, response_type)
select v.organization_id, v.id, s.position, s.kind::public.safety_step_kind, s.instruction, s.evidence, s.critical,
       s.response::public.safety_response_type
from versions v
cross join (values
  (1, 'risk_assessment', 'Evalúe los riesgos del sitio y confirme que el área está delimitada.', false, false, 'confirm'),
  (2, 'loto', 'Aplique bloqueo y etiquetado (LOTO) en todas las fuentes de energía y fotografíe los candados.', true, true, 'photo'),
  (3, 'verification', 'Verifique ausencia de tensión con un detector probado antes y después de la medición.', false, true, 'yes_no'),
  (4, 'ppe', 'Confirme el uso del equipo de protección personal para riesgo eléctrico.', false, false, 'confirm')
) as s (position, kind, instruction, evidence, critical, response);

update public.safety_procedure_versions v
set status = 'approved',
    approved_by = case v.organization_id
      when 'aaaaaaaa-0000-4000-8000-000000000001' then '00000000-0000-4000-8000-00000000a001'::uuid
      else '00000000-0000-4000-8000-00000000b001'::uuid end,
    approved_at = now()
from public.safety_procedure_templates t
where t.id = v.template_id and t.name = 'EJEMPLO – NO APROBADO · Transformador';

-- ---------------------------------------------------------------------------------------------
-- Paso 64 · datos de demo para analítica (org A): preventiva aceptada de TR-002 con resultados de checklist,
-- un repuesto usado (DEMO-ACEITE-1L) y una calificación del cliente
-- ---------------------------------------------------------------------------------------------
-- Como postgres, en un solo bloque: la orden nace 'accepted' (validate_transition solo vigila los UPDATE) con
-- mmi.system_transition activo, su snapshot de checklist sale de la plantilla activa y los resultados los registra
-- técnico 1 (compute_out_of_range marca la resistencia de aislamiento por debajo del mínimo). La orden no lleva
-- asignaciones: las pruebas de RLS esperan que los técnicos sembrados no vean órdenes ni equipos. La calificación exige
-- que la inserte el usuario del cliente (guard_rating), por eso se toma su identidad solo para ese insert.
do $$
declare
  v_org constant uuid := 'aaaaaaaa-0000-4000-8000-000000000001';
  v_tech constant uuid := '00000000-0000-4000-8000-00000000a004';
  v_order uuid;
  v_woe uuid;
  v_template uuid;
  v_part uuid;
begin
  perform set_config('mmi.system_transition', 'on', true);

  select t.id into v_template from public.maintenance_templates t
  where t.organization_id = v_org and t.name = 'Transformador – preventivo' and t.status = 'active';

  insert into public.work_orders (organization_id, number, kind, client_id, site_id, priority, safety_version_id,
                                  scheduled_at, started_at, finished_at, status, general_notes)
  values (v_org, private.next_number(v_org, 'work_order', 'OT'), 'preventive',
          'cccccccc-0000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000001', 'medium',
          (select v.id from public.safety_procedure_versions v
           join public.safety_procedure_templates st on st.id = v.template_id
           where v.organization_id = v_org and st.name = 'EJEMPLO – NO APROBADO · Transformador'),
          now() - interval '10 days', now() - interval '10 days', now() - interval '10 days' + interval '3 hours',
          'accepted', 'Mantenimiento preventivo de demostración.')
  returning id into v_order;

  insert into public.work_order_equipment (organization_id, work_order_id, equipment_id,
                                           maintenance_template_version_id, status)
  values (v_org, v_order, 'eeeeeeee-0000-4000-8000-000000000002', v_template, 'done')
  returning id into v_woe;

  insert into public.work_order_checklist_steps
    (organization_id, work_order_id, work_order_equipment_id, position, control_point_id, cp_name, cp_data_type,
     cp_unit, cp_min, cp_max, cp_options, instruction, is_required, requires_photo)
  select v_org, v_order, v_woe, s.position, cp.id, cp.name, cp.data_type, cp.unit, cp.min_value, cp.max_value,
         cp.options, s.instruction, s.is_required, s.requires_photo
  from public.maintenance_template_steps s
  join public.control_points cp on cp.organization_id = s.organization_id and cp.id = s.control_point_id
  where s.template_id = v_template and s.is_active;

  insert into public.work_order_results (organization_id, work_order_id, step_id, value_number, value_text,
                                         recorded_by, recorded_at)
  select v_org, v_order, st.id, r.value_number, r.value_text, v_tech, now() - interval '10 days' + interval '1 hour'
  from (values
    ('Tensión primaria', 13.2::numeric, null::text),
    ('Resistencia de aislamiento', 850, null),
    ('Temperatura de aceite', 72, null),
    ('Nivel de aceite', null, 'Normal')
  ) as r (cp_name, value_number, value_text)
  join public.work_order_checklist_steps st on st.work_order_id = v_order and st.cp_name = r.cp_name;

  insert into public.parts (organization_id, code, name, unit, sale_price, currency)
  values (v_org, 'DEMO-ACEITE-1L', 'Aceite dieléctrico (litro)', 'litro', 12000, 'CRC')
  returning id into v_part;
  insert into public.part_costs (organization_id, part_id, unit_cost) values (v_org, v_part, 7500);
  insert into public.work_order_parts (organization_id, work_order_id, part_id, quantity, unit_price_at_time, currency)
  values (v_org, v_order, v_part, 2, 0, 'CRC');

  perform set_config('mmi.system_transition', 'off', true);

  perform tests.authenticate_as('00000000-0000-4000-8000-00000000c001');
  insert into public.service_ratings (organization_id, work_order_id, score, comment)
  values (v_org, v_order, 5, 'Trabajo puntual y ordenado.');
  perform tests.clear_auth();
end $$;
