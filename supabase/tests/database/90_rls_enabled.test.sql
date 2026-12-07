-- Paso 67 · matriz RLS (1/3): propiedades del esquema public leídas del catálogo, sin listas escritas a mano. Toda
-- tabla tiene RLS; anon no lee ninguna tabla ni vista; las vistas de analítica y de costos son security_invoker; toda
-- función security definer de public fija search_path.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select is_empty(
  $$select tablename from pg_tables where schemaname = 'public' and not rowsecurity$$,
  'toda tabla de public tiene RLS activada'
);

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
      and has_table_privilege('anon', c.oid, 'select')$$,
  'anon no puede leer ninguna tabla ni vista de public'
);

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and (c.relname like 'analytics\_%' or c.relname = 'order_cost_summary')
      and not coalesce('security_invoker=on' = any (c.reloptions), false)$$,
  'las vistas analytics_* y order_cost_summary tienen security_invoker = on'
);

select is_empty(
  $$select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) as cfg where cfg like 'search\_path=%')$$,
  'toda función security definer de public fija search_path'
);

select * from finish();
rollback;
