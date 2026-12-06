# Epic 07: Comercial

> Después de esta épica existen repuestos con costo separado del precio, repuestos usados en el wizard, cotizaciones con IVA, PDF y aprobación del cliente, autorización directa, mano de obra con costos visibles solo para `costs.view`, registro de facturación no fiscal y vencimiento diario de cotizaciones.

| | |
|---|---|
| **Epic id** | `07-commercial` |
| **Tasks** | `E7-T1` … `E7-T7` |
| **Depends on** | `06-technician-app` |
| **Unlocks** | `08-extensions` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloque `-- §4.12`) y la *Matriz de políticas RLS*. Es la única lectura fuera de esta épica.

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
  migrations/*_parts.sql, *_quotes.sql, *_labor_costs.sql, *_quote_expiry.sql   # NEW
  tests/database/18_parts … 21_quote_expiry.test.sql                             # NEW
src/
  lib/money/tax.ts                 # NEW (T3)
  lib/pdf/quote.tsx                # NEW (T5)
  lib/supabase/database.types.ts   # regenerado
  server/parts/actions.ts, tech/parts-actions.ts, quotes/actions.ts,
         quotes/portal-actions.ts, costs/actions.ts      # NEW
  components/tech/parts-step.tsx   # NEW (T2)
  components/tech/tech-wizard.tsx  # exists — edit en T2
  app/
    (app)/parts/page.tsx           # NEW (T1)
    (app)/quotes/page.tsx, quotes/new/page.tsx, quotes/[id]/page.tsx   # NEW (T4)
    (app)/orders/[id]/costs/page.tsx   # NEW (T6)
    api/v1/quotes/[id]/pdf/route.ts    # NEW (T5)
    api/cron/daily/route.ts        # exists — edit en T7
    (portal)/portal/quotes/[id]/page.tsx   # NEW (T5)
tests/
  unit/tax.test.ts                 # NEW
  unit/cron-route.test.ts          # exists — edit en T7
  e2e/tech-parts.spec.ts, quotes.spec.ts, quote-approval.spec.ts   # NEW
  e2e/helpers.ts                   # exists (workspace) — startedOrder, createCorrectiveOrder, sentQuote
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `parts`, `part_costs` | `code`, `name`, `unit`, `sale_price`, `currency`; `unit_cost` | costo legible solo con `costs.view` o `parts.view_cost` |
| `work_order_parts`, `work_order_part_costs` | `quantity`, `unit_price_at_time`; `unit_cost` (snapshot) | `snapshot_part_cost` copia precio y costo vigentes |
| `quotes`, `quote_items`, `quote_approvals`, `work_authorizations` | `number` (`COT-AAAA-NNNNNN`), `status` draft/sent/approved/rejected/expired, `valid_until`, `subtotal`, `tax`, `total`, ítems con `is_tax_exempt`; decisiones; autorización directa con `energized` y autorizador calificado | `recalc_quote_totals`; `decide_quote` (`MM012`, `MM009`); ítems de cotización enviada inmutables (`MM010`); energizado sin autorizador → `23514` |
| `user_cost_rates`, `work_order_labor`, `work_order_labor_costs`, `order_cost_summary`, `billing_records` | tarifa por hora, horas, snapshot de costo, vista de costos, registro no fiscal | todo invisible sin `costs.view` |
| `expire_quotes(p_today date) returns int` | vence cotizaciones `sent` con `valid_until < p_today` | security definer, solo `service_role` |

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `06-technician-app` | `TechWizard`, `registerPdfFonts`/`pdfFontFamily`, `renderNotice` | ver épica 06 |
| `05-work-orders` | `transitionOrder`, `deliverPendingNotifications`, cron diario | ver épica 05 |
| `03-clients-equipment` | `quotePdfPath(org, client, quote)` | primer segmento = organización |
| `workspace/` | `tests/e2e/helpers.ts` → `startedOrder()`, `createCorrectiveOrder()`, `sentQuote()` | correctiva en "Esperando aprobación"; cotización enviada al cliente 1 enlazada a ella |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/lib/money/tax.ts` | `computeQuoteTotals(items, taxRate) => { subtotal, tax, total }`, `formatMoney(amount, currency, locale)` | 08, 09 |
| `src/server/costs/actions.ts` | `setCostRate`, `addLabor`, `addBillingRecord` | 09 |
| Vista `order_cost_summary` | costos por orden | 09 (`analytics_costos`) |

## Conventions that bite in this area

- **Costo y precio nunca juntos para quien no tiene permiso**: el técnico ve nombre y cantidad; el líder ve precio pero no costo; solo `costs.view` ve costos y márgenes. La base lo impone (RLS), la UI lo refleja.
- Los valores de una orden son snapshots: cambiar precio, costo o tarifa después no altera lo registrado.
- IVA por organización (`tax_rate`), redondeo a 2 decimales por suma; `computeQuoteTotals` replica exactamente el trigger.
- Montos en CRC con `Intl.NumberFormat("es-CR")` (símbolo "₡").
- La facturación es un registro no fiscal; la factura electrónica se emite fuera de MMI y la interfaz lo dice.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E7-T1` — Repuestos con costo separado

**Depends on:** `E6-T9` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new parts` con la parte de `-- §4.12` de `parts`, `part_costs`, `work_order_parts`, `work_order_part_costs` y el trigger `private.snapshot_part_cost` (BEFORE y AFTER INSERT) en SQL, más sus políticas. La prueba crea como admin A el repuesto `FUS-10A` (precio 2500, costo 1200) y cubre visibilidad del costo (líder 0 filas, admin sí), snapshot al insertar en una orden `in_progress` del técnico 1, persistencia del snapshot tras cambiar precio/costo, 0 filas de `work_order_part_costs` para el técnico, `42501` para técnico 2 y 0 repuestos para `cliente.jefe`. `/parts` (`requireInternal("templates.edit")`) muestra "Costo unitario" solo con `costs.view` o `parts.view_cost`; `savePart` hace upsert en `part_costs` solo si el usuario puede.

**Files**
- `supabase/migrations/*_parts.sql` — new
- `supabase/tests/database/18_parts.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/app/(app)/parts/page.tsx` — new
- `src/server/parts/actions.ts` — new (`savePart`, `deactivatePart`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader selects from `part_costs` **THE SYSTEM SHALL** return 0 rows, while the seeded admin SHALL see the cost.
2. **WHEN** the assigned technician adds a part to an in-progress order **THE SYSTEM SHALL** copy the current sale price into `unit_price_at_time` and the current cost into `work_order_part_costs`.
3. **WHEN** the part's price and cost change afterwards **THE SYSTEM SHALL** keep the values stored on the order unchanged.
4. **WHEN** the technician selects from `work_order_part_costs` **THE SYSTEM SHALL** return 0 rows, and an unassigned technician inserting into that order SHALL raise `42501`.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0 and `pnpm build` SHALL exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 51: parts"
git tag step-51-parts
```

### `E7-T2` — Repuestos usados en el wizard

**Depends on:** `E7-T1` · **Priority:** p1 — metadata for scope cuts, not a running order

`listParts(orderId)` (catálogo activo, sin costo ni precio), `addOrderPart(orderId, partId, quantity)` (cantidad > 0 con hasta 2 decimales) y `removeOrderPart(id)` (`is_active = false`); orden no `in_progress` → `FORBIDDEN` "La orden no está en progreso.". `PartsStep` busca por código o nombre, pide cantidad con teclado decimal y lista "nombre × cantidad" con "Quitar"; nunca muestra costos ni precios. El wizard agrega el paso "Repuestos" entre "Actividades" y "Cierre". El spec crea `FUS-10A` "Fusible 10A" con `supabaseAdmin()` y usa `startedOrder()`.

**Files**
- `src/components/tech/parts-step.tsx` — new
- `src/server/tech/parts-actions.ts` — new
- `src/components/tech/tech-wizard.tsx` — edit: paso "Repuestos"
- `tests/e2e/tech-parts.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the assigned technician adds 2 units of "Fusible 10A" **THE SYSTEM SHALL** list "Fusible 10A × 2" in the parts step after reload.
2. **WHEN** the parts step is rendered **THE SYSTEM SHALL** not show the part's cost 1200 or sale price 2500.
3. **WHEN** a used part is removed **THE SYSTEM SHALL** drop it from the list after reload.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/tech-parts.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 52: tech-parts"
git tag step-52-tech-parts
```

### `E7-T3` — Cotizaciones: esquema y aprobación

**Depends on:** `E7-T2` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new quotes` con la parte de `-- §4.12` de `quotes`, `quote_items`, `quote_approvals`, `work_authorizations`, las FKs de `work_orders`, `private.recalc_quote_totals`, el número con `private.next_number(org, 'quote', 'COT')` en un trigger BEFORE INSERT, `public.decide_quote`, `public.authorize_work` y el reemplazo de `private.validate_transition()` (con la verificación de cotización aprobada), más sus políticas. La prueba calcula `subtotal`, `tax` y `total` en el propio test con la fórmula de `-- §4.12` (2 × 1000 gravado + 1 × 500 exento al 13 %) y cubre número `COT-`, visibilidad del cliente según estado, aprobación que pasa la orden a `approved`, `MM012`, `MM009`, `MM010` y `23514`. `computeQuoteTotals` usa el mismo redondeo (2 decimales, por suma); `formatMoney(1500, "CRC", "es")` contiene "₡".

**Files**
- `supabase/migrations/*_quotes.sql` — new
- `supabase/tests/database/19_quotes.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/lib/money/tax.ts` — new
- `tests/unit/tax.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** quote items 2 × 1000 taxable and 1 × 500 exempt are stored with a 13 % tax rate **THE SYSTEM SHALL** set `subtotal`, `tax` and `total` equal to the values computed in the test from the §4.12 formula, and `computeQuoteTotals` SHALL return the same three values.
2. **WHEN** `cliente.jefe@demo.mmi.test` approves a sent quote linked to an order awaiting approval **THE SYSTEM SHALL** set the quote to `approved` and the order to `approved` with its `quote_id`.
3. **WHEN** a client user without `quotes.approve` decides a quote **THE SYSTEM SHALL** raise `MM012`, and an expired quote SHALL raise `MM009`.
4. **WHEN** `authorize_work` records energized work without a qualified authorizer **THE SYSTEM SHALL** raise `23514`.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

(La fórmula: `subtotal` = suma de `quantity × unit_price` de todos los ítems; `tax` = suma de los ítems gravados × `tax_rate` / 100; `total` = `subtotal + tax`; cada valor redondeado a 2 decimales. Es la que escribe `recalc_quote_totals` en `-- §4.12`.)

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/tax.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 53: quotes-schema"
git tag step-53-quotes-schema
```

### `E7-T4` — Cotizaciones: UI y autorización directa

**Depends on:** `E7-T3` · **Priority:** p1 — metadata for scope cuts, not a running order

`createQuote` (cliente, orden/equipo opcional, descripción, moneda, `validUntil` por defecto hoy + 15 días en America/Costa_Rica), `saveQuoteItems`, `sendQuote` (exige `quotes.send`; `status = 'sent'`, `sent_at`; notificaciones `in_app` y `email` `quote_pending` para los usuarios del cliente con `quotes.approve`, con `payload` de `renderNotice` — "Tiene una cotización nueva por aprobar: <número>." y botón a `/portal/quotes/<id>` — y `deliverPendingNotifications`), `authorizeWork(orderId, data)` → `rpc("authorize_work")` y transición a `approved`. `/quotes` lista con estados "Borrador", "Enviada", "Aprobada", "Rechazada", "Vencida". `/quotes/new?order=<id>` ofrece además "Registrar autorización directa" (quién autoriza, fecha y hora, texto aceptado, evidencia, "Trabajo energizado" que exige "Autorizador calificado": "Indique el autorizador calificado."). `/quotes/[id]` edita ítems en borrador con totales en vivo de `computeQuoteTotals` y "Enviar al cliente".

**Files**
- `src/app/(app)/quotes/page.tsx` — new (`requireInternal("quotes.create")`)
- `src/app/(app)/quotes/new/page.tsx` — new
- `src/app/(app)/quotes/[id]/page.tsx` — new
- `src/server/quotes/actions.ts` — new
- `tests/e2e/quotes.spec.ts` — new (usa `createCorrectiveOrder()` e importa `computeQuoteTotals` con ruta relativa `../../src/lib/money/tax`, nunca `@/`; `tax.ts` no importa nada con `@/`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader adds the items 2 × 1000 taxable and 1 × 500 exempt **THE SYSTEM SHALL** display the subtotal, tax and total returned by `computeQuoteTotals` for those items.
2. **WHEN** "Enviar al cliente" is pressed **THE SYSTEM SHALL** show the status "Enviada" and create a `quote_pending` notification for each client user with `quotes.approve`.
3. **WHEN** a direct authorization marked as energized work has no qualified authorizer **THE SYSTEM SHALL** show "Indique el autorizador calificado."
4. **WHEN** a complete direct authorization is registered **THE SYSTEM SHALL** show the order status "Aprobada".

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/quotes.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 54: quotes-ui"
git tag step-54-quotes-ui
```

### `E7-T5` — PDF de cotización y aprobación en el portal

**Depends on:** `E7-T4` · **Priority:** p1 — metadata for scope cuts, not a running order

`quote.tsx` es un documento A4 con `registerPdfFonts()`/`pdfFontFamily`: encabezado, número, cliente, descripción, ítems, subtotal, IVA, total, vigencia y "Documento no fiscal. La factura electrónica se emite por el sistema de facturación de la empresa.". El handler (`runtime = "nodejs"`, `dynamic = "force-dynamic"`) lee la cotización con el cliente de sesión (invisible → 404), genera y sube el PDF con el cliente admin a `quotePdfPath` si `pdf_path` es nulo, y redirige 302 a una URL firmada de 5 minutos. `decideQuote(quoteId, decision, comment)` exige comentario al rechazar ("Indique el motivo del rechazo."), llama `rpc("decide_quote")`, traduce `MM009` a "Esta cotización venció. Solicite una nueva." y notifica `in_app` al creador. La página del portal (`requireClient("portal.quotes")`) muestra detalle, "Descargar PDF" y, solo con `quotes.approve`, "Aprobar"/"Rechazar".

**Files**
- `src/lib/pdf/quote.tsx` — new
- `src/app/api/v1/quotes/[id]/pdf/route.ts` — new
- `src/app/(portal)/portal/quotes/[id]/page.tsx` — new
- `src/server/quotes/portal-actions.ts` — new
- `tests/e2e/quote-approval.spec.ts` — new (usa `sentQuote()`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `cliente.jefe@demo.mmi.test` requests the quote PDF **THE SYSTEM SHALL** redirect to a signed URL whose body starts with `%PDF-`.
2. **WHEN** the quote is rejected without a comment **THE SYSTEM SHALL** show "Indique el motivo del rechazo."
3. **WHEN** `cliente.jefe@demo.mmi.test` approves the quote **THE SYSTEM SHALL** show "Aprobada" and set the linked order to `approved`.
4. **WHEN** `cliente2.jefe@demo.mmi.test` opens the quote **THE SYSTEM SHALL** render the not-found page, and `cliente.resp@demo.mmi.test` SHALL not see the approve and reject buttons.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/quote-approval.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 55: quote-approval"
git tag step-55-quote-approval
```

### `E7-T6` — Mano de obra, costos y facturación

**Depends on:** `E7-T5` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new labor_costs` con la parte de `-- §4.12` de `user_cost_rates`, `work_order_labor`, `work_order_labor_costs` (trigger `private.snapshot_labor_cost`), la vista `order_cost_summary` y `billing_records`, más sus políticas. La prueba calcula `labor_cost` esperado (horas × tarifa anterior) en el propio test y cubre snapshot de tarifa, 0 filas para líder, control, técnico y `cliente.jefe`, y auditoría de tarifas invisible sin `costs.view`. `/orders/[id]/costs` (`requireInternal("costs.view")`) muestra precio de repuestos, costo de repuestos, mano de obra y margen con `formatMoney`, "Registrar horas" (`orders.assign`) y tarifas editables. `addBillingRecord` exige referencia de factura externa ("Registro no fiscal").

**Files**
- `supabase/migrations/*_labor_costs.sql` — new
- `supabase/tests/database/20_costs.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/app/(app)/orders/[id]/costs/page.tsx` — new
- `src/server/costs/actions.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** labor hours are recorded **THE SYSTEM SHALL** snapshot the technician's current hourly cost, and a later rate change SHALL not alter the stored snapshot.
2. **WHEN** the seeded admin reads `order_cost_summary` **THE SYSTEM SHALL** return `labor_cost` equal to hours times the snapshotted rate.
3. **WHEN** the seeded leader, control user, technician or a client user reads `order_cost_summary`, `user_cost_rates` or `billing_records` **THE SYSTEM SHALL** return 0 rows.
4. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0 and `pnpm build` SHALL exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 56: labor-costs"
git tag step-56-labor-costs
```

### `E7-T7` — Vencimiento de cotizaciones y reintento de correos

**Depends on:** `E7-T6` · **Priority:** p1 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new quote_expiry` con `public.expire_quotes` (comentario "paso 57" de `-- §4.12`), `revoke execute … from authenticated` y `grant … to service_role`. La prueba crea dos cotizaciones `sent` (vencida ayer y vigente hoy) y una `draft` vencida, y comprueba que solo la primera vence, que una segunda llamada devuelve 0 y que `authenticated` recibe `42501`. El cron diario llama además `rpc("expire_quotes", { p_today })` y `deliverPendingNotifications(admin)` y responde `{ ok: true, data: { suggestions, expiredQuotes, emailsSent } }`; la prueba unitaria simula `@/lib/email/send` (resuelve 2) y afirma ambas llamadas a `rpc`. `pnpm db:types` regenera los tipos (el cron llama `expire_quotes` con `rpc` tipado). La página `/billing` se construye en `E8-T3` (paso 60) para respetar el límite de 5 archivos.

**Files**
- `supabase/migrations/*_quote_expiry.sql` — new
- `supabase/tests/database/21_quote_expiry.test.sql` — new
- `src/app/api/cron/daily/route.ts` — edit
- `tests/unit/cron-route.test.ts` — edit
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `expire_quotes` runs **THE SYSTEM SHALL** set to `expired` only the sent quotes whose `valid_until` is before the given date, and a second run SHALL return 0.
2. **WHEN** an authenticated user calls `expire_quotes` **THE SYSTEM SHALL** raise `42501`.
3. **WHEN** `GET /api/cron/daily` runs with the correct secret **THE SYSTEM SHALL** call `compute_preventive_suggestions` and `expire_quotes` and return `suggestions`, `expiredQuotes` and `emailsSent` from their results.
4. **WHEN** `pnpm db:test`, `pnpm test tests/unit/cron-route.test.ts` and `pnpm build` run **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/cron-route.test.ts
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 57: quote-expiry"
git tag step-57-quote-expiry
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** a corrective order receives a sent quote and the client approves it in the portal **THE SYSTEM SHALL** set both the quote and the order to approved, as the quote approval spec asserts.
2. **WHEN** a user without `costs.view` reads any cost table or view **THE SYSTEM SHALL** return 0 rows, as the parts and costs pgTAP files assert.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/tech-parts.spec.ts tests/e2e/quotes.spec.ts tests/e2e/quote-approval.spec.ts
```

## Pitfalls

- **Totales distintos en UI y base** — `computeQuoteTotals` debe redondear igual que el trigger; la prueba unitaria y la pgTAP usan el mismo caso.
- **Mostrar el precio al técnico** — el paso de repuestos no muestra precio ni costo; el spec busca "1200" y "2500" en el texto de la página.
- **Cron que cuenta correos como errores** — `deliverPendingNotifications` devuelve cuántos envió; un fallo de Resend no rompe el cron.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-51-parts` … `step-57-quote-expiry`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
