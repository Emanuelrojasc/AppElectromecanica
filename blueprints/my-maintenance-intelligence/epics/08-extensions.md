# Epic 08: Extensiones

> Después de esta épica existen viáticos con comprobante, revisión por el líder y exportación; vida útil de componentes con semáforo y reemplazos; y calificaciones de servicio y reclamos con folio, plazo y línea de tiempo.

| | |
|---|---|
| **Epic id** | `08-extensions` |
| **Tasks** | `E8-T1` … `E8-T6` |
| **Depends on** | `07-commercial` |
| **Unlocks** | `09-analytics-launch` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloques `-- §4.13` y `-- §4.14`) y la *Matriz de políticas RLS*. Es la única lectura fuera de esta épica.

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

Las tareas con base de datos y E2E necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset` arranca Supabase local y escribe `.env.local`. You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_expenses.sql, *_quality.sql            # NEW
  tests/database/22_expenses.test.sql, 23_quality.test.sql   # NEW
src/
  lib/validation/expenses.ts       # NEW (T2)
  lib/lifespan/compute.ts          # NEW (T4)
  lib/supabase/database.types.ts   # regenerado
  components/expenses/expense-form.tsx   # NEW (T2)
  server/expenses/actions.ts, expenses/review-actions.ts,
         components/replace-actions.ts, quality/actions.ts   # NEW
  app/
    (app)/tech/expenses/page.tsx           # NEW (T2)
    (app)/expenses/review/page.tsx         # NEW (T3)
    api/v1/exports/expenses/route.ts       # NEW (T3)
    (app)/billing/page.tsx                 # NEW (T3)
    (app)/equipment/[id]/components/page.tsx   # NEW (T4)
    (portal)/portal/orders/[id]/rate/page.tsx  # NEW (T6)
    (app)/complaints/page.tsx, complaints/[id]/page.tsx   # NEW (T6)
tests/
  unit/expenses-validation.test.ts, lifespan.test.ts   # NEW
  e2e/expenses.spec.ts, components.spec.ts, quality.spec.ts   # NEW
  e2e/helpers.ts                   # exists (workspace) — createPreventiveOrder, acceptedOrder
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `expense_categories` | 7 categorías sembradas por organización (trigger de siembra y relleno) | |
| `expenses`, `expense_receipts`, `expense_reviews` | `work_order_id`, `category_id`, `spent_on`, `vendor`, `amount`, `currency`, `status` draft/submitted/approved/rejected/corrected, `reimbursable`, `billable`, `client_request_id` (único por usuario) | `private.guard_expense_review`: revisar un gasto propio → `MM003`; rechazo sin motivo → `23514`; editar un rechazado → `corrected` |
| Bucket `expense-receipts` | lectura del autor, del líder de la orden con `expenses.approve` y del rol `admin` con `expenses.approve` | `receiptPath(org, order, uuid, "jpg")` |
| `equipment_components`, `component_replacements` | `installed_on`, `life_reference_date`, `expected_life_years`; `replace_component` RPC | ya existen (épica 04); aquí se agrega la UI |
| `service_ratings` | `score` 1–5, `comment`, único por orden y usuario | `private.guard_rating`: orden no `accepted` → `MM002`; `update` → `MM010` |
| `service_complaints`, `complaint_events` | `folio` `RC-AAAA-NNNNNN`, `category`, `description`, `status`, `assigned_to`, `due_at` = `created_at` + `complaint_target_hours` | cada cambio de `status`/`assigned_to` crea un evento y notifica `complaint_assigned` |

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `06-technician-app` | `compressImage`, `receiptPath`, paso de evidencia | ver épica 06 |
| `04-catalogs-templates` | `addEquipmentComponent` (paso 32), `replace_component` | ver épica 04 |
| `07-commercial` | `formatMoney`; `addBillingRecord` (paso 56) | montos con "₡"; registro de facturación no fiscal |
| `workspace/` | `tests/e2e/helpers.ts` → `createPreventiveOrder({ lead, crew })`, `acceptedOrder()` | orden programada con líder y cuadrilla; orden del cliente 1 en `accepted` |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/lib/lifespan/compute.ts` | `lifespanStatus({ installedOn, lifeReferenceDate, expectedLifeYears, today, warnPct, criticalPct }) => { level, pctConsumed?, estimatedReplacement?, levelLabel }` | 09 (`analytics_vida_util` replica los umbrales) |
| `src/lib/validation/expenses.ts` | `expenseSchema`, `reviewSchema` | 09 |
| Tablas `expenses`, `service_ratings` | columnas de arriba | 09 (`analytics_gastos`, `analytics_calificaciones`) |

## Conventions that bite in this area

- `client_request_id` se genera **una vez por formulario**: reintentar el envío sin conexión no duplica el gasto; `23505` nunca llega al usuario, la acción devuelve el gasto existente.
- Nadie aprueba su propio gasto (`MM003`), ni siquiera el admin.
- El semáforo de vida útil es texto + color de §7, nunca solo color.
- La calificación es inmutable; un reclamo, no.
- CSV con BOM UTF-8; el encabezado se compara sin BOM.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E8-T1` — Viáticos: esquema

**Depends on:** `E7-T7` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new expenses` con el bloque `-- §4.13` (categorías con trigger de siembra y relleno, `expenses`, `expense_receipts`, `expense_reviews`, `private.guard_expense_review`, el trigger de corrección), las políticas de la matriz y las de Storage del bucket `expense-receipts`. La prueba usa una orden de org A con líder A como líder asignado y técnico 1 en la cuadrilla, y cubre: 7 categorías sembradas, alta del técnico asignado (`lives_ok`) y no asignado (`42501`), `client_request_id` repetido (`23505`), técnico 2 sin ver gastos ajenos, aprobación del líder, rechazo sin motivo (`23514`), revisión del propio gasto (`MM003`), control A revisando (`42501`) y edición de un rechazado → `corrected`.

**Files**
- `supabase/migrations/*_expenses.sql` — new
- `supabase/tests/database/22_expenses.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the assigned technician records an expense on their order **THE SYSTEM SHALL** accept it, and on an unassigned order it SHALL raise `42501`.
2. **WHEN** the same `client_request_id` is submitted twice by one user **THE SYSTEM SHALL** raise `23505`.
3. **WHEN** the order's lead with `expenses.approve` approves the expense **THE SYSTEM SHALL** set it to `approved`, and a user reviewing their own expense SHALL get `MM003`.
4. **WHEN** a rejected expense is edited by its author **THE SYSTEM SHALL** set its status to `corrected`.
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
git add -A && git commit -m "step 58: expenses-schema"
git tag step-58-expenses-schema
```

### `E8-T2` — Viáticos del técnico

**Depends on:** `E8-T1` · **Priority:** p1 — metadata for scope cuts, not a running order

`expenseSchema` (`workOrderId` uuid, `categoryId` uuid, `spentOn` no futura, `vendor` opcional, `amount` > 0 con 2 decimales máximo, `currency` CRC|USD, `notes` opcional, `reimbursable`, `billable`, `clientRequestId` uuid) y `reviewSchema` (`decision`, `reason` obligatorio si `rejected`). Acciones `submitExpense` (inserta o devuelve la existente por `client_request_id`), `requestReceiptUpload(expenseId)` (URL firmada a `receiptPath`), `attachReceipt`, `updateRejectedExpense`. El formulario usa react-hook-form + `zodResolver(expenseSchema)`, genera `clientRequestId` con `crypto.randomUUID()` una sola vez y comprime la foto con `compressImage`. `/tech/expenses` (`requireInternal("expenses.create")`) lista mis gastos con estado ("Borrador", "Enviado", "Aprobado", "Rechazado" con motivo, "Corregido").

**Files**
- `src/app/(app)/tech/expenses/page.tsx` — new
- `src/components/expenses/expense-form.tsx` — new
- `src/server/expenses/actions.ts` — new
- `src/lib/validation/expenses.ts` — new
- `tests/unit/expenses-validation.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `expenseSchema` parses an amount of 0 or with 3 decimals **THE SYSTEM SHALL** reject it with an error on `amount`.
2. **WHEN** `expenseSchema` parses a `spentOn` date in the future **THE SYSTEM SHALL** reject it with an error on `spentOn`.
3. **WHEN** `reviewSchema` parses a rejection without a reason **THE SYSTEM SHALL** reject it with an error on `reason`.
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/expenses-validation.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 59: expenses-tech"
git tag step-59-expenses-tech
```

### `E8-T3` — Revisión y exportación de viáticos; facturación

**Depends on:** `E8-T2` · **Priority:** p1 — metadata for scope cuts, not a running order

`reviewExpense(expenseId, decision, reason?)` inserta `expense_reviews` (el trigger aplica la decisión; `MM003` → "No puede aprobar un gasto propio.") y al rechazar notifica `in_app` `expense_returned` al autor. `/expenses/review` (`requireInternal("expenses.approve")`) muestra gastos `submitted` y `corrected` con enlace firmado al comprobante y "Aprobar"/"Rechazar". La exportación (`runtime = "nodejs"`, `GET ?format=csv|xlsx&from=&to=`, permiso `expenses.export`) escribe las columnas en este orden exacto: `numero_orden,categoria,fecha,proveedor,monto,moneda,estado,reembolsable,facturable,tecnico`, CSV con BOM y `Content-Disposition: attachment; filename="viaticos-<from>-<to>.csv"`, XLSX con `write-excel-file`. `/billing` (`requireInternal("costs.view")`, se trasladó aquí desde `E7-T7` para respetar el límite de 5 archivos) lista órdenes `accepted` sin `billing_records` y los registros, con un formulario que llama `addBillingRecord` (paso 56) y la leyenda "Registro no fiscal: la factura electrónica se emite fuera de MMI.". El spec usa `createPreventiveOrder({ lead: USERS.leader, crew: [USERS.tech1] })` y un gasto "Peajes" de 1500, y al final admin A abre `/billing` y ve la leyenda.

**Files**
- `src/app/(app)/expenses/review/page.tsx` — new
- `src/server/expenses/review-actions.ts` — new
- `src/app/api/v1/exports/expenses/route.ts` — new
- `src/app/(app)/billing/page.tsx` — new
- `tests/e2e/expenses.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the order's lead rejects an expense without a reason **THE SYSTEM SHALL** show "Indique el motivo del rechazo.", and with a reason the author SHALL see "Rechazado" and the reason.
2. **WHEN** the author corrects the rejected expense and the lead approves it **THE SYSTEM SHALL** show "Aprobado" to the author.
3. **WHEN** the seeded admin downloads the CSV export **THE SYSTEM SHALL** return a first line equal to `numero_orden,categoria,fecha,proveedor,monto,moneda,estado,reembolsable,facturable,tecnico`.
4. **WHEN** the seeded technician requests the export **THE SYSTEM SHALL** respond 403.
5. **WHEN** the seeded admin opens `/billing` **THE SYSTEM SHALL** show "Registro no fiscal: la factura electrónica se emite fuera de MMI."

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/expenses.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 60: expenses-review"
git tag step-60-expenses-review
```

### `E8-T4` — Vida útil de componentes

**Depends on:** `E8-T3` · **Priority:** p1 — metadata for scope cuts, not a running order

`lifespanStatus`: referencia = `lifeReferenceDate ?? installedOn`; sin referencia o sin vida → `{ level: "unknown" }`; `pctConsumed` = días transcurridos / (vida × 365.25) × 100 redondeado a 1 decimal; `estimatedReplacement` = referencia + vida; `green` < `warnPct` ≤ `yellow` < `criticalPct` ≤ `red`; `levelLabel` es/en ("Verde – en vida útil", "Amarillo – planificar reemplazo", "Rojo – reemplazo recomendado", "Sin datos"). `replaceComponent(componentId, replacedOn, reason, evidencePath?)` → `rpc("replace_component")` con `equipment.edit`. `/equipment/[id]/components` (`requireInternal("equipment.view")`) muestra semáforo, "Agregar componente", "Registrar reemplazo" e historial. El spec agrega "Aceite dieléctrico" a `TR-001`, instalado hace 9 años y 6 meses con vida 10 años.

**Files**
- `src/lib/lifespan/compute.ts` — new
- `tests/unit/lifespan.test.ts` — new
- `src/app/(app)/equipment/[id]/components/page.tsx` — new
- `src/server/components/replace-actions.ts` — new
- `tests/e2e/components.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `lifespanStatus` computes exactly 70 % and exactly 90 % consumed with the default thresholds **THE SYSTEM SHALL** return `yellow` and `red` respectively, and below 70 % it SHALL return `green`.
2. **WHEN** `lifespanStatus` receives no reference date or no expected life **THE SYSTEM SHALL** return `unknown`.
3. **WHEN** a component installed 9 years and 6 months ago with a 10-year life is added **THE SYSTEM SHALL** show "Rojo – reemplazo recomendado".
4. **WHEN** its replacement is registered today **THE SYSTEM SHALL** show "Verde – en vida útil" and list the replacement in the history.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/lifespan.test.ts
pnpm db:reset
pnpm test:e2e tests/e2e/components.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 61: lifespan"
git tag step-61-lifespan
```

### `E8-T5` — Calificaciones y reclamos: esquema

**Depends on:** `E8-T4` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new quality` con el bloque `-- §4.14` (triggers `private.guard_rating`, el de folio/`due_at`/`client_id` de reclamos y uno que registra en `complaint_events` cada cambio de `status` o `assigned_to` y notifica `in_app` `complaint_assigned`), más las políticas de la matriz. La prueba usa una orden del cliente 1 en `accepted` (creada como `postgres`) y cubre: calificación 5 (`lives_ok`), segunda (`23505`), orden `in_progress` (`MM002`), `update` (`MM010`), técnico 1 sin ver calificaciones ni reclamos, folio `RC-<año>-<6 dígitos>` con `due_at = created_at + complaint_target_hours`, `cliente2.jefe` sin ver reclamos del cliente 1, y dos filas en `complaint_events` más una notificación `complaint_assigned` tras asignar y pasar a `in_review`.

**Files**
- `supabase/migrations/*_quality.sql` — new
- `supabase/tests/database/23_quality.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a client user rates an accepted order of their client **THE SYSTEM SHALL** store the rating, and a second rating by the same user SHALL raise `23505`.
2. **WHEN** a rating targets an order that is not accepted **THE SYSTEM SHALL** raise `MM002`, and updating a rating SHALL raise `MM010`.
3. **WHEN** a client user files a complaint **THE SYSTEM SHALL** assign a folio matching `RC-<year>-<6 digits>` and a `due_at` equal to creation time plus the organization's target hours.
4. **WHEN** the seeded technician selects ratings or complaints **THE SYSTEM SHALL** return 0 rows.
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
git add -A && git commit -m "step 62: quality-schema"
git tag step-62-quality-schema
```

### `E8-T6` — Calificaciones y reclamos: UI

**Depends on:** `E8-T5` · **Priority:** p1 — metadata for scope cuts, not a running order

Acciones `rateService(orderId, score, comment?)`, `fileComplaint(orderId, category, description)` (descripción mínima 10), `assignComplaint(id, userId)`, `changeComplaintStatus(id, status, note)`. `/portal/orders/[id]/rate` (`requireClient("ratings.create")`; orden no `accepted` del cliente → `notFound()`) con un grupo de radio accesible ("1 – Muy malo" … "5 – Excelente"), comentario y "¿Tuvo un problema?" con el formulario de reclamo; mensajes "Gracias por su calificación." y "Reclamo registrado con el folio <folio>.". `/complaints` (`requireInternal("complaints.manage")`) muestra "Vencido" en `--destructive` si `due_at` pasó; `/complaints/[id]` muestra la línea de tiempo, asignación y cambio de estado con nota. El spec usa `acceptedOrder()`.

**Files**
- `src/app/(portal)/portal/orders/[id]/rate/page.tsx` — new
- `src/app/(app)/complaints/page.tsx` — new
- `src/app/(app)/complaints/[id]/page.tsx` — new
- `src/server/quality/actions.ts` — new
- `tests/e2e/quality.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `cliente.jefe@demo.mmi.test` rates an accepted order with 4 **THE SYSTEM SHALL** show "Gracias por su calificación."
2. **WHEN** the client files a complaint **THE SYSTEM SHALL** show "Reclamo registrado con el folio" followed by a folio starting with `RC-`.
3. **WHEN** the seeded admin assigns the complaint and sets it to "En revisión" **THE SYSTEM SHALL** show that change in the complaint timeline.
4. **WHEN** the seeded technician opens `/complaints` **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/quality.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 63: quality-ui"
git tag step-63-quality-ui
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** a technician's expense is rejected, corrected and approved **THE SYSTEM SHALL** show each status to its author, as the expenses spec asserts.
2. **WHEN** a client rates an accepted order and files a complaint **THE SYSTEM SHALL** store both and show the complaint in the internal list, as the quality spec asserts.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/expenses.spec.ts tests/e2e/components.spec.ts tests/e2e/quality.spec.ts
```

## Pitfalls

- **Comparar el CSV con el BOM** — la primera línea se compara después de quitar `﻿`.
- **Fechas relativas en la prueba de vida útil** — "hace 9 años y 6 meses" se calcula en el spec a partir de hoy; nunca una fecha fija.
- **Calificar dos veces desde la UI** — tras calificar, la página muestra el agradecimiento y no vuelve a ofrecer el formulario.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-58-expenses-schema` … `step-63-quality-ui`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
