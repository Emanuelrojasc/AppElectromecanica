-- §4.15 · paso 64 · migración "analytics" (vistas con security_invoker, columnas en español) -----------------------
-- Seis vistas para dashboards, exportaciones y Power BI. security_invoker: cada tabla base pasa por la RLS de quien
-- lee, y el where exige además analytics.export. Los valores de enumeraciones se exponen con su código (estado,
-- tipo, prioridad, provincia, semáforo); la interfaz los traduce. Solo analytics_costos expone costos y margen, y
-- como lee de order_cost_summary devuelve 0 filas sin costs.view.

create view public.analytics_ordenes with (security_invoker = on) as
select o.name as organizacion,
       wo.number as numero,
       wo.kind::text as tipo,
       wo.status::text as estado,
       wo.priority::text as prioridad,
       c.trade_name as cliente,
       s.name as sede,
       s.province::text as provincia,
       wo.scheduled_at as programada,
       wo.started_at as inicio,
       wo.finished_at as fin,
       (select p.full_name
        from public.work_order_assignments a
        join public.profiles p on p.id = a.user_id
        where a.work_order_id = wo.id and a.is_lead and a.is_active
        limit 1) as tecnico_lider
from public.work_orders wo
join public.organizations o on o.id = wo.organization_id
left join public.clients c on c.organization_id = wo.organization_id and c.id = wo.client_id
left join public.client_sites s on s.organization_id = wo.organization_id and s.id = wo.site_id
where wo.is_active
  and wo.organization_id in (select public.auth_orgs_with('analytics.export'));

create view public.analytics_mediciones with (security_invoker = on) as
select o.name as organizacion,
       wo.number as numero_orden,
       e.internal_code as equipo,
       t.name as tipo_equipo,
       st.cp_name as punto_control,
       st.cp_unit as unidad,
       r.value_number as valor,
       st.cp_min as minimo,
       st.cp_max as maximo,
       r.is_out_of_range as fuera_de_rango,
       r.recorded_at as registrado
from public.work_order_results r
join public.work_orders wo on wo.organization_id = r.organization_id and wo.id = r.work_order_id
join public.organizations o on o.id = r.organization_id
join public.work_order_checklist_steps st on st.organization_id = r.organization_id and st.id = r.step_id
left join public.work_order_equipment woe
  on woe.organization_id = st.organization_id and woe.id = st.work_order_equipment_id
left join public.equipment e on e.organization_id = woe.organization_id and e.id = woe.equipment_id
left join public.equipment_types t on t.organization_id = e.organization_id and t.id = e.equipment_type_id
where r.is_active and wo.is_active
  and r.organization_id in (select public.auth_orgs_with('analytics.export'));

create view public.analytics_gastos with (security_invoker = on) as
select o.name as organizacion,
       wo.number as numero_orden,
       cat.name as categoria,
       x.spent_on as fecha,
       x.vendor as proveedor,
       x.amount as monto,
       x.currency::text as moneda,
       x.status::text as estado,
       x.reimbursable as reembolsable,
       x.billable as facturable,
       p.full_name as tecnico
from public.expenses x
join public.work_orders wo on wo.organization_id = x.organization_id and wo.id = x.work_order_id
join public.organizations o on o.id = x.organization_id
left join public.expense_categories cat on cat.organization_id = x.organization_id and cat.id = x.category_id
left join public.profiles p on p.id = x.submitted_by
where x.is_active
  and x.organization_id in (select public.auth_orgs_with('analytics.export'));

-- Semáforo igual a lifespanStatus de src/lib/lifespan/compute.ts: referencia = life_reference_date o installed_on;
-- porcentaje = días transcurridos (hoy en America/Costa_Rica) / (vida × 365.25) × 100 redondeado a 1 decimal;
-- green < lifespan_warn_pct ≤ yellow < lifespan_critical_pct ≤ red; sin referencia o sin vida útil → unknown.
create view public.analytics_vida_util with (security_invoker = on) as
select o.name as organizacion,
       e.internal_code as equipo,
       ec.name as componente,
       ec.installed_on as instalado,
       ec.expected_life_years as vida_anios,
       calc.pct as porcentaje_consumido,
       case when calc.ref is null or ec.expected_life_years is null then null
            else (calc.ref + make_interval(months => round(ec.expected_life_years * 12)::int))::date
       end as fecha_reemplazo_estimada,
       case when calc.pct is null then 'unknown'
            when calc.pct >= o.lifespan_critical_pct then 'red'
            when calc.pct >= o.lifespan_warn_pct then 'yellow'
            else 'green'
       end as semaforo
from public.equipment_components ec
join public.organizations o on o.id = ec.organization_id
left join public.equipment e on e.organization_id = ec.organization_id and e.id = ec.equipment_id
cross join lateral (
  select coalesce(ec.life_reference_date, ec.installed_on) as ref
) r0
cross join lateral (
  select r0.ref,
         case when r0.ref is null or ec.expected_life_years is null then null
              else round(((now() at time zone 'America/Costa_Rica')::date - r0.ref)
                         / (ec.expected_life_years * 365.25) * 100, 1)
         end as pct
) calc
where ec.is_active
  and ec.organization_id in (select public.auth_orgs_with('analytics.export'));

create view public.analytics_calificaciones with (security_invoker = on) as
select o.name as organizacion,
       wo.number as numero_orden,
       c.trade_name as cliente,
       sr.score as puntaje,
       sr.comment as comentario,
       sr.created_at as fecha
from public.service_ratings sr
join public.work_orders wo on wo.organization_id = sr.organization_id and wo.id = sr.work_order_id
join public.organizations o on o.id = sr.organization_id
left join public.clients c on c.organization_id = wo.organization_id and c.id = wo.client_id
where sr.is_active
  and sr.organization_id in (select public.auth_orgs_with('analytics.export'));

-- Margen = precio de repuestos − costo de repuestos − costo de mano de obra (igual que la pantalla de costos).
create view public.analytics_costos with (security_invoker = on) as
select o.name as organizacion,
       cs.number as numero_orden,
       cs.parts_price as precio_repuestos,
       cs.parts_cost as costo_repuestos,
       cs.labor_cost as costo_mano_obra,
       cs.parts_price - cs.parts_cost - cs.labor_cost as margen
from public.order_cost_summary cs
join public.organizations o on o.id = cs.organization_id
where cs.organization_id in (select public.auth_orgs_with('analytics.export'));

revoke all on public.analytics_ordenes, public.analytics_mediciones, public.analytics_gastos,
  public.analytics_vida_util, public.analytics_calificaciones, public.analytics_costos from anon, authenticated;
grant select on public.analytics_ordenes, public.analytics_mediciones, public.analytics_gastos,
  public.analytics_vida_util, public.analytics_calificaciones, public.analytics_costos to authenticated;
