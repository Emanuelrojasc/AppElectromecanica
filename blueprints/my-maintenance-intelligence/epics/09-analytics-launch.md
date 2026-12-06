# Epic 09: Analítica y puesta en marcha

> Después de esta épica existen vistas de analítica en español con exportación CSV/XLSX, dashboards por permiso, la matriz RLS completa probada dinámicamente, rate limiting del login, logging estructurado con páginas de error, cabeceras de seguridad y cron de Vercel, la suite E2E de flujos integrales y la documentación final del producto.

| | |
|---|---|
| **Epic id** | `09-analytics-launch` |
| **Tasks** | `E9-T1` … `E9-T9` |
| **Depends on** | `08-extensions` |
| **Unlocks** | ninguna — es la última épica; al terminar se corre el gate global de `blueprint.md` §20.1 |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloques `-- §4.15` y `-- §4.16`), la *Matriz de políticas RLS* y el punto 6 de §4 *Seed data*. Es la única lectura fuera de esta épica.

---

## Stack

Next.js 16.5 (App Router, `src/`, `src/proxy.ts` en lugar de `middleware.ts`) · TypeScript 6.0.3 · Tailwind CSS 4 + shadcn/ui · Supabase (Postgres con RLS, Auth, Storage, Realtime) · migraciones SQL con la CLI de Supabase, sin ORM · Supabase Auth · Vercel.
Package manager: `pnpm` 12.26.0. Runtime pinned in `.nvmrc` (`24`). Dependency versions are in the lockfile — read it, never guess one.

| Task | Command |
|---|---|
| Dev | `pnpm dev` |
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Formato (antes de cada Verify) | `pnpm format` |
| Test (one file) | `pnpm test tests/unit/<archivo>` |
| E2E (un spec / toda la suite) | `pnpm test:e2e tests/e2e/<archivo>` / `pnpm test:e2e` |
| Smoke del build | `pnpm smoke /api/health=200 /=307` |
| Nueva migración | `pnpm exec supabase migration new <nombre>` |
| Base local | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types` |
| Local services | `pnpm db:start` / `pnpm db:stop` |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` passes before any task here is marked done.

Las tareas con base de datos y E2E necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset` arranca Supabase local y escribe `.env.local`. `pnpm smoke` exige un `pnpm build` previo (sale con 2 si falta `.next/BUILD_ID`). You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_analytics.sql, *_rate_limits.sql      # NEW
  seed.sql                                           # exists — edit en T1
  tests/database/24_analytics.test.sql, 25_rate_limits.test.sql,
                 90_rls_enabled.test.sql, 91_isolation_matrix.test.sql,
                 92_costs_matrix.test.sql            # NEW
src/
  lib/supabase/database.types.ts   # regenerado
  lib/export/serialize.ts          # NEW (T3)
  lib/rate-limit.ts                # NEW (T5)
  lib/log.ts                       # NEW (T6)
  instrumentation.ts               # NEW (T6)
  components/charts/chart-palette.ts, orders-by-status.tsx   # NEW (T2)
  server/analytics/queries.ts      # NEW (T2)
  app/
    (app)/dashboard/page.tsx       # exists — reemplazo en T2
    api/v1/exports/[view]/route.ts # NEW (T3)
    (auth)/login/actions.ts        # exists — edit en T5
    error.tsx, global-error.tsx    # NEW (T6)
next.config.ts                     # exists (workspace) — edit en T7
vercel.json                        # NEW (T7)
docs/DEPLOYMENT.md, PRD.md, ACCEPTANCE.md, DATA_DICTIONARY.md   # NEW
tests/
  unit/chart-palette.test.ts, export-serialize.test.ts, log.test.ts,
       vercel-config.test.ts, docs.test.ts   # NEW
  e2e/exports.spec.ts, full-preventive.spec.ts, full-corrective.spec.ts,
      isolation.spec.ts, a11y.spec.ts        # NEW
  e2e/shell.spec.ts, auth-login.spec.ts      # exist — se vuelven a correr
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `analytics_ordenes` | `organizacion, numero, tipo, estado, prioridad, cliente, sede, provincia, programada, inicio, fin, tecnico_lider` | todas las vistas: `security_invoker = on`, filtradas por `analytics.export` |
| `analytics_mediciones` | `organizacion, numero_orden, equipo, tipo_equipo, punto_control, unidad, valor, minimo, maximo, fuera_de_rango, registrado` | |
| `analytics_gastos` | `organizacion, numero_orden, categoria, fecha, proveedor, monto, moneda, estado, reembolsable, facturable, tecnico` | |
| `analytics_vida_util` | `organizacion, equipo, componente, instalado, vida_anios, porcentaje_consumido, fecha_reemplazo_estimada, semaforo` | umbrales de la organización |
| `analytics_calificaciones` | `organizacion, numero_orden, cliente, puntaje, comentario, fecha` | |
| `analytics_costos` | `organizacion, numero_orden, precio_repuestos, costo_repuestos, costo_mano_obra, margen` | lee de `order_cost_summary`: 0 filas sin `costs.view`; única vista con columnas de costo |
| `rate_limits` + `hit_rate_limit(p_key, p_limit, p_window_seconds) returns boolean` | `key`, `window_start`, `hits` | RLS sin políticas; ejecución solo `service_role`; `false` = bloqueado |

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `01-base` | `tokens.light.chartSeries`, `/api/health`, `scripts/smoke.mjs` | ver épica 01 y `workspace/` |
| `02-data-security` | `logEnv()` de `src/lib/env.ts`, `auth_orgs_with(code)`, `has_permission`, `createSupabaseAdminClient` | ver épica 02 |
| `05-work-orders` | `statusLabel` de `src/lib/orders/state-machine.ts` | etiquetas es/en de cada estado |
| `07-commercial` | `order_cost_summary`, cron diario | ver épica 07 |
| `workspace/` | `tests/e2e/helpers.ts` → `login`, `USERS`, `supabaseAs`, `supabaseAdmin`, IDs de fixtures | ver `CLAUDE.md` |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/lib/log.ts` | `log(level, event, fields?)`, `requestId()` | todo el código de servidor desde aquí |
| `src/lib/rate-limit.ts` | `checkRateLimit(key, limit, windowSeconds): Promise<boolean>` | login |
| `src/lib/export/serialize.ts` | `toCsv(columns, rows): string`, `toXlsx(columns, rows): Promise<Buffer>` | exportaciones |
| `GET /api/v1/exports/[view]` | `view` ∈ `ordenes`, `mediciones`, `gastos`, `vida_util`, `calificaciones`, `costos`; `?format=csv\|xlsx` | usuarios con `analytics.export` |

## Conventions that bite in this area

- Las pruebas de la matriz RLS recorren el catálogo **dinámicamente** (`pg_tables`, `information_schema.columns`); una lista de tablas escrita a mano se desactualiza con la próxima migración.
- Ninguna afirmación cuenta tablas, rutas o pruebas con un número escrito a mano: se afirma la propiedad ("toda tabla tiene RLS", "toda tabla creada tiene su sección").
- CSV: BOM UTF-8, `\r\n`, neutralización de fórmulas (`=`, `+`, `-`, `@` → prefijo `'`).
- El rate limit **permite** la solicitud si el RPC falla (disponibilidad del login sobre bloqueo; `blueprint.md` §20.3).
- `error.tsx` nunca muestra `error.message`; el log redacta claves con `password|token|secret|key|authorization|cookie`.
- La documentación de `docs/` va en español.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E9-T1` — Vistas de analítica

**Depends on:** `E8-T6` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new analytics` con las 6 vistas de `-- §4.15` (columnas exactamente como en la tabla de arriba, `with (security_invoker = on)`, filtro `auth_orgs_with('analytics.export')`) y `grant select … to authenticated`. `supabase/seed.sql` agrega los datos del punto 6 de §4 *Seed data* (orden preventiva aceptada de org A con resultados, un repuesto usado con código `DEMO-ACEITE-1L` —nunca `FUS-10A`, que crean los pasos 51 y 52— y una calificación). La prueba cubre: admin A ve filas de cada vista, todas de "Demo Mantenimiento"; admin B no ve org A; líder A → 0 filas; un rol creado en el test con `analytics.export` sin `costs.view` ve `analytics_ordenes` y 0 filas de `analytics_costos`; ninguna columna `costo|margen` fuera de `analytics_costos`; filas `fuera_de_rango` igual a `work_order_results` con `is_out_of_range` (ambos contados en el test).

**Files**
- `supabase/migrations/*_analytics.sql` — new
- `supabase/seed.sql` — edit
- `supabase/tests/database/24_analytics.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded admin selects from each `analytics_*` view **THE SYSTEM SHALL** return only rows whose `organizacion` is "Demo Mantenimiento".
2. **WHEN** a user without `analytics.export` selects from the views **THE SYSTEM SHALL** return 0 rows.
3. **WHEN** a user with `analytics.export` but without `costs.view` selects from `analytics_costos` **THE SYSTEM SHALL** return 0 rows.
4. **WHEN** `information_schema.columns` is queried for analytics views other than `analytics_costos` **THE SYSTEM SHALL** find no column whose name contains `costo` or `margen`.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 64: analytics-views"
git tag step-64-analytics-views
```

### `E9-T2` — Dashboards

**Depends on:** `E9-T1` · **Priority:** p1 — metadata for scope cuts, not a running order

`paletteFor(n)` devuelve los primeros `n` colores de `tokens.light.chartSeries` (o `dark`), repitiendo en orden. `OrdersByStatus` es un `BarChart` de recharts con `paletteFor`, etiquetas `statusLabel`, `aria-label` y una tabla `sr-only` con los mismos datos. `queries.ts` (funciones de servidor, no acciones) lee las vistas con el cliente de sesión: `ordersByStatus`, `outOfRangeLast30Days`, `overduePreventives`, `averageRating`, `pendingQuotes`, `openFaultReports`. `/dashboard` reemplaza el contenido del paso 6: tarjetas e indicador con `analytics.export`; "Reportes de falla abiertos" con "Crear orden correctiva" a `/orders/new?kind=corrective&fault=<id>&equipment=<equipo>` con `fault_reports.manage`; "Mis pendientes" sin esos permisos. El `h1` y la navegación que `shell.spec.ts` comprueba siguen existiendo.

**Files**
- `src/app/(app)/dashboard/page.tsx` — edit (reemplazo)
- `src/components/charts/orders-by-status.tsx` — new
- `src/components/charts/chart-palette.ts` — new
- `src/server/analytics/queries.ts` — new
- `tests/unit/chart-palette.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `paletteFor(3)` is called **THE SYSTEM SHALL** return the first three colors of `tokens.light.chartSeries` in order.
2. **WHEN** `paletteFor` is asked for more colors than the palette has **THE SYSTEM SHALL** repeat the palette from its first color.
3. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.
4. **WHEN** `pnpm test:e2e tests/e2e/shell.spec.ts` runs after this change **THE SYSTEM SHALL** still exit 0 with the seeded admin on `/dashboard`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/chart-palette.test.ts
pnpm build
pnpm db:reset
pnpm test:e2e tests/e2e/shell.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 65: dashboards"
git tag step-65-dashboards
```

### `E9-T3` — Exportaciones CSV/XLSX

**Depends on:** `E9-T2` · **Priority:** p1 — metadata for scope cuts, not a running order

`toCsv(columns, rows)`: BOM UTF-8, separador `,`, fin de línea `\r\n`, comillas dobles cuando el valor contiene `,`, `"`, salto de línea o empieza con `=`, `+`, `-`, `@` (y en ese caso antepone `'`); fechas ISO; `null` → vacío. `toXlsx` con `write-excel-file` → `Buffer`. La ruta (`runtime = "nodejs"`) mapea `view` → `analytics_<view>` (otro → 404), exige `analytics.export` (403), valida `format` (otro → 422), usa el orden de columnas de §4.15 y `Content-Disposition: attachment; filename="<view>-<AAAA-MM-DD>.<ext>"`. La prueba unitaria lleva `// @vitest-environment node` y comprueba que `toXlsx` empieza con los bytes `PK`.

**Files**
- `src/app/api/v1/exports/[view]/route.ts` — new
- `src/lib/export/serialize.ts` — new
- `tests/unit/export-serialize.test.ts` — new
- `tests/e2e/exports.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `toCsv` serializes a value containing a comma, a quote and a line break **THE SYSTEM SHALL** quote it and double the inner quotes, and a value starting with `=` SHALL be prefixed with `'`.
2. **WHEN** the seeded admin exports `ordenes` as CSV **THE SYSTEM SHALL** return a first line equal to `organizacion,numero,tipo,estado,prioridad,cliente,sede,provincia,programada,inicio,fin,tecnico_lider`.
3. **WHEN** an unknown view is requested **THE SYSTEM SHALL** respond 404, and the seeded leader SHALL get 403.
4. **WHEN** `format=xlsx` is requested **THE SYSTEM SHALL** respond with a spreadsheetml content type.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/export-serialize.test.ts
pnpm db:reset
pnpm test:e2e tests/e2e/exports.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 66: exports"
git tag step-66-exports
```

### `E9-T4` — Matriz RLS completa

**Depends on:** `E9-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

Tres archivos pgTAP que recorren el esquema dinámicamente. `90`: `is_empty` de tablas públicas sin `rowsecurity`, de tablas legibles por `anon` (`has_table_privilege`), de vistas `analytics_%` y `order_cost_summary` sin `security_invoker=on` en `reloptions`, y de funciones `security definer` de `public` sin `search_path` en `proconfig`. `91`: una función temporal recorre cada tabla con `organization_id` y, como admin B, cuenta filas de org A; lo mismo como `cliente2.jefe` para `client_id` del cliente 1 y como técnico 2 para `work_order_id` de una orden solo de técnico 1 (creada en el test). `92`: líder A, control A, técnico 1, `cliente.jefe` y `cliente.resp` ven 0 filas en `part_costs`, `work_order_part_costs`, `user_cost_rates`, `work_order_labor_costs`, `order_cost_summary`, `billing_records` y `analytics_costos` (datos creados en el test como `postgres`); admin A ve filas en todas.

**Files**
- `supabase/tests/database/90_rls_enabled.test.sql` — new
- `supabase/tests/database/91_isolation_matrix.test.sql` — new
- `supabase/tests/database/92_costs_matrix.test.sql` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `90_rls_enabled.test.sql` runs **THE SYSTEM SHALL** find no public table without RLS, no public table readable by `anon`, and no analytics view without `security_invoker=on`.
2. **WHEN** `91_isolation_matrix.test.sql` runs as the admin of org B **THE SYSTEM SHALL** find 0 rows of org A in every public table that has `organization_id`.
3. **WHEN** the same file runs as `cliente2.jefe@demo.mmi.test` and as an unassigned technician **THE SYSTEM SHALL** find 0 rows of client 1 and 0 rows of the other technician's order respectively.
4. **WHEN** `92_costs_matrix.test.sql` runs **THE SYSTEM SHALL** find 0 cost rows for the leader, control, technician and client users, and rows for the admin.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
```

**Checkpoint**

```bash
git add -A && git commit -m "step 67: rls-matrix"
git tag step-67-rls-matrix
```

### `E9-T5` — Rate limiting

**Depends on:** `E9-T4` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new rate_limits` con el bloque `-- §4.16`. La prueba, como `service_role` (`set local role service_role`), llama `hit_rate_limit('t', 2, 60)` tres veces (`true`, `true`, `false`) y otra clave (`true`); como `authenticated`, la llamada y el `select` de `rate_limits` → `42501`. `checkRateLimit` usa `createSupabaseAdminClient().rpc("hit_rate_limit", …)`; si el RPC falla registra un aviso con `console.warn` (se queda así) y permite la solicitud. La acción de login llama, antes de `signInWithPassword`, `checkRateLimit("login:" + ip + ":" + email, 10, 60)` con `ip` del primer valor de `x-forwarded-for` o de `x-real-ip`; bloqueado → `fail("RATE_LIMITED", "Demasiados intentos. Espere un minuto e intente de nuevo.")`.

**Files**
- `supabase/migrations/*_rate_limits.sql` — new
- `supabase/tests/database/25_rate_limits.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/lib/rate-limit.ts` — new
- `src/app/(auth)/login/actions.ts` — edit

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `hit_rate_limit` is called three times with a limit of 2 in one window **THE SYSTEM SHALL** return true, true and false.
2. **WHEN** an authenticated user calls `hit_rate_limit` or reads `rate_limits` **THE SYSTEM SHALL** raise `42501`.
3. **WHEN** the login action is blocked by `checkRateLimit` **THE SYSTEM SHALL** return `RATE_LIMITED` with "Demasiados intentos. Espere un minuto e intente de nuevo." without calling `signInWithPassword`.
4. **WHEN** `pnpm db:test` runs and `pnpm test:e2e tests/e2e/auth-login.spec.ts` runs again **THE SYSTEM SHALL** exit 0 on both.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm typecheck
pnpm lint
pnpm test:e2e tests/e2e/auth-login.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 68: rate-limit"
git tag step-68-rate-limit
```

### `E9-T6` — Logging, errores y reporte

**Depends on:** `E9-T5` · **Priority:** p1 — metadata for scope cuts, not a running order

`log(level, event, fields?)` escribe una línea JSON `{ ts, level, event, ...fields }` a `console.log`/`console.error`, respeta `logEnv().LOG_LEVEL` y redacta (`"[REDACTED]"`) cualquier clave que coincida con `/password|token|secret|key|authorization|cookie/i`, también anidada; `requestId()` con `crypto.randomUUID()`. `error.tsx` (`"use client"`): eyebrow "ERROR", titular "Algo salió mal.", "Intente de nuevo. Si el problema continúa, contacte a su administrador." con el `digest` si existe, botón "Reintentar" → `reset()`. `global-error.tsx`: mismo contenido con `<html lang="es"><body>`. `instrumentation.ts`: `onRequestError(error, request, context)` llama `log("error", "request.error", { path, method, routeType, digest })` y `register() {}`. `src/lib/rate-limit.ts` no se toca aquí: conserva su `console.warn`.

**Files**
- `src/lib/log.ts` — new
- `src/app/error.tsx` — new
- `src/app/global-error.tsx` — new
- `src/instrumentation.ts` — new
- `tests/unit/log.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `log("info", "x", { password: "p", nested: { apiKey: "k" } })` runs **THE SYSTEM SHALL** write one JSON line where both values are `"[REDACTED]"`.
2. **WHEN** `LOG_LEVEL` is `warn` **THE SYSTEM SHALL** write nothing for an `info` call.
3. **WHEN** `pnpm build` runs with `src/instrumentation.ts`, `src/app/error.tsx` and `src/app/global-error.tsx` **THE SYSTEM SHALL** exit 0.
4. **WHEN** `pnpm smoke /api/health=200 /=307` runs after the build **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/log.test.ts
pnpm build
pnpm smoke /api/health=200 /=307
```

**Checkpoint**

```bash
git add -A && git commit -m "step 69: observability"
git tag step-69-observability
```

### `E9-T7` — Cabeceras, Vercel y despliegue

**Depends on:** `E9-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`next.config.ts` agrega `async headers()` para `"/(.*)"` con `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()` y `Strict-Transport-Security: max-age=63072000; includeSubDomains`, más `outputFileTracingIncludes` para `"/api/v1/orders/[id]/report"` y `"/api/v1/quotes/[id]/pdf"` → `["./src/app/fonts/**"]`; conserva `cacheComponents: false`, `poweredByHeader: false` y el plugin de next-intl. `vercel.json`: `{ "$schema": "https://openapi.vercel.sh/vercel.json", "crons": [{ "path": "/api/cron/daily", "schedule": "0 12 * * *" }] }` (12:00 UTC = 06:00 en Costa Rica). `vercel-config.test.ts` (`// @vitest-environment node`) lee `vercel.json`, comprueba que existe `src/app/api/cron/daily/route.ts`, importa `next.config.ts`, llama `headers()` y verifica las cinco cabeceras y `cacheComponents === false`. `docs/DEPLOYMENT.md` en español con los siete encabezados del criterio 2, una línea cada uno, exactamente como están escritos.

**Files**
- `next.config.ts` — edit
- `vercel.json` — new
- `tests/unit/vercel-config.test.ts` — new
- `docs/DEPLOYMENT.md` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/vercel-config.test.ts` runs **THE SYSTEM SHALL** assert the cron path `/api/cron/daily`, the existence of its route file, the five security headers and `cacheComponents: false`.
2. **WHEN** `docs/DEPLOYMENT.md` is read **THE SYSTEM SHALL** contain the headings `## Variables de entorno`, `## Supabase`, `## Vercel`, `## Cron`, `## Correo`, `## Migraciones` and `## Reversión`.
3. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.
4. **WHEN** `pnpm smoke /api/health=200 /=307` runs after the build **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/vercel-config.test.ts
missing=0; for h in '## Variables de entorno' '## Supabase' '## Vercel' '## Cron' '## Correo' '## Migraciones' '## Reversión'; do grep -qxF "$h" docs/DEPLOYMENT.md || missing=1; done; test "$missing" -eq 0
pnpm build
pnpm smoke /api/health=200 /=307
```

**Checkpoint**

```bash
git add -A && git commit -m "step 70: deploy-config"
git tag step-70-deploy-config
```

### `E9-T8` — E2E de flujos integrales

**Depends on:** `E9-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

Cuatro specs, todo por la interfaz salvo lo indicado. `full-preventive`: líder A crea una preventiva para `TR-001` con técnico 1 líder; técnico 1 completa seguridad, checklist dentro de rango, fotos requeridas, una actividad, finaliza y solicita recepción; `cliente.resp` acepta con firma; `GET /api/v1/orders/<id>/report` como líder A redirige a un PDF que empieza con `%PDF-`; `/equipment/<id>/history` lista la orden "Recibida". `full-corrective`: `cliente.jefe` reporta una falla de `TR-002`; líder A crea la correctiva desde "Reportes de falla abiertos" con técnico 2 líder, la pasa a "Esperando aprobación", crea y envía una cotización; `cliente.jefe` aprueba; control A programa; técnico 2 ejecuta; `cliente.resp` recibe. `isolation`: admin B abre `/clients/cccccccc-0000-4000-8000-000000000001`, `/equipment/eeeeeeee-0000-4000-8000-000000000001` y una orden de org A → 404; `cliente2.jefe` abre una cotización del cliente 1 → 404; `supabaseAs(USERS.adminB)` → 0 filas de `clients` del cliente 1; técnico 2 abre una orden solo de técnico 1 → 404. `a11y`: sin librería, en `/login`, `/dashboard`, `/tech/orders/<id>` y `/portal` a 375 px: un `h1`, nombre accesible en cada control, `alt` en cada `img`, objetivos de 44 px en `/tech` y la navegación inferior, "Saltar al contenido" como primer foco y sin scroll horizontal.

**Files**
- `tests/e2e/full-preventive.spec.ts` — new
- `tests/e2e/full-corrective.spec.ts` — new
- `tests/e2e/isolation.spec.ts` — new
- `tests/e2e/a11y.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the full preventive flow runs through the UI **THE SYSTEM SHALL** end with the order "Recibida" and a final report PDF starting with `%PDF-`.
2. **WHEN** the full corrective flow runs from a client fault report **THE SYSTEM SHALL** end with the order accepted after quote approval, scheduling and execution.
3. **WHEN** the admin of org B or `cliente2.jefe@demo.mmi.test` opens URLs of org A or client 1 records **THE SYSTEM SHALL** render the not-found page, and direct API selects SHALL return 0 rows.
4. **WHEN** `/login`, `/dashboard`, a technician order page and `/portal` are checked at 375 px **THE SYSTEM SHALL** have one `h1`, accessible names on every form control, `alt` on every image, the skip link as first focus and no horizontal scroll.
5. **WHEN** `pnpm test:e2e` runs the whole suite **THE SYSTEM SHALL** exit 0 with 0 failed.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e
```

**Checkpoint**

```bash
git add -A && git commit -m "step 71: e2e-flows"
git tag step-71-e2e-flows
```

### `E9-T9` — Documentación final

**Depends on:** `E9-T8` · **Priority:** p1 — metadata for scope cuts, not a running order

`docs/PRD.md` en español con `## Visión`, `## Usuarios`, `## Alcance v1`, `## Fuera de alcance`, `## Métricas`. `docs/ACCEPTANCE.md` con un encabezado por épica (`## Épica 1 — Base` … `## Épica 9 — Analítica y puesta en marcha`), sus criterios de épica y el comando que los prueba, y al final `## Lista previa al lanzamiento` con la lista manual de `blueprint.md` §20.1. `docs/DATA_DICTIONARY.md` con una sección `### <tabla>` por cada tabla y vista de `public` (columnas, tipo, descripción, RLS resumida), escrita leyendo las migraciones reales. `docs.test.ts` (`// @vitest-environment node`) extrae cada nombre con `/create (?:table|view) public\.(\w+)/g` de todos los archivos de `supabase/migrations/` y exige su `### <nombre>` — una propiedad, sin conteo escrito a mano.

**Files**
- `docs/PRD.md` — new
- `docs/ACCEPTANCE.md` — new
- `docs/DATA_DICTIONARY.md` — new
- `tests/unit/docs.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/docs.test.ts` runs **THE SYSTEM SHALL** assert that every table and view created in `supabase/migrations/` has a `### <name>` section in `docs/DATA_DICTIONARY.md`.
2. **WHEN** the same test reads `docs/ACCEPTANCE.md` **THE SYSTEM SHALL** find the nine headings `## Épica 1` to `## Épica 9`.
3. **WHEN** the same test reads `docs/PRD.md` **THE SYSTEM SHALL** find the headings `## Visión`, `## Usuarios`, `## Alcance v1`, `## Fuera de alcance` and `## Métricas`.
4. **WHEN** `pnpm test` runs the whole unit suite **THE SYSTEM SHALL** exit 0 with 0 failed.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm test tests/unit/docs.test.ts
pnpm test
```

**Checkpoint**

```bash
git add -A && git commit -m "step 72: docs"
git tag step-72-docs
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** the global gate of `blueprint.md` §20.1 runs on a clean checkout **THE SYSTEM SHALL** exit 0 on every command.
2. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** prove RLS on every public table, tenant isolation and cost confidentiality with the 90–92 pgTAP files.

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e
pnpm build && pnpm smoke /api/health=200 /=307
```

## Pitfalls

- **Romper `shell.spec.ts` al reemplazar el dashboard** — el `h1` y la navegación del paso 6 siguen ahí; E9-T2 vuelve a correr ese spec.
- **Specs E2E que dependen del orden** — cada spec crea sus propios datos con los helpers; la suite corre con `workers: 1` y una sola `pnpm db:reset` antes.
- **Rate limit que bloquea la suite** — 10 intentos por minuto por IP y correo. `login()` de `tests/e2e/helpers.ts` envía un `x-forwarded-for` distinto en cada llamada (`page.setExtraHTTPHeaders`), así que la suite nunca comparte clave; no cambie ese helper ni agregue un interruptor para apagar el límite. En Vercel la plataforma sobrescribe `x-forwarded-for`, por lo que el cliente no puede falsificarlo.
- **`docs.test.ts` que cuenta en lugar de comparar** — extrae los nombres de las migraciones; nunca afirma "N tablas".

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-64-analytics-views` … `step-72-docs`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: `LOG_LEVEL` ya figura ahí desde el bootstrap.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
- [ ] El gate global y la lista manual de `blueprint.md` §20.1 quedan listos para correr.
