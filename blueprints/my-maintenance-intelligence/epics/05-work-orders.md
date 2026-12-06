# Epic 05: Órdenes

> Después de esta épica existen órdenes multi-equipo con consecutivo, snapshot inmutable de checklist y seguridad, máquina de estados validada en la base, lista/creación/detalle/calendario, preventivos sugeridos por cron, avisos in-app, reportes de falla con correo y el portal del cliente.

| | |
|---|---|
| **Epic id** | `05-work-orders` |
| **Tasks** | `E5-T1` … `E5-T9` |
| **Depends on** | `04-catalogs-templates` |
| **Unlocks** | `06-technician-app` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloques `-- §4.8` y `-- §4.10`) y la *Matriz de políticas RLS*. Es la única lectura fuera de esta épica.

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
| E2E (un spec) | `pnpm test:e2e tests/e2e/<archivo>` |
| Nueva migración | `pnpm exec supabase migration new <nombre>` |
| Base local | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types` |
| Local services | `pnpm db:start` / `pnpm db:stop` |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` passes before any task here is marked done.

Las tareas con base de datos necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset`/`pnpm db:test` arrancan Supabase local y escriben `.env.local` (incluye `CRON_SECRET=local-cron-secret-change-me` y `EMAIL_TRANSPORT=log`). You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_work_orders.sql, *_order_snapshot.sql, *_state_machine.sql,
             *_preventive_notifications.sql, *_fault_reports.sql      # NEW
  tests/database/11_work_orders … 15_fault_reports.test.sql            # NEW
src/
  lib/orders/state-machine.ts      # NEW (T3)
  lib/validation/orders.ts         # NEW (T4)
  lib/email/send.ts                # NEW (T8)
  lib/supabase/database.types.ts   # regenerado
  server/orders/actions.ts, preventive/actions.ts, faults/actions.ts   # NEW
  components/orders/transition-actions.tsx, notifications/bell.tsx     # NEW
  app/
    (app)/orders/page.tsx, orders/new/page.tsx, orders/[id]/page.tsx   # NEW (T4, T5)
    (app)/equipment/[id]/history/page.tsx, calendar/page.tsx          # NEW (T5)
    (app)/preventive/page.tsx      # NEW (T7)
    (app)/layout.tsx               # exists — edit en T7 (campana)
    api/cron/daily/route.ts        # NEW (T6)
    (portal)/layout.tsx, portal/page.tsx, portal/faults/new/page.tsx   # NEW (T9)
tests/
  unit/state-machine.test.ts, cron-route.test.ts, email-send.test.ts   # NEW
  e2e/orders-create.spec.ts, order-transitions.spec.ts, preventive.spec.ts, portal-fault.spec.ts   # NEW
  e2e/helpers.ts                   # exists (workspace) — createPreventiveOrder, createCorrectiveOrder
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `org_counters` + `private.next_number(org, kind, prefix)` | consecutivo por organización y año | `OT-AAAA-NNNNNN`; cotizaciones `COT-`, reclamos `RC-` |
| `work_orders` | `number`, `kind` preventive/corrective, `status`, `priority`, `client_id`, `site_id`, `scheduled_at`, `started_at`, `completed_at`, `reason`, `cancel_reason`, `fault_report_id`, `report_pdf_path` | insert solo por `create_work_order` |
| `work_order_equipment` | equipos de la misma sede (`check_same_site` → `MM006`) | 1..20 por orden |
| `work_order_assignments` | `user_id`, `is_lead` | un líder activo por orden (`23505`) |
| `work_order_checklist_steps`, `work_order_safety_steps` | snapshot copiado de la plantilla y de la versión usable | inmutable (`MM010`) |
| `work_order_status_history`, `work_order_results`, `work_order_safety_results`, `work_order_activities`, `work_order_stops` | línea de tiempo, resultados con `is_out_of_range`, respuestas de seguridad, actividades, paradas | `validate_transition` exige seguridad crítica (`MM002`), transiciones válidas (`MM001`) |
| `preventive_suggestions`, `notifications` | `due_on`, `status` open/dismissed, `source`; `type`, `channel` in_app/email, `delivery_status`, `delivery_attempts`, `payload`, `read_at` | unique `(equipment_id, due_on)` abierta |
| `fault_reports` | `site_id`, `equipment_id`, `description` (≥ 10), urgencia, `photo_paths`, `status`, `converted_work_order_id` | trigger notifica a líderes; `convert_fault_report` lo pasa a `converted` |

Estados de la orden y su etiqueta: `diagnosis` "Diagnóstico", `awaiting_approval` "Esperando aprobación", `approved` "Aprobada", `scheduled` "Programada", `in_progress` "En progreso", `stopped` "Detenida", `completed` "Finalizada", `pending_acceptance` "Pendiente de recepción", `accepted` "Recibida", `rejected` "Rechazada", `cancelled` "Cancelada".

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `02-data-security` | guards, `getSessionContext`, clientes Supabase, `toResultError`, `env.ts` (`cronEnv`, `emailEnv`) | ver `CLAUDE.md` |
| `03-clients-equipment` | equipos `TR-001`…`TR-003` (sede 1), `UPS-001` (sede 2), `TR-B-001` (org B); `orderPhotoPath` | UUID fijos `eeeeeeee-0000-4000-8000-00000000000N` |
| `04-catalogs-templates` | plantilla activa del transformador; `usable_safety_version` | org B no tiene procedimiento usable |
| `workspace/` | `tests/e2e/helpers.ts` → `createPreventiveOrder({ lead?, crew?, equipmentIds? })`, `createCorrectiveOrder()` | usan el RPC `create_work_order` como líder A |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| SQL `public.create_work_order(p jsonb)` | devuelve el id de la orden | 06, 07, 09, helpers E2E |
| `src/lib/orders/state-machine.ts` | `orderTransitions`, `allowedTransitions(from, can)`, `statusLabel` | 06, 09 |
| `src/server/orders/actions.ts` | `createWorkOrder(input)`, `transitionOrder({ orderId, to, cancelReason? })` → `Result` | 06, 07 |
| `src/lib/email/send.ts` | `sendEmail({ to, subject, html, text, from?, replyTo? })`, `deliverPendingNotifications(admin, limit = 50)` | 06, 07, 08 |
| `src/app/api/cron/daily/route.ts` | `GET` con `Authorization: Bearer <CRON_SECRET>` | 07 (lo amplía), 09 |
| `src/components/notifications/bell.tsx` → `NotificationBell` | `({ userId: string })` | 06 |

## Conventions that bite in this area

- **La orden ES la visita**: varios equipos de una misma sede, una cuadrilla, un líder.
- La máquina de estados vive en la base (`private.order_transitions` + trigger); `state-machine.ts` es un espejo para la UI y una prueba los mantiene iguales.
- `getUser()` y guards en cada página; los route handlers declaran `runtime = "nodejs"`.
- El cron compara el secreto con `timingSafeEqual` y usa la fecha de Costa Rica (`Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" })`).
- Correo local siempre `EMAIL_TRANSPORT=log` (una línea JSON `{"event":"email.log",…}`); nunca llame a Resend en pruebas.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E5-T1` — Órdenes: esquema y consecutivo

**Depends on:** `E4-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new work_orders` con la parte de `-- §4.8` desde `order_kind` hasta `auth_assigned_order_ids()` (enums, `org_counters`, `private.next_number`, `work_orders`, `work_order_equipment` con el trigger `private.check_same_site` escrito en SQL, `work_order_assignments`, `auth_assigned_order_ids`), sus políticas, y la política pendiente de técnico sobre equipos: `create policy equipment_select_assigned on public.equipment for select to authenticated using (id in (select woe.equipment_id from public.work_order_equipment woe where woe.work_order_id in (select public.auth_assigned_order_ids())))`. La prueba inserta órdenes como `postgres` y cubre consecutivo (`matches`), visibilidad por asignación, `MM006`, `23505` y `42501`.

**Files**
- `supabase/migrations/*_work_orders.sql` — new
- `supabase/tests/database/11_work_orders.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `private.next_number` is called twice for the same organization and kind **THE SYSTEM SHALL** return consecutive numbers matching `OT-<year>-<6 digits>`.
2. **WHEN** the assigned technician selects `work_orders` and `equipment` **THE SYSTEM SHALL** return only the assigned order and its equipment, and an unassigned technician SHALL get 0 rows of both.
3. **WHEN** equipment from another site is attached to an order **THE SYSTEM SHALL** raise `MM006`, and a second active lead SHALL raise `23505`.
4. **WHEN** a technician inserts directly into `work_orders` **THE SYSTEM SHALL** raise `42501`.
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
git add -A && git commit -m "step 33: orders-schema"
git tag step-33-orders-schema
```

### `E5-T2` — Creación de orden con snapshot

**Depends on:** `E5-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new order_snapshot` con `work_order_checklist_steps`, `work_order_safety_steps`, el trigger `private.guard_snapshot` y `public.create_work_order`, escritos en SQL según los 7 pasos numerados de su comentario en `-- §4.8`. Un equipo sin entrada en `template_ids` no recibe pasos de checklist. La prueba crea la orden como líder A para `TR-001` y `TR-002`, compara la cantidad de pasos con un `count(*)` de la plantilla (nunca con un número escrito), publica una v2 de la plantilla y comprueba que el snapshot no cambia; cubre `MM010`, `MM004` (org B), `MM012` (control A) y `MM006`.

**Files**
- `supabase/migrations/*_order_snapshot.sql` — new
- `supabase/tests/database/12_order_snapshot.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader calls `create_work_order` for two equipment with the active template **THE SYSTEM SHALL** create a `scheduled` order with one checklist snapshot per equipment and the safety steps of the usable version.
2. **WHEN** the template is changed after the order exists **THE SYSTEM SHALL** leave the order's checklist snapshot unchanged, and updating a snapshot row SHALL raise `MM010`.
3. **WHEN** the admin of org B creates an order and no usable safety procedure exists **THE SYSTEM SHALL** raise `MM004`.
4. **WHEN** a user without `orders.create` creates a preventive order **THE SYSTEM SHALL** raise `MM012`, and equipment from two sites SHALL raise `MM006`.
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
git add -A && git commit -m "step 34: order-snapshot"
git tag step-34-order-snapshot
```

### `E5-T3` — Máquina de estados

**Depends on:** `E5-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new state_machine` con `work_order_status_history`, `work_order_results` (trigger `private.compute_out_of_range`: `is_out_of_range = value_number < cp_min or value_number > cp_max` leyendo el paso del snapshot), `work_order_safety_results`, `work_order_activities`, `work_order_stops`, `private.order_transitions`, `private.validate_transition` y su trigger, exactamente como en `-- §4.8`, más sus políticas. `state-machine.ts` exporta `orderTransitions` con las mismas filas, `allowedTransitions(from, can)` y `statusLabel` (es/en, etiquetas de la tabla de estados de arriba). La prueba unitaria (`// @vitest-environment node`) localiza la migración con `readdirSync("supabase/migrations").find((f) => f.endsWith("_state_machine.sql"))`, extrae las tuplas `('from', 'to', 'perm')` del `insert into private.order_transitions` con una expresión regular y compara conjuntos.

**Files**
- `supabase/migrations/*_state_machine.sql` — new
- `supabase/tests/database/13_state_machine.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/lib/orders/state-machine.ts` — new
- `tests/unit/state-machine.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the assigned technician starts an order with unanswered critical safety steps **THE SYSTEM SHALL** raise `MM002`, and after answering them the transition to `in_progress` SHALL succeed and set `started_at`.
2. **WHEN** an order is completed with required checklist steps lacking a result **THE SYSTEM SHALL** raise `MM002`, and the transition `scheduled → accepted` SHALL raise `MM001`.
3. **WHEN** a result below `cp_min` is recorded **THE SYSTEM SHALL** store `is_out_of_range = true`.
4. **WHEN** `pnpm test tests/unit/state-machine.test.ts` runs **THE SYSTEM SHALL** assert that `orderTransitions` equals the rows inserted into `private.order_transitions` by the `state_machine` migration.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/state-machine.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 35: state-machine"
git tag step-35-state-machine
```

### `E5-T4` — Órdenes: lista y creación multi-equipo

**Depends on:** `E5-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

`createWorkOrderSchema`: `kind` preventive|corrective; `clientId`, `siteId` uuid; `priority`; `reason` obligatorio y ≥ 5 caracteres si correctiva; `scheduledAt` obligatorio si preventiva; `equipmentIds` 1..20 sin duplicados ("Seleccione al menos un equipo."); `templateByEquipment`; `assignments [{ userId, isLead }]` con como máximo un líder; `faultReportId` opcional. `transitionSchema` exige `cancelReason` al cancelar. `createWorkOrder` → `rpc("create_work_order", { p })` devuelve `{ id, number }`; mensajes: `MM004` "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo.", `MM002` según la excepción ("Complete los pasos críticos de seguridad.", "Faltan pasos obligatorios del checklist.", "Falta la aprobación del cliente o la autorización."), `MM001` "Ese cambio de estado no está permitido.". `/orders/new` es un Server Component guiado por `searchParams` (`?client=`, `?site=`, `?equipment=<id>` preselecciona, `?kind=corrective&fault=<id>` envía `faultReportId`), con checkboxes de equipos, "En la cuadrilla" y radio "Líder".

**Files**
- `src/app/(app)/orders/page.tsx` — new (`requireInternal("orders.view_all")`, filtros)
- `src/app/(app)/orders/new/page.tsx` — new
- `src/server/orders/actions.ts` — new
- `src/lib/validation/orders.ts` — new
- `tests/e2e/orders-create.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader creates a preventive order for two equipment with one lead technician **THE SYSTEM SHALL** redirect to the order page showing a number matching `OT-AAAA-NNNNNN`.
2. **WHEN** the form is submitted without any equipment selected **THE SYSTEM SHALL** show "Seleccione al menos un equipo." and create no order.
3. **WHEN** the admin of org B creates an order without a usable safety procedure **THE SYSTEM SHALL** show "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo."
4. **WHEN** the seeded technician opens `/orders` **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/orders-create.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 36: orders-create"
git tag step-36-orders-create
```

### `E5-T5` — Detalle, transiciones, historial y calendario

**Depends on:** `E5-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

El detalle muestra cabecera, equipos con checklist (fuera de rango en `--destructive` con el texto "Fuera de rango"), seguridad y la línea de tiempo de `work_order_status_history`; orden invisible → `notFound()`. `TransitionActions` (`"use client"`) muestra solo `allowedTransitions(status, can)`; "Cancelar orden" abre un diálogo con motivo obligatorio ("Indique el motivo de la cancelación."); errores en `toast`. El historial del equipo lista sus órdenes con mediciones fuera de rango. El calendario (`?month=AAAA-MM`, por defecto el mes actual en America/Costa_Rica, `date-fns`) muestra las órdenes por `scheduled_at`; en móvil, lista por día. El spec usa `createPreventiveOrder()`.

**Files**
- `src/app/(app)/orders/[id]/page.tsx` — new
- `src/components/orders/transition-actions.tsx` — new
- `src/app/(app)/equipment/[id]/history/page.tsx` — new
- `src/app/(app)/calendar/page.tsx` — new
- `tests/e2e/order-transitions.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader tries to start an order with pending critical safety steps **THE SYSTEM SHALL** show "Complete los pasos críticos de seguridad." and keep the status "Programada".
2. **WHEN** the order is cancelled without a reason **THE SYSTEM SHALL** show "Indique el motivo de la cancelación.", and with a reason it SHALL show the status "Cancelada" and the timeline entry "Programada → Cancelada".
3. **WHEN** the history page of equipment `TR-001` is opened **THE SYSTEM SHALL** list the order number.
4. **WHEN** `/calendar` is opened for the order's month **THE SYSTEM SHALL** show the order number.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/order-transitions.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 37: order-detail"
git tag step-37-order-detail
```

### `E5-T6` — Preventivos sugeridos y cron

**Depends on:** `E5-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new preventive_notifications` con la parte de `-- §4.10` de `preventive_suggestions`, `notifications` y `public.compute_preventive_suggestions(p_today date) returns int` (security definer, solo la llama el cron), más sus políticas. El handler (`runtime = "nodejs"`, `dynamic = "force-dynamic"`) compara `authorization` con `` `Bearer ${cronEnv().CRON_SECRET}` `` mediante `timingSafeEqual` (longitudes distintas → 401), calcula la fecha de Costa Rica, llama `createSupabaseAdminClient().rpc("compute_preventive_suggestions", { p_today })` y responde `{ ok: true, data: { suggestions, expiredQuotes: 0, emailsSent: 0 } }` (la épica 07 completa los otros dos). `CRON_SECRET` es obligatoria desde esta tarea. La prueba unitaria simula `@/lib/supabase/admin` con un `rpc` espía.

**Files**
- `supabase/migrations/*_preventive_notifications.sql` — new
- `supabase/tests/database/14_preventive.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/app/api/cron/daily/route.ts` — new
- `tests/unit/cron-route.test.ts` — new (`// @vitest-environment node`, `vi.stubEnv("CRON_SECRET", "x".repeat(32))`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `compute_preventive_suggestions` runs with `TR-001` due **THE SYSTEM SHALL** create one open suggestion for it and one `preventive_due` notification for each leader, and a second run the same day SHALL return 0.
2. **WHEN** an authenticated user calls `compute_preventive_suggestions` **THE SYSTEM SHALL** raise `42501`.
3. **WHEN** `GET /api/cron/daily` has no `Authorization` header or a wrong secret **THE SYSTEM SHALL** respond 401 without calling `rpc`.
4. **WHEN** it has the correct bearer secret **THE SYSTEM SHALL** call `rpc("compute_preventive_suggestions")` with today's Costa Rica date and respond 200 with `data.suggestions` equal to the RPC result.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/cron-route.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 38: preventive-cron"
git tag step-38-preventive-cron
```

### `E5-T7` — Sugerencias y avisos in-app

**Depends on:** `E5-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`dismissSuggestion`, `markNotificationRead`, `markAllRead` exigen sesión (y `orders.create` para sugerencias). `/preventive` lista sugerencias `open` por `due_on` con origen ("Calculado" / "Solicitado por el cliente") y acciones "Crear orden" (enlace a `/orders/new?equipment=<id>`) y "Descartar". `NotificationBell` (`"use client"`) carga las no leídas, se suscribe a `postgres_changes` (`INSERT` en `public.notifications`, filtro `user_id=eq.<uid>`) con el cliente del navegador, botón con `aria-label` "Notificaciones" y el conteo como texto visible, panel con "Marcar todo como leído". El layout `(app)` la monta junto a `ThemeToggle`. El spec **crea su propio equipo** con `supabaseAdmin()` (mismos `organization_id`, `client_id`, `site_id` y `equipment_type_id` que `TR-001`, `internal_code = "PV-" + crypto.randomUUID()`, `preventive_frequency_days = 90`, `last_maintenance_on` 200 días atrás) porque otros specs dejan órdenes preventivas abiertas sobre `TR-001` y §4.10 omite esos equipos; luego llama al cron con `Authorization: Bearer ` + `process.env.CRON_SECRET` (cargado por `playwright.config.ts` desde `.env.local`).

**Files**
- `src/app/(app)/preventive/page.tsx` — new
- `src/server/preventive/actions.ts` — new
- `src/components/notifications/bell.tsx` — new
- `src/app/(app)/layout.tsx` — edit
- `tests/e2e/preventive.spec.ts` — new (equipo propio creado por el spec; nunca `TR-001`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the daily cron has run with a due equipment created by the spec **THE SYSTEM SHALL** list that equipment's `internal_code` on `/preventive` for the seeded leader.
2. **WHEN** the leader dismisses that suggestion **THE SYSTEM SHALL** remove it from the list after reload.
3. **WHEN** the leader has unread notifications **THE SYSTEM SHALL** show the bell labelled "Notificaciones" with a visible count, and "Marcar todo como leído" SHALL clear the count.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/preventive.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 39: preventive-ui"
git tag step-39-preventive-ui
```

### `E5-T8` — Reportes de falla y correo

**Depends on:** `E5-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new fault_reports` con la parte de `-- §4.10` de `fault_reports`, `private.notify_fault_report` y `private.convert_fault_report` en SQL, más sus políticas. `sendEmail`: con `EMAIL_TRANSPORT=log` escribe `{ "event": "email.log", to, subject }` con `console.info` y devuelve `{ ok: true, id: "log" }`; con `resend`, `new Resend(RESEND_API_KEY).emails.send(...)`. `from` por defecto: remitente de la organización o `RESEND_DEFAULT_FROM`. `deliverPendingNotifications(admin, limit = 50)` lee notificaciones `email` en `pending`/`failed` con `delivery_attempts < 3`; usa `payload.subject/html/text` si existen, si no arma asunto y texto genéricos por `type` y `locale`; actualiza `delivery_status` e incrementa `delivery_attempts`; devuelve cuántas envió. Variables obligatorias desde esta tarea: `EMAIL_TRANSPORT`, `RESEND_DEFAULT_FROM` (y `RESEND_API_KEY` solo con `resend`).

**Files**
- `supabase/migrations/*_fault_reports.sql` — new
- `supabase/tests/database/15_fault_reports.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/lib/email/send.ts` — new
- `tests/unit/email-send.test.ts` — new (`// @vitest-environment node`, `vi.mock("resend")`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a client user with `fault_reports.create` inserts a fault report for their own site **THE SYSTEM SHALL** create one pending email notification of type `fault_report` for each leader of the organization.
2. **WHEN** a client user reports a site of another client **THE SYSTEM SHALL** raise `42501`, and a description shorter than 10 characters SHALL raise `23514`.
3. **WHEN** a corrective order is created with a `fault_report_id` **THE SYSTEM SHALL** set that report to `converted` with `converted_work_order_id` equal to the new order id.
4. **WHEN** `sendEmail` runs with `EMAIL_TRANSPORT=log` **THE SYSTEM SHALL** not instantiate Resend and SHALL return `{ ok: true, id: "log" }`.
5. **WHEN** `deliverPendingNotifications` sends one notification successfully and one fails **THE SYSTEM SHALL** mark them `sent` and `failed` and increment `delivery_attempts` on both.
6. **WHEN** `pnpm db:test` and `pnpm test tests/unit/email-send.test.ts` run **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/email-send.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 40: fault-reports"
git tag step-40-fault-reports
```

### `E5-T9` — Portal del cliente y fallas

**Depends on:** `E5-T8` · **Priority:** p0 — metadata for scope cuts, not a running order

El layout `(portal)` llama `await requireClient("portal.view")` y muestra logo, nombre del cliente, `ThemeToggle`, "Cerrar sesión", navegación (Inicio, Reportar falla) y `<main id="main">`. `/portal` muestra "Sus equipos." por sede, y las secciones "Cotizaciones por aprobar" y "Trabajos por recibir" con su estado vacío (se llenan en las épicas 06 y 07). El formulario de falla pide sede, equipo opcional, descripción (≥ 10: "Describa la falla con al menos 10 caracteres."), urgencia y hasta 3 fotos (≤ 5 MB c/u). `createFaultReport` exige `fault_reports.create`, inserta con el cliente de sesión, sube fotos con el cliente admin a `order-photos/{org}/{fault_report_id}/{uuid}.jpg`, guarda `photo_paths`, llama `deliverPendingNotifications` y muestra "Reporte enviado. Le avisaremos cuando se programe la atención.".

**Files**
- `src/app/(portal)/layout.tsx` — new
- `src/app/(portal)/portal/page.tsx` — new
- `src/app/(portal)/portal/faults/new/page.tsx` — new
- `src/server/faults/actions.ts` — new
- `tests/e2e/portal-fault.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `cliente.jefe@demo.mmi.test` logs in **THE SYSTEM SHALL** land on `/portal` and list equipment `TR-001` of their client.
2. **WHEN** a fault description shorter than 10 characters is submitted **THE SYSTEM SHALL** show "Describa la falla con al menos 10 caracteres."
3. **WHEN** a valid fault report is submitted **THE SYSTEM SHALL** show "Reporte enviado." and the leader's `fault_report` notification SHALL end with `delivery_status = 'sent'`.
4. **WHEN** a client user opens `/dashboard` **THE SYSTEM SHALL** redirect to `/portal`, and WHEN an internal user opens `/portal` it SHALL redirect to `/dashboard`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/portal-fault.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 41: portal-faults"
git tag step-41-portal-faults
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** `pnpm db:reset` and `pnpm db:test` run **THE SYSTEM SHALL** exit 0 with the work order, snapshot, state machine, preventive and fault report pgTAP files passing.
2. **WHEN** an invalid transition or a start with pending critical safety steps is attempted **THE SYSTEM SHALL** reject it (`MM001`/`MM002`), as the state machine file and the transitions spec assert.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/orders-create.spec.ts tests/e2e/order-transitions.spec.ts tests/e2e/preventive.spec.ts tests/e2e/portal-fault.spec.ts
```

## Pitfalls

- **Contar pasos con un número escrito** — la plantilla cambia; compare con `count(*)` en la propia prueba.
- **Realtime sin publicación** — la tabla `notifications` debe estar en la publicación `supabase_realtime` (lo hace la migración de `-- §4.10`); sin eso la campana no recibe nada.
- **Transición desde la UI sin pasar por la base** — nunca valide transiciones solo en TypeScript; el trigger es la autoridad.
- **`CRON_SECRET` corta** — `cronEnv()` exige ≥ 16 caracteres; el valor local lo escribe `pnpm db:env`.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-33-orders-schema` … `step-41-portal-faults`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` ya contiene `CRON_SECRET`, `EMAIL_TRANSPORT`, `RESEND_API_KEY` y `RESEND_DEFAULT_FROM` (vino de `workspace/`); no se agregan variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
