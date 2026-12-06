# Epic 04: Catálogos y plantillas

> Después de esta épica existen el catálogo de tipos de equipo y puntos de control, las plantillas de checklist versionadas e inmutables al publicarse, los procedimientos de seguridad versionados con aprobación y ejemplos marcados, y los componentes con vida útil.

| | |
|---|---|
| **Epic id** | `04-catalogs-templates` |
| **Tasks** | `E4-T1` … `E4-T6` |
| **Depends on** | `03-clients-equipment` |
| **Unlocks** | `05-work-orders` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema*, bloque `-- §4.7` (plantillas, seguridad y componentes) y la *Matriz de políticas RLS*. Es la única lectura fuera de esta épica.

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

Las tareas con base de datos necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset`/`pnpm db:test` arrancan Supabase local y escriben `.env.local`. You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_templates.sql, *_safety.sql, *_components.sql   # NEW (T2, T4, T6)
  seed.sql                         # exists — edit en T2 y T4
  tests/database/08_templates.test.sql, 09_safety.test.sql, 10_components.test.sql   # NEW
src/
  lib/validation/catalog.ts        # NEW (T1)
  lib/supabase/database.types.ts   # regenerado
  server/catalog/actions.ts, templates/actions.ts, safety/actions.ts, components/actions.ts   # NEW
  components/templates/step-editor.tsx, safety/example-banner.tsx   # NEW (T3, T5)
  app/(app)/catalog/
    equipment-types/page.tsx, control-points/page.tsx   # NEW (T1)
    templates/page.tsx, templates/[id]/page.tsx         # NEW (T3)
    safety/page.tsx, safety/[id]/page.tsx               # NEW (T5)
    components/page.tsx                                 # NEW (T6)
docs/SAFETY_GOVERNANCE.md          # NEW (T4)
tests/
  unit/catalog-validation.test.ts  # NEW
  e2e/templates.spec.ts, safety.spec.ts   # NEW
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `equipment_types`, `control_points`, `equipment_type_control_points` | lectura/escritura desde la UI | creadas en la épica 03 |
| `maintenance_templates` | `equipment_type_id`, `name`, `version`, `status` draft/active/retired, familia | una activa por familia (índice único); versión activa inmutable (`MM010`) |
| `maintenance_template_steps` | `control_point_id`, `instruction`, `position`, `is_required`, `requires_photo` | solo editables en borrador |
| `safety_procedure_templates` / `_versions` / `_steps` | `maintenance_kind`, tipo de equipo, `is_example`, `status`, `approved_by`, `approved_at`, riesgos; pasos con `step_type`, `is_critical`, `requires_evidence`, `response_type` | aprobada sin `approved_by` → `23514`; aprobar exige `safety.approve` (`MM012`) |
| `component_templates`, `equipment_components`, `component_replacements` | `expected_life_years` (> 0), `cycle`, `life_reference_date` | `replace_component` exige permiso (`MM012`) |

Funciones SQL de esta épica: `publish_template(template_id)`, `approve_safety_version(version_id)`, `usable_safety_version(p_org uuid, p_equipment_type uuid, p_kind maintenance_kind)`, `replace_component(...)`.

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `02-data-security` | guards, clientes Supabase, `toResultError` | ver `CLAUDE.md` |
| `03-clients-equipment` | `equipment_types`, `control_points`, equipos sembrados `TR-001`…`TR-B-001` | tipos `transformer`, `ups`, `generator`, `air_conditioner`, `chiller` |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| SQL `public.usable_safety_version` | `(p_org uuid, p_equipment_type uuid, p_kind maintenance_kind) returns uuid` (null si no hay) | 05 (`create_work_order`) |
| SQL `public.publish_template` | `(p_template uuid) returns uuid` | 05 (pruebas de snapshot) |
| Semilla | plantilla activa "Transformador – preventivo" v1 (org A); procedimiento "EJEMPLO – NO APROBADO · Transformador" aprobado en org A y B | 05, 06, 09 |
| `src/components/safety/example-banner.tsx` → `ExampleBanner` | `({ usable: boolean })` | 06 |

## Conventions that bite in this area

- **Una versión publicada no se edita.** Para cambiarla se crea un borrador (`publish_template` / nueva versión); la orden guarda su propio snapshot (épica 05).
- **Ejemplos de seguridad**: siempre con el texto "EJEMPLO – NO APROBADO"; inutilizables si la organización tiene `allow_example_procedures = false`. El software no certifica la seguridad.
- Reordenar pasos con botones "Subir"/"Bajar" (WCAG 2.5.7), nunca solo arrastrar.
- Los datos de catálogo de producción (plantillas de componentes) van en su migración; los datos de prueba, en `seed.sql`.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E4-T1` — Catálogo: tipos y puntos de control

**Depends on:** `E3-T9` · **Priority:** p0 — metadata for scope cuts, not a running order

`equipmentTypeSchema` (`name`, `code` `^[a-z_]+$`), `controlPointSchema` (`dataType` ∈ number|boolean|text|option|photo; `unit` opcional; `minValue`/`maxValue` solo para `number` con `minValue < maxValue`; `options` ≥ 1 obligatorio para `option`) y `typeControlPointSchema` (`equipmentTypeId`, `controlPointId`, `isNameplate`). Las acciones de catálogo exigen `templates.edit`. La página de puntos de control muestra mínimo/máximo solo para "Número" y opciones solo para "Opción".

**Files**
- `src/app/(app)/catalog/equipment-types/page.tsx` — new
- `src/app/(app)/catalog/control-points/page.tsx` — new
- `src/server/catalog/actions.ts` — new
- `src/lib/validation/catalog.ts` — new
- `tests/unit/catalog-validation.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `controlPointSchema` parses a number point with `minValue` 10 and `maxValue` 5 **THE SYSTEM SHALL** reject it with an error on `maxValue`.
2. **WHEN** `controlPointSchema` parses an option point without options **THE SYSTEM SHALL** reject it with an error on `options`.
3. **WHEN** `equipmentTypeSchema` parses the code `Transformador 2` **THE SYSTEM SHALL** reject it, and the code `tablero_electrico` SHALL be accepted.
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/catalog-validation.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 27: catalog-ui"
git tag step-27-catalog-ui
```

### `E4-T2` — Plantillas de checklist: esquema

**Depends on:** `E4-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new templates` con la parte de `-- §4.7` de `maintenance_templates` y `maintenance_template_steps`, escribiendo en SQL real los triggers `private.guard_template_steps` y `private.guard_template_status` y la función `public.publish_template` tal como los describen sus comentarios, más las políticas (P2 lectura, P1 `templates.edit` escritura). En `seed.sql`, una plantilla `active` "Transformador – preventivo" v1 para `transformer` de org A con un paso por cada punto de control sembrado (resistencia de aislamiento con `requires_photo = true`). La prueba pgTAP cubre `MM010`, la copia en borrador v2, la publicación que retira la v1, `42501` para técnico y 0 filas para admin B.

**Files**
- `supabase/migrations/*_templates.sql` — new
- `supabase/seed.sql` — edit
- `supabase/tests/database/08_templates.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a step of an active template is updated **THE SYSTEM SHALL** raise SQLSTATE `MM010`.
2. **WHEN** `publish_template` is called on an active template **THE SYSTEM SHALL** return a new draft with `version` 2 and a copy of its steps, leaving the active version unchanged.
3. **WHEN** that draft is published **THE SYSTEM SHALL** make it active and set the previous version to `retired`.
4. **WHEN** the seeded technician inserts a template **THE SYSTEM SHALL** raise `42501`, and the admin of org B SHALL see 0 templates of org A.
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
git add -A && git commit -m "step 28: templates-schema"
git tag step-28-templates-schema
```

### `E4-T3` — Plantillas de checklist: UI

**Depends on:** `E4-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

`createTemplate`, `saveSteps(templateId, steps[])` (reemplaza los pasos de un borrador) y `publishTemplate` → `rpc("publish_template")` exigen `templates.edit`; `MM010` → `CONFLICT` "Esta versión ya está publicada. Cree un borrador para editarla.". El editor es `"use client"` con botones "Subir"/"Bajar" accesibles por teclado y, por paso, punto de control, instrucción, "Obligatorio" y "Requiere foto"; queda deshabilitado si la versión no es `draft`. La lista agrupa familias por tipo de equipo con su versión activa y borrador; la página de versión muestra badge "Activa"/"Borrador"/"Retirada", "Publicar" en borradores y "Crear borrador" en la activa.

**Files**
- `src/app/(app)/catalog/templates/page.tsx` — new
- `src/app/(app)/catalog/templates/[id]/page.tsx` — new
- `src/server/templates/actions.ts` — new
- `src/components/templates/step-editor.tsx` — new
- `tests/e2e/templates.spec.ts` — new (no toca la plantilla sembrada: `test.beforeAll` crea con `supabaseAdmin()` en `ORG_A` un tipo de equipo propio, `code` y `name` = `"E2E-" + crypto.randomUUID()`, y una "Plantilla E2E" de ese tipo en `draft` con un paso —el `control_point_id` del primer paso de la plantilla sembrada— que luego pasa a `active`; el spec trabaja sobre esa plantilla)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader opens the active template **THE SYSTEM SHALL** render the step editor disabled.
2. **WHEN** the leader creates a draft, adds a step and publishes it **THE SYSTEM SHALL** list version 2 as the active version on `/catalog/templates`.
3. **WHEN** the seeded technician opens `/catalog/templates` **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/templates.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 29: templates-ui"
git tag step-29-templates-ui
```

### `E4-T4` — Procedimientos de seguridad: esquema

**Depends on:** `E4-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new safety` con la parte de `-- §4.7` de `safety_procedure_*`, escribiendo `private.guard_safety_steps`, `public.approve_safety_version` y `public.usable_safety_version`, más sus políticas. En `seed.sql`: en org A el procedimiento "EJEMPLO – NO APROBADO · Transformador" (`maintenance_kind 'any'`, tipo `transformer`) con una versión `is_example = true` aprobada por el admin A (`approved_by`, `approved_at` directos como postgres), riesgos `{electrical_energy, residual_energy}` y pasos: evaluación de riesgos, LOTO (crítico, evidencia foto), verificación de ausencia de tensión (crítico), EPP; en org B el mismo ejemplo aprobado (org B tiene `allow_example_procedures = false`). `docs/SAFETY_GOVERNANCE.md` en español explica quién redacta (`templates.edit`), quién aprueba (`safety.approve`), versionado inmutable, ejemplos, pasos críticos bloqueantes, "Detener trabajo", trabajo energizado con autorizador calificado y el descargo "El software no certifica la seguridad; la empresa es responsable de sus procedimientos.", con exactamente los encabezados que pide el Verify.

**Files**
- `supabase/migrations/*_safety.sql` — new
- `supabase/seed.sql` — edit
- `supabase/tests/database/09_safety.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `docs/SAFETY_GOVERNANCE.md` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `usable_safety_version` is called for org A with `allow_example_procedures = true` **THE SYSTEM SHALL** return the approved example version, and for org B it SHALL return null.
2. **WHEN** the seeded leader calls `approve_safety_version` **THE SYSTEM SHALL** raise `MM012`.
3. **WHEN** the seeded admin approves a new draft version **THE SYSTEM SHALL** set it to `approved` and set the previously approved version of that template to `retired`.
4. **WHEN** a step of an approved version is updated **THE SYSTEM SHALL** raise `MM010`.
5. **WHEN** `docs/SAFETY_GOVERNANCE.md` is read **THE SYSTEM SHALL** contain the headings `## Roles`, `## Versionado`, `## Procedimientos de ejemplo`, `## Pasos críticos`, `## Detener trabajo` and `## Responsabilidad`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
missing=0; for h in '## Roles' '## Versionado' '## Procedimientos de ejemplo' '## Pasos críticos' '## Detener trabajo' '## Responsabilidad'; do grep -qxF "$h" docs/SAFETY_GOVERNANCE.md || missing=1; done; test "$missing" -eq 0
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 30: safety-schema"
git tag step-30-safety-schema
```

### `E4-T5` — Procedimientos de seguridad: UI

**Depends on:** `E4-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

`createProcedure`, `createVersion(templateId)` (borrador copiando los pasos de la última versión), `saveSafetySteps(versionId, steps[])` y `approveVersion` → `rpc("approve_safety_version")`; `MM012` → `FORBIDDEN` "Solo una persona con permiso de aprobación puede aprobar procedimientos.". `ExampleBanner` tiene borde `--warning`, icono y texto (`--warning-fg`) "EJEMPLO – NO APROBADO. Este procedimiento es una referencia; la empresa debe revisarlo y aprobar su propia versión." y, si la organización no permite ejemplos, "No se puede usar en órdenes.". La página de versión muestra pasos y riesgos; "Aprobar versión" solo con `safety.approve`; tras aprobar, "Aprobada" y el nombre de quien aprobó.

**Files**
- `src/app/(app)/catalog/safety/page.tsx` — new
- `src/app/(app)/catalog/safety/[id]/page.tsx` — new
- `src/server/safety/actions.ts` — new
- `src/components/safety/example-banner.tsx` — new
- `tests/e2e/safety.spec.ts` — new (el ejemplo sembrado solo se lee; no se aprueban versiones del procedimiento sembrado porque aprobar retira la vigente y cambiaría los pasos que copian las órdenes de otros specs: `test.beforeAll` crea con `supabaseAdmin()` en `ORG_A` un tipo de equipo propio sin equipos y un "Procedimiento E2E" de ese tipo, y la creación de versión, el botón oculto para el líder y la aprobación del admin se prueban sobre él)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded example procedure is rendered **THE SYSTEM SHALL** show the banner text "EJEMPLO – NO APROBADO".
2. **WHEN** the seeded leader opens a draft version **THE SYSTEM SHALL** not render the "Aprobar versión" button.
3. **WHEN** the seeded admin approves that version **THE SYSTEM SHALL** show the status "Aprobada" and the approver's name.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/safety.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 31: safety-ui"
git tag step-31-safety-ui
```

### `E4-T6` — Componentes: esquema y plantillas

**Depends on:** `E4-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new components` con la parte de `-- §4.7` de `component_templates`, `equipment_components` y `component_replacements`, escribiendo `public.replace_component`, más sus políticas; al final de la migración, la semilla de catálogo para toda organización con tipo `transformer` ("Aceite dieléctrico" 10 años, "Bushings" 25 años) — va en la migración porque es dato de catálogo, también en producción. La prueba pgTAP cubre reemplazo (fila de historial, `cycle` 2, `life_reference_date`), visibilidad P3 por cliente, `MM012` para técnico y `23514` con `expected_life_years = 0`. La página lista plantillas de componentes por tipo; las acciones exigen `templates.edit` o `equipment.edit`.

**Files**
- `supabase/migrations/*_components.sql` — new
- `supabase/tests/database/10_components.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/app/(app)/catalog/components/page.tsx` — new
- `src/server/components/actions.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `replace_component` is called by the seeded admin **THE SYSTEM SHALL** insert one `component_replacements` row, increment `cycle` and set `life_reference_date` to the replacement date.
2. **WHEN** `cliente.jefe@demo.mmi.test` selects the components of equipment 1 **THE SYSTEM SHALL** return them, and `cliente2.jefe@demo.mmi.test` SHALL get 0 rows.
3. **WHEN** the seeded technician calls `replace_component` **THE SYSTEM SHALL** raise `MM012`.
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
git add -A && git commit -m "step 32: components-schema"
git tag step-32-components-schema
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** `pnpm db:reset` and `pnpm db:test` run **THE SYSTEM SHALL** exit 0 with the templates, safety and components pgTAP files passing.
2. **WHEN** an active template or approved safety version is edited **THE SYSTEM SHALL** raise `MM010`, as those files assert.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/templates.spec.ts tests/e2e/safety.spec.ts
```

## Pitfalls

- **Índice único de "una activa por familia"** — publicar debe retirar la anterior en la misma transacción o el índice falla.
- **Ejemplo en org B** — existe y está aprobado, pero `usable_safety_version` devuelve null porque org B no permite ejemplos: es lo que hace fallar con `MM004` la orden de org B en la épica 05.
- **Semilla de componentes en `seed.sql`** — no: va en la migración porque es catálogo.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-27-catalog-ui` … `step-32-components-schema`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
