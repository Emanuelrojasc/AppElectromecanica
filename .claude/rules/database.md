---

description: Esquema, migraciones, RLS y pruebas de base de datos de Supabase
paths:

- "supabase/**"

---

# Base de datos (Supabase)

- Una migración nueva por cambio: `pnpm exec supabase migration new <nombre_snake_case>`. Nunca edite una que ya está en `main`; nunca invente ni renombre el archivo que crea la CLI.
- Toda tabla de `public`: `select private.apply_standard('public.<tabla>')` justo después del `create table` (RLS, `revoke all … from anon`, columnas `created_by/created_at/updated_by/updated_at/is_active`, auditoría, índice en `organization_id`).
- Aislamiento: `organization_id uuid not null` y FK compuesta `(organization_id, <padre>_id)` hacia `unique (organization_id, id)` del padre. Una fila nunca apunta a un padre de otra organización.
- Políticas solo `to authenticated`, con los patrones P1–P4 de §4 de `blueprint.md`: `organization_id in (select public.auth_orgs_with('<permiso>'))`, asignación con `public.auth_assigned_order_ids()`, usuario del cliente con `public.auth_client_id()`.
- Funciones `security definer`: `set search_path = ''`, todo nombre calificado, `revoke execute … from public, anon`, `grant` explícito al rol que la usa. Funciones solo para el cron: `grant … to service_role`.
- Errores de negocio con SQLSTATE propios `MM001`–`MM012` (tabla en §5 de `blueprint.md`); nunca `raise exception` sin `errcode`.
- Las vistas llevan `with (security_invoker = on)`.
- Costos (`part_costs`, `work_order_part_costs`, `user_cost_rates`, `work_order_labor_costs`, `billing_records`, `order_cost_summary`, `analytics_costos`) solo legibles con `costs.view` (repuestos: también `parts.view_cost`).
- Storage: el primer segmento de la ruta es el `organization_id`; ningún bucket es público; sin `update`/`delete` para `authenticated`.
- Pruebas pgTAP en `supabase/tests/database/NN_<nombre>.test.sql`: `begin; select plan(n); … select * from finish(); rollback;`. Use `tests.authenticate_as(<uuid>)` y `tests.clear_auth()` de `seed.sql`. Cada política: un caso permitido y uno denegado.
- Afirme propiedades, no conteos escritos a mano: compare con filas que la propia prueba cuenta.
- `supabase/seed.sql` solo corre en local y CI; usa los UUID fijos de §4 _Seed data_.
- Después de cada migración: `pnpm db:reset && pnpm db:test && pnpm db:types`.
- Si edita `supabase/config.jsonc` (JSON con comentarios; Biome no lo toca), el siguiente `pnpm db:*` reinicia Supabase local para aplicarlo.
