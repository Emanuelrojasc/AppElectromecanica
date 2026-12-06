# Epic 03: Clientes y equipos

> Después de esta épica existen Storage privado por organización, el alta de organizaciones y su configuración, clientes con sedes y contactos, equipos con datos de placa, y la importación validada fila por fila desde Excel/CSV.

| | |
|---|---|
| **Epic id** | `03-clients-equipment` |
| **Tasks** | `E3-T1` … `E3-T9` |
| **Depends on** | `02-data-security` |
| **Unlocks** | `04-catalogs-templates` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloques `-- §4.4`, `-- §4.5`, `-- §4.6`, `-- §4.9`) y la *Matriz de políticas RLS* debajo de ese SQL. Es la única lectura fuera de esta épica; búsquela por la línea `-- §4.N ·` y copie el bloque literal.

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

Las tareas con base de datos necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset`/`pnpm db:test` arrancan Supabase local (definido por `supabase/config.jsonc`) y escriben `.env.local`. You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_storage.sql, *_clients.sql, *_equipment.sql   # NEW (T1, T3, T6)
  seed.sql                         # exists — edit en T3 y T6
  tests/database/04_storage.test.sql, 05_clients.test.sql, 06_equipment.test.sql, 07_import.test.sql   # NEW
src/
  lib/
    storage/paths.ts               # NEW (T1)
    validation/organizations.ts, clients.ts, sites.ts, equipment.ts   # NEW (T2, T4, T5, T7)
    import/parse.ts, validate.ts, templates.ts   # NEW (T8)
    supabase/database.types.ts     # regenerado
  server/platform/actions.ts, clients/actions.ts, clients/sites-actions.ts, equipment/actions.ts   # NEW
  components/clients/site-form.tsx, contact-form.tsx   # NEW (T5)
  app/
    (app)/platform/organizations/page.tsx, settings/organization/page.tsx   # NEW (T2)
    (app)/clients/page.tsx, clients/[id]/page.tsx   # NEW (T4)
    (app)/equipment/page.tsx, equipment/[id]/page.tsx   # NEW (T7)
    (app)/imports/page.tsx         # NEW (T9)
    api/v1/imports/[entity]/route.ts   # NEW (T9)
  server/users/invite.ts           # exists (02), read-only (T2 reutiliza su lógica)
tests/
  unit/storage-paths.test.ts, clients-validation.test.ts, import.test.ts   # NEW
  e2e/platform-orgs.spec.ts, clients.spec.ts, equipment.spec.ts, imports.spec.ts   # NEW
  fixtures/import/clients.csv      # NEW (T8)
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `storage.buckets` / `storage.objects` | buckets `order-photos`, `signatures`, `expense-receipts`, `reports`, `quotes`, `org-assets`, `imports` | todos privados; primer segmento de la ruta = `organization_id` |
| `organizations` | configuración (IVA, GPS, anticipación, umbrales, remitente) | `guard_org_update` por columna y permiso |
| `clients` | `trade_name`, `legal_name`, `id_type` (fisica/juridica/dimex/nite), `id_number`, `phone`, `billing_email`, `preferred_locale` | unique `(organization_id, id_number)` |
| `client_sites` | `name`, `province` (enum `cr_province`), `canton`, `district`, `address`, `latitude`, `longitude` | FK compuesta al cliente (`23503` entre organizaciones) |
| `client_contacts` | `name`, `position`, `email`, `phone`, `is_primary`, `receives_reports`, `locale`, `site_id` | un primario activo por cliente (`23505`); `receives_reports` exige correo (`23514`) |
| `equipment_types`, `control_points`, `equipment_type_control_points` | 5 tipos sembrados por organización; `data_type`, `unit`, `min_value`, `max_value`, `options`, `is_nameplate` | `min_value < max_value` (`23514`) |
| `equipment`, `equipment_attributes` | `internal_code`, `brand`, `model`, `serial_number`, `installed_on`, `last_maintenance_on`, `preventive_frequency_days`, `status`; valor por punto de control | unique `(organization_id, internal_code)` |
| `public.import_rows(p_org, p_entity, p_rows jsonb)` | inserta un lote en una transacción | exige `imports.run` (`MM012`) |

Datos sembrados que usan las pruebas: clientes `cccccccc-0000-4000-8000-000000000001` "Hospital Central" y `…0002` "Planta Industrial Norte" (org A), `…0003` "Cliente Otra Empresa" (org B); sedes `dddddddd-0000-4000-8000-00000000000N`; usuarios `cliente.jefe@demo.mmi.test` (`…c001`, client_manager, cliente 1), `cliente.resp@demo.mmi.test` (`…c002`, client_responsible, cliente 1), `cliente2.jefe@demo.mmi.test` (`…c003`, client_manager, cliente 2); equipos `eeeeeeee-0000-4000-8000-00000000000N`: `TR-001`, `TR-002`, `TR-003` (sede 1), `UPS-001` (sede 2), `TR-B-001` (org B), todos con `last_maintenance_on = current_date - 30` y frecuencia 180; puntos de control del transformador: tensión primaria kV, resistencia de aislamiento MΩ (mínimo 1000), temperatura de aceite °C (máximo 90), nivel de aceite (opción).

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `02-data-security` | `getSessionContext()`, `requireInternal(permission?)`, `requireClient(permission?)` | sesión, organización activa, `can(code)` |
| `02-data-security` | `createSupabaseServerClient()`, `createSupabaseAdminClient()`, `toResultError`, `fail`, `ok` | RLS activa; service role solo en servidor |
| `02-data-security` | `has_permission`, `apply_standard`, `tests.*` (pgTAP) | patrones RLS P1–P4 |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/lib/storage/paths.ts` | `orgAssetPath`, `orderPhotoPath(org, order, id, ext)`, `signaturePath(org, order, id)`, `receiptPath(org, order, id, ext)`, `reportPath(org, client, order, version, locale)`, `quotePdfPath(org, client, quote)`, `importPath(org, user, id, ext)` | 05–09 |
| `src/lib/validation/clients.ts` → `clientSchema`; `sites.ts` → `siteSchema`, `contactSchema`; `equipment.ts` → `equipmentSchema` | esquemas zod | 03 (importación), 05 |
| `src/lib/import/templates.ts` → `importColumns`, `templateCsv`, `templateXlsx` | columnas por entidad | 09 |

## Conventions that bite in this area

- La identificación costarricense se valida como dígitos sin guiones: física 9, jurídica 10, DIMEX 11 o 12, NITE 10. El formulario quita guiones antes de validar.
- Las listas paginan con `?page=` (desde 1), 25 por página, máximo 100.
- Un recurso de otra organización o cliente se responde con `notFound()` (RLS devuelve 0 filas), nunca con 403.
- Toda subida a Storage va por URL firmada generada en el servidor después de verificar el permiso; rutas siempre con `src/lib/storage/paths.ts`.
- La importación nunca escribe si hay un solo error: valida todo y llama `import_rows` una vez.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E3-T1` — Storage privado

**Depends on:** `E2-T9` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new storage` con el bloque `-- §4.9` (buckets privados y políticas de `storage.objects` que reutilizan las funciones de permisos). La prueba pgTAP cubre los 7 buckets sin ninguno público, escritura del admin A en `org-assets/<orgA>/logo.png`, `42501` para admin B en ese prefijo y para técnico 1 en `imports/<orgA>/…`, y 0 objetos para `anon`. `paths.ts` son funciones puras con el `organization_id` como primer segmento; rechazan segmentos vacíos o con `/` o `..` lanzando `Error("invalid path segment")`.

**Files**
- `supabase/migrations/*_storage.sql` — new
- `supabase/tests/database/04_storage.test.sql` — new
- `src/lib/storage/paths.ts` — new
- `tests/unit/storage-paths.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm db:reset` runs **THE SYSTEM SHALL** create the buckets `order-photos`, `signatures`, `expense-receipts`, `reports`, `quotes`, `org-assets` and `imports`, none of them public.
2. **WHEN** the admin of org A uploads to `org-assets/<orgA>/…` **THE SYSTEM SHALL** accept it, and WHEN the admin of org B writes to the same prefix **THE SYSTEM SHALL** raise SQLSTATE `42501`.
3. **WHEN** `orderPhotoPath` receives an order id containing `/` or `..` **THE SYSTEM SHALL** throw "invalid path segment".
4. **WHEN** `pnpm test tests/unit/storage-paths.test.ts` runs **THE SYSTEM SHALL** assert that every builder returns a path whose first segment is the organization id.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm test tests/unit/storage-paths.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 18: storage"
git tag step-18-storage
```

### `E3-T2` — Alta de organizaciones y configuración

**Depends on:** `E3-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`createOrganizationSchema` (`name`, `slug` `^[a-z0-9]+(-[a-z0-9]+)*$`, `legalName`, `taxId`, `adminEmail`) y `organizationSettingsSchema` (`taxRate` 0–100, `gpsPolicy`, `preventiveLookaheadDays` 0–365, `lifespanWarnPct` < `lifespanCriticalPct`, `complaintTargetHours` > 0, `notifyManagementOnFaultReport`, `allowExampleProcedures`). `createOrganization` exige `profile.is_platform_admin`, inserta con el cliente de sesión (los triggers crean los roles) e invita al primer administrador con el rol `admin` reutilizando la lógica de `src/server/users/invite.ts`. `updateOrganizationSettings` usa el cliente de sesión (`MM011` → `CONFLICT` "No tiene permiso para cambiar ese dato."). `/platform/organizations` responde `notFound()` si no es superadmin (el superadmin es interno sin membresía: el layout lo deja pasar y toda página con permiso le da 404). `/settings/organization` con `org.settings` muestra todos los campos; con solo `preventive.settings`, únicamente "Días de anticipación de preventivos"; sin ninguno, `notFound()`.

**Files**
- `src/app/(app)/platform/organizations/page.tsx` — new
- `src/app/(app)/settings/organization/page.tsx` — new
- `src/server/platform/actions.ts` — new (también `updateEmailSender`, solo superadmin)
- `src/lib/validation/organizations.ts` — new
- `tests/e2e/platform-orgs.spec.ts` — new (aislamiento: `test.beforeAll` lee con `supabaseAdmin()` `gps_policy` y `preventive_lookahead_days` de `ORG_A`; `test.afterAll` restaura `gps_policy = 'optional'` y los días leídos, para que `tech-photos.spec.ts` no herede la política "Obligatoria")

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the platform admin creates the organization "Empresa E2E" with slug `empresa-e2e` **THE SYSTEM SHALL** list it on `/platform/organizations` and the organization SHALL have its 6 system roles.
2. **WHEN** the seeded admin of org A opens `/platform/organizations` **THE SYSTEM SHALL** render the not-found page.
3. **WHEN** the seeded leader opens `/settings/organization` **THE SYSTEM SHALL** show only the preventive look-ahead field, and saving 45 SHALL persist after reload.
4. **WHEN** the seeded admin sets the GPS policy to required **THE SYSTEM SHALL** persist it after reload.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/platform-orgs.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 19: platform-orgs"
git tag step-19-platform-orgs
```

### `E3-T3` — Clientes, sedes, contactos: esquema

**Depends on:** `E3-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new clients` con el bloque `-- §4.4` más las políticas de `clients`/`client_sites`/`client_contacts` de la matriz RLS (P1 `clients.view` para leer, P1 `clients.edit` para escribir, P3 para que el usuario del cliente lea su cliente y sus sedes). En `seed.sql` agregue los clientes, sedes y usuarios de cliente listados arriba: `tests.create_user`, luego `update profiles set user_type = 'client', client_id = …` como postgres, membresía en org A y `user_roles` con `client_manager`/`client_responsible`. La prueba pgTAP cubre aislamiento por organización y por cliente, `42501`, `23503`, `23505` y `23514`.

**Files**
- `supabase/migrations/*_clients.sql` — new
- `supabase/seed.sql` — edit
- `supabase/tests/database/05_clients.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded admin of org A selects from `clients` **THE SYSTEM SHALL** return only the clients of org A.
2. **WHEN** `cliente.jefe@demo.mmi.test` selects from `clients` and `client_sites` **THE SYSTEM SHALL** return only "Hospital Central" and its site, and the seeded technician SHALL get 0 clients.
3. **WHEN** the admin of org B inserts a client into org A **THE SYSTEM SHALL** raise SQLSTATE `42501`.
4. **WHEN** a site of org A references a client of org B **THE SYSTEM SHALL** raise `23503`, and a second active primary contact for one client SHALL raise `23505`.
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
git add -A && git commit -m "step 20: clients-schema"
git tag step-20-clients-schema
```

### `E3-T4` — Clientes: lista, detalle, edición

**Depends on:** `E3-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

`clientSchema`: `tradeName` no vacío; `idType` ∈ fisica|juridica|dimex|nite; `idNumber` según tipo (solo dígitos); `billingEmail` opcional; `phone` opcional de 8 dígitos; `preferredLocale` es|en; mensajes en español ("Cédula física: 9 dígitos."). `createClient`, `updateClient`, `deactivateClient` (`is_active = false`) exigen `clients.edit`; `23505` → `CONFLICT` "Ya existe un cliente con esa identificación."; `revalidatePath("/clients")`. `/clients` (`requireInternal("clients.view")`) pagina con búsqueda por nombre o identificación, estado vacío y "Nuevo cliente" solo con `clients.edit`. `/clients/[id]` muestra datos, formulario de edición y las listas "Sedes" y "Contactos"; cliente ajeno → `notFound()`.

**Files**
- `src/app/(app)/clients/page.tsx` — new
- `src/app/(app)/clients/[id]/page.tsx` — new
- `src/server/clients/actions.ts` — new
- `src/lib/validation/clients.ts` — new
- `tests/unit/clients-validation.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `clientSchema` parses a física id with 9 digits, a jurídica id with 10 digits and a DIMEX id with 12 digits **THE SYSTEM SHALL** accept them.
2. **WHEN** `clientSchema` parses a física id with 8 digits or a jurídica id containing letters **THE SYSTEM SHALL** reject it with an error on `idNumber`.
3. **WHEN** `clientSchema` parses an empty `tradeName` or an invalid `billingEmail` **THE SYSTEM SHALL** reject it with an error on that field.
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/clients-validation.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 21: clients-ui"
git tag step-21-clients-ui
```

### `E3-T5` — Sedes y contactos en la UI

**Depends on:** `E3-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

`siteSchema` (provincia ∈ los 7 valores de `cr_province`, cantón y distrito no vacíos, latitud −90..90 y longitud −180..180 ambas o ninguna) y `contactSchema` (`receivesReports` exige `email`). `createSite`, `updateSite`, `createContact`, `updateContact` exigen `clients.edit`; `23505` del contacto primario → `CONFLICT` "Ese cliente ya tiene un contacto principal.". Los formularios son `"use client"` con react-hook-form + `zodResolver`; la provincia en `Select` con etiquetas ("San José", "Alajuela", …); "Recibe informes" sin correo muestra "Indique un correo para enviar informes.". El spec también comprueba que `cliente.jefe` termina en `/portal` al abrir `/clients`.

**Files**
- `src/components/clients/site-form.tsx` — new
- `src/components/clients/contact-form.tsx` — new
- `src/server/clients/sites-actions.ts` — new
- `src/lib/validation/sites.ts` — new
- `tests/e2e/clients.spec.ts` — new (cliente "Clínica E2E", jurídica `3101123456`, sede "Sede Central E2E" en San José/Carmen)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader creates a client, a site and a primary contact from the UI **THE SYSTEM SHALL** show the site and the contact on the client detail page.
2. **WHEN** a second primary contact is submitted for the same client **THE SYSTEM SHALL** show "Ese cliente ya tiene un contacto principal."
3. **WHEN** "Recibe informes" is checked without an email **THE SYSTEM SHALL** show "Indique un correo para enviar informes." and not submit.
4. **WHEN** `cliente.jefe@demo.mmi.test` opens `/clients` **THE SYSTEM SHALL** redirect to `/portal`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/clients.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 22: sites-contacts"
git tag step-22-sites-contacts
```

### `E3-T6` — Equipos: esquema

**Depends on:** `E3-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new equipment` con los bloques `-- §4.5` y `-- §4.6` completos (tipos, puntos de control, equipos, atributos e `import_rows`) y las políticas de esas tablas de la matriz; la política de técnico sobre equipos llega en `E5-T1`. En `seed.sql` agregue los puntos de control del transformador con su `equipment_type_control_points`, los cinco equipos listados arriba y atributos de placa en el equipo 1. La prueba pgTAP cubre los 5 tipos sembrados (también para una organización nueva insertada en el test), aislamiento por organización y cliente, `23503`, `23505`, `23514` y `MM012` en `import_rows`.

**Files**
- `supabase/migrations/*_equipment.sql` — new
- `supabase/seed.sql` — edit
- `supabase/tests/database/06_equipment.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a new organization is inserted **THE SYSTEM SHALL** create the 5 equipment types `transformer`, `ups`, `generator`, `air_conditioner` and `chiller` for it.
2. **WHEN** `cliente.jefe@demo.mmi.test` selects from `equipment` **THE SYSTEM SHALL** return only equipment of site 1, and the seeded technician SHALL get 0 rows.
3. **WHEN** equipment of org A references a site of org B **THE SYSTEM SHALL** raise `23503`, and a duplicate `internal_code` in one organization SHALL raise `23505`.
4. **WHEN** the seeded technician calls `import_rows` **THE SYSTEM SHALL** raise `MM012`.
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
git add -A && git commit -m "step 23: equipment-schema"
git tag step-23-equipment-schema
```

### `E3-T7` — Equipos: UI y datos de placa

**Depends on:** `E3-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`equipmentSchema` (ids uuid, `internalCode` no vacío, fechas `YYYY-MM-DD` no futuras, `preventiveFrequencyDays` entero > 0 opcional, `status`) y `attributesSchema` (`record<controlPointId, string>`). `createEquipment`, `updateEquipment` y `saveAttributes` (upsert por `(equipment_id, control_point_id)`) exigen `equipment.edit`; `23505` → `CONFLICT` "Ya existe un equipo con ese código interno.". `/equipment` (`requireInternal("equipment.view")`) filtra por cliente, sede, tipo y estado vía `searchParams` y muestra el estado como badge con texto. La ficha muestra datos generales, "Datos de placa" (puntos `is_nameplate` editables con `equipment.edit`) y enlaces a historial y componentes (se completan en épicas 05 y 08).

**Files**
- `src/app/(app)/equipment/page.tsx` — new
- `src/app/(app)/equipment/[id]/page.tsx` — new
- `src/server/equipment/actions.ts` — new
- `src/lib/validation/equipment.ts` — new
- `tests/e2e/equipment.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded leader creates the equipment "TR-E2E-01" **THE SYSTEM SHALL** list it on `/equipment` when filtered by its client.
2. **WHEN** a nameplate value is saved on the equipment page **THE SYSTEM SHALL** show it after reload.
3. **WHEN** an equipment with an existing internal code is submitted **THE SYSTEM SHALL** show "Ya existe un equipo con ese código interno."
4. **WHEN** the seeded technician opens `/equipment` **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/equipment.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 24: equipment-ui"
git tag step-24-equipment-ui
```

### `E3-T8` — Importación: lectura y validación

**Depends on:** `E3-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

`importColumns` tiene exactamente las claves que lee `import_rows`: clientes `trade_name, legal_name, id_type, id_number, economic_activity_code, phone, billing_email, preferred_locale`; sedes `client_id_number, name, province, canton, district, address, latitude, longitude`; contactos `client_id_number, name, position, email, phone, is_primary, receives_reports, locale`; equipos `client_id_number, site_name, equipment_type_code, internal_code, location_detail, brand, model, serial_number, installed_on, last_maintenance_on, preventive_frequency_days`. `templateXlsx` usa `write-excel-file` y devuelve `Buffer`. `parseImportFile` lee `.csv` con papaparse (`header: true`, `skipEmptyLines: true`, sin BOM) y `.xlsx` con `read-excel-file/node` (primera hoja); otra extensión → `UNSUPPORTED_FILE`; más de 2000 filas → `TOO_MANY_ROWS`. `validateRows` da un error con `row: 0` si los encabezados no coinciden y, por fila, errores `{ row, column, message }` con la numeración del archivo (encabezado = 1); una identificación repetida dentro del archivo falla en su segunda aparición.

**Files**
- `src/lib/import/parse.ts` — new
- `src/lib/import/validate.ts` — new
- `src/lib/import/templates.ts` — new
- `tests/unit/import.test.ts` — new (`// @vitest-environment node`)
- `tests/fixtures/import/clients.csv` — new: encabezado de clientes y cuatro filas — dos válidas, una con `id_number` de 8 dígitos para `fisica`, y una que repite la identificación de la primera

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `tests/fixtures/import/clients.csv` is parsed and validated **THE SYSTEM SHALL** report an error on row 4, column `id_number`, and an error on row 5 for the duplicated identification, and no error on rows 2 and 3.
2. **WHEN** a file named `datos.pdf` is parsed **THE SYSTEM SHALL** return `UNSUPPORTED_FILE`.
3. **WHEN** the headers differ from `importColumns.clients` **THE SYSTEM SHALL** return one error with `row` 0 and no row errors.
4. **WHEN** the buffer returned by `templateXlsx("clients")` is parsed **THE SYSTEM SHALL** return headers equal to `importColumns.clients`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/import.test.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 25: import-parse"
git tag step-25-import-parse
```

### `E3-T9` — Importación: ejecución transaccional

**Depends on:** `E3-T8` · **Priority:** p0 — metadata for scope cuts, not a running order

La prueba pgTAP ejercita `import_rows` (creada en `E3-T6`): 2 clientes válidos; un lote de sedes con un `client_id_number` inexistente → `23503` y 0 filas nuevas (`count(*)` antes y después); identificación repetida en el lote → `23505`; admin B en org A → `MM012`. El handler declara `runtime = "nodejs"`; `GET ?template=xlsx|csv` (sesión + `imports.run`) devuelve la plantilla con `Content-Disposition: attachment; filename="plantilla-<entity>.<ext>"`; entidad desconocida → 404. `POST` multipart valida sesión (401), `imports.run` (403), `Origin` contra `Host` (403), tamaño ≤ 5 MB (422), parsea y valida; `mode=validate` responde el reporte; `mode=import` con errores → 422 sin escribir; sin errores, una sola llamada `rpc("import_rows", { p_org, p_entity, p_rows })`. La página `/imports` ofrece plantilla .xlsx/.csv, archivo, "Validar", "Importar", tabla de errores y "Se importaron N filas.".

**Files**
- `supabase/tests/database/07_import.test.sql` — new
- `src/app/api/v1/imports/[entity]/route.ts` — new
- `src/app/(app)/imports/page.tsx` — new
- `tests/e2e/imports.spec.ts` — new (usa `tests/fixtures/import/clients.csv` de `E3-T8` y un CSV válido generado con `setInputFiles({ buffer })`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a batch containing an unresolved site reference is imported **THE SYSTEM SHALL** raise `23503` and insert 0 rows, as asserted in `supabase/tests/database/07_import.test.sql`.
2. **WHEN** `tests/fixtures/import/clients.csv` is uploaded with "Validar" **THE SYSTEM SHALL** list row 4 in the error table and write nothing.
3. **WHEN** a valid 2-row CSV is uploaded with "Importar" **THE SYSTEM SHALL** show "Se importaron 2 filas."
4. **WHEN** the seeded technician posts to `/api/v1/imports/clients` **THE SYSTEM SHALL** respond 403.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm db:test
pnpm test:e2e tests/e2e/imports.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 26: import-run"
git tag step-26-import-run
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** `pnpm db:reset` and `pnpm db:test` run **THE SYSTEM SHALL** exit 0 with the storage, clients, equipment and import pgTAP files passing.
2. **WHEN** a user of another organization or client requests clients, sites or equipment **THE SYSTEM SHALL** receive 0 rows, as those pgTAP files assert.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/clients.spec.ts tests/e2e/equipment.spec.ts tests/e2e/imports.spec.ts
```

## Pitfalls

- **`read-excel-file` en el navegador** — use la entrada `read-excel-file/node` solo en el servidor (handler y pruebas).
- **Fórmulas en CSV** — la importación lee texto plano; nunca evalúe celdas.
- **Contador en el número de fila** — encabezado = fila 1; la primera fila de datos es la 2. La prueba lo fija.
- **Superadmin sin membresía** — no le cree una membresía "para que funcione": el 404 en páginas con permiso es intencional.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-18-storage` … `step-26-import-run`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
