-- Paso 45 · migración "photos": registro de fotos, política GPS, ruta de Storage, aislamiento, fotos requeridas
-- para completar la orden y visibilidad del cliente.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

\set org_a '\'aaaaaaaa-0000-4000-8000-000000000001\''
\set leader_a '\'00000000-0000-4000-8000-00000000a002\''
\set tech1 '\'00000000-0000-4000-8000-00000000a004\''
\set tech2 '\'00000000-0000-4000-8000-00000000a005\''
\set client1_mgr '\'00000000-0000-4000-8000-00000000c001\''
\set client2_mgr '\'00000000-0000-4000-8000-00000000c003\''
\set client_1 '\'cccccccc-0000-4000-8000-000000000001\''
\set site_1 '\'dddddddd-0000-4000-8000-000000000001\''
\set tr001 '\'eeeeeeee-0000-4000-8000-000000000001\''

create temporary table ids (label text primary key, id uuid) on commit drop;
grant all on ids to authenticated;

-- Datos: líder A crea una preventiva de TR-001 (plantilla activa, con un paso requires_photo) con el técnico 1
-- como líder; el técnico responde la seguridad, inicia y registra todos los resultados.
select tests.authenticate_as(:leader_a);
insert into ids select 'order', public.create_work_order(jsonb_build_object(
  'kind', 'preventive', 'client_id', :client_1, 'site_id', :site_1, 'equipment_ids', jsonb_build_array(:tr001),
  'template_ids', jsonb_build_object(:tr001, (
    select t.id from public.maintenance_templates t
    where t.organization_id = :org_a and t.name = 'Transformador – preventivo' and t.status = 'active')),
  'assignments', jsonb_build_array(jsonb_build_object('user_id', :tech1, 'is_lead', true))));
select tests.clear_auth();

select tests.authenticate_as(:tech1);
insert into public.work_order_safety_results (organization_id, work_order_id, safety_step_id, response)
select s.organization_id, s.work_order_id, s.id, 'confirmado' from public.work_order_safety_steps s
where s.work_order_id = (select id from ids where label = 'order');
update public.work_orders set status = 'in_progress' where id = (select id from ids where label = 'order');
insert into public.work_order_results (organization_id, work_order_id, step_id, value_number, value_text)
select s.organization_id, s.work_order_id, s.id,
       case when s.cp_data_type = 'number' then 1500 end,
       case when s.cp_data_type = 'option' then (s.cp_options ->> 0)
            when s.cp_data_type = 'text' then 'OK' end
from public.work_order_checklist_steps s where s.work_order_id = (select id from ids where label = 'order');
select tests.clear_auth();
insert into ids select 'step', s.id from public.work_order_checklist_steps s
where s.work_order_id = (select id from ids where label = 'order') and s.requires_photo limit 1;

-- 1 · técnico 1 registra una foto con GPS válido
select tests.authenticate_as(:tech1);
select lives_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, storage_path, moment, latitude, longitude, accuracy_m, gps_status)
           values (%L, %L, %L, 'before', 9.928100, -84.090700, 20, 'ok')$$,
         :org_a, (select id from ids where label = 'order'),
         :org_a || '/' || (select id from ids where label = 'order') || '/antes-1.jpg'),
  'técnico 1 registra una foto gps_status = ok con coordenadas y accuracy_m = 20'
);
select tests.clear_auth();

-- 2–3 · política GPS
update public.organizations set gps_policy = 'required' where id = :org_a;
select tests.authenticate_as(:tech1);
select throws_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, storage_path, moment, gps_status)
           values (%L, %L, %L, 'during', 'denied')$$,
         :org_a, (select id from ids where label = 'order'),
         :org_a || '/' || (select id from ids where label = 'order') || '/denegada-1.jpg'),
  'MM005', null,
  'con gps_policy = required una foto denied → MM005'
);
select tests.clear_auth();
update public.organizations set gps_policy = 'optional' where id = :org_a;
select tests.authenticate_as(:tech1);
select lives_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, storage_path, moment, gps_status)
           values (%L, %L, %L, 'during', 'denied')$$,
         :org_a, (select id from ids where label = 'order'),
         :org_a || '/' || (select id from ids where label = 'order') || '/denegada-2.jpg'),
  'con gps_policy = optional una foto denied se acepta'
);

-- 4 · la ruta debe empezar con {org}/{order}/
select throws_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, storage_path, moment, gps_status)
           values (%L, %L, 'otra-ruta/foto.jpg', 'during', 'unavailable')$$,
         :org_a, (select id from ids where label = 'order')),
  '23514', null,
  'un storage_path que no empieza con {org}/{order}/ → 23514'
);
select tests.clear_auth();

-- 5 · técnico 2 (no asignado) no registra fotos
select tests.authenticate_as(:tech2);
select throws_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, storage_path, moment, gps_status)
           values (%L, %L, %L, 'during', 'unavailable')$$,
         :org_a, (select id from ids where label = 'order'),
         :org_a || '/' || (select id from ids where label = 'order') || '/ajena.jpg'),
  '42501', null,
  'técnico 2 (no asignado) → 42501'
);
select tests.clear_auth();

-- 6–7 · completar exige una foto por cada paso requires_photo
select tests.authenticate_as(:tech1);
select throws_ok(
  $$update public.work_orders set status = 'completed' where id = (select id from ids where label = 'order')$$,
  'MM002', null,
  'completar con un paso requires_photo sin foto → MM002'
);
select lives_ok(
  format($$insert into public.work_order_photos (organization_id, work_order_id, step_id, storage_path, moment, gps_status)
           values (%L, %L, %L, %L, 'during', 'unavailable')$$,
         :org_a, (select id from ids where label = 'order'), (select id from ids where label = 'step'),
         :org_a || '/' || (select id from ids where label = 'order') || '/lectura.jpg'),
  'técnico 1 registra la foto del paso requires_photo'
);
select lives_ok(
  $$update public.work_orders set status = 'completed' where id = (select id from ids where label = 'order')$$,
  'con la foto del paso, completar funciona'
);

-- 9–11 · Storage 'order-photos': solo el técnico asignado escribe en {org}/{order}/
select lives_ok(
  format($$insert into storage.objects (bucket_id, name) values ('order-photos', %L)$$,
         :org_a || '/' || (select id from ids where label = 'order') || '/objeto.jpg'),
  'técnico 1 sube un objeto a order-photos/{org}/{order}/'
);
select tests.clear_auth();
select tests.authenticate_as(:tech2);
select throws_ok(
  format($$insert into storage.objects (bucket_id, name) values ('order-photos', %L)$$,
         :org_a || '/' || (select id from ids where label = 'order') || '/ajeno.jpg'),
  '42501', null,
  'técnico 2 no sube objetos a la carpeta de una orden ajena'
);
select is_empty(
  $$select 1 from public.work_order_photos where work_order_id = (select id from ids where label = 'order')$$,
  'técnico 2 no ve las fotos de la orden'
);
select tests.clear_auth();

-- 12–15 · lectura: líder, cliente dueño, otro cliente
select tests.authenticate_as(:leader_a);
select isnt_empty(
  $$select 1 from public.work_order_photos where work_order_id = (select id from ids where label = 'order')$$,
  'el líder A (orders.view_all) ve las fotos'
);
select tests.clear_auth();
select tests.authenticate_as(:client1_mgr);
select isnt_empty(
  $$select 1 from public.work_order_photos where work_order_id = (select id from ids where label = 'order')$$,
  'cliente.jefe ve las fotos de la orden de su cliente'
);
select isnt_empty(
  $$select 1 from storage.objects where bucket_id = 'order-photos'
    and name like '%' || (select id from ids where label = 'order')::text || '/objeto.jpg'$$,
  'cliente.jefe puede leer el objeto de Storage de su orden'
);
select tests.clear_auth();
select tests.authenticate_as(:client2_mgr);
select is_empty(
  $$select 1 from public.work_order_photos where work_order_id = (select id from ids where label = 'order')$$,
  'cliente2.jefe no ve las fotos de esa orden'
);
select tests.clear_auth();

select * from finish();
rollback;
