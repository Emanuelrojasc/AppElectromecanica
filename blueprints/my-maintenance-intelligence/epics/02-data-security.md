# Epic 02: Seguridad de datos

> Después de esta épica existen la base multiempresa con RLS y auditoría, el catálogo de permisos con roles editables y `has_permission`, los clientes Supabase con env perezosa, login/logout, proxy y guards, recuperación de contraseña, invitaciones y la gestión de usuarios y roles.

| | |
|---|---|
| **Epic id** | `02-data-security` |
| **Tasks** | `E2-T1` … `E2-T9` |
| **Depends on** | `01-base` |
| **Unlocks** | `03-clients-equipment` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema*, en bloques marcados `-- §4.N`. Es la única lectura fuera de esta épica, y se hace bloque por bloque (busque la línea `-- §4.N ·`): duplicar unas 1 600 líneas de SQL en nueve archivos crearía varias versiones del esquema.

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
| Nueva migración | `pnpm exec supabase migration new <nombre>` (la CLI elige el nombre del archivo) |
| Base local | `pnpm db:reset` (migraciones + `supabase/seed.sql`) · `pnpm db:test` (pgTAP) · `pnpm db:types` |
| Local services | `pnpm db:start` / `pnpm db:stop` |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` passes before any task here is marked done.

**Desde `E2-T1` se necesita Docker Desktop u OrbStack en ejecución.** `pnpm db:reset`, `pnpm db:test` y `pnpm db:start` comprueban Docker con un mensaje claro (exit 1 si falta), arrancan Supabase local si no corre y escriben `.env.local` (scripts `scripts/require-docker.mjs` y `scripts/write-env-local.mjs`, ya en la raíz desde `workspace/`). Supabase local lo define `supabase/config.jsonc` (JSON con comentarios; lo generó `supabase init` de la CLI 3.5.0 en el Bootstrap y Biome lo excluye); you never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  config.jsonc                     # exists (Bootstrap) — edit en T7
  migrations/*_foundation.sql, *_permissions_roles.sql, *_invitations.sql   # NEW (T1, T2, T7)
  seed.sql                         # NEW (T1), edit (T2)
  templates/invite.html            # NEW (T7)
  tests/database/01_foundation.test.sql, 02_permissions.test.sql, 03_invitations.test.sql   # NEW
src/
  proxy.ts                         # NEW (T5)
  lib/
    env.ts, result.ts              # NEW (T3)
    supabase/server.ts, client.ts  # NEW (T3)
    supabase/admin.ts              # NEW (T8)
    supabase/database.types.ts     # generado por pnpm db:types (T1 en adelante)
    auth/session.ts                # NEW (T4)
    auth/guards.ts                 # NEW (T5)
  server/users/invite.ts, roles/actions.ts   # NEW (T8, T9)
  components/settings/role-permissions-form.tsx   # NEW (T9)
  app/
    (auth)/login/page.tsx          # exists (01) — edit en T4
    (auth)/login/actions.ts        # NEW (T4)
    (auth)/actions.ts, forgot-password/page.tsx, reset-password/page.tsx   # NEW (T6)
    (auth)/accept-invite/page.tsx  # NEW (T8)
    auth/signout/route.ts, auth/confirm/route.ts   # NEW (T4, T6)
    (app)/layout.tsx               # exists (01) — edit en T5
    (app)/settings/users/page.tsx, settings/roles/page.tsx   # NEW (T8, T9)
docs/ROLE_MATRIX.md                # NEW (T9)
tests/
  unit/env-result.test.ts, guards.test.ts            # NEW
  e2e/auth-login.spec.ts, route-guard.spec.ts, auth-recovery.spec.ts, invite.spec.ts, roles.spec.ts   # NEW
  e2e/shell.spec.ts                # exists (01), read-only — debe seguir verde tras T5
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `organizations` | nombre, slug, IVA, moneda, política GPS, anticipación de preventivos, umbrales de vida útil, meta de reclamos, remitente, `allow_example_procedures`, `notify_management_on_fault_report` | insert solo superadmin (`42501` si no); `guard_org_update` exige columnas por permiso (`MM011`) |
| `profiles` | `user_type` internal/client, `client_id`, `locale`, `gps_consent_at`, `is_platform_admin` | 1:1 con `auth.users` por trigger; cambiar el propio `is_platform_admin` → `MM011` |
| `organization_memberships` | `user_id`, `organization_id`, `status` active/suspended | base de `auth_org_ids()` |
| `audit_logs` | `table_name`, `action`, `old_data`, `new_data` | inmutable, lo escribe `audit_row_change` |
| `permissions` | `code`, `description`, `scope` internal/client | catálogo fijo sembrado por la migración |
| `roles`, `role_permissions`, `user_roles` | `system_key` (admin, leader, control, technician, client_manager, client_responsible) | 6 roles de sistema por organización; desactivar uno → `MM010`; permiso de otro alcance → `MM006` |
| `invitations` | `email`, `role_ids`, `client_id`, `token_hash` (SHA-256 hex), `expires_at` (7 días), `accepted_at` | un solo uso; `accept_invitation` → `MM007` si inválida |

Columnas estándar de toda tabla de negocio (las agrega `private.apply_standard()`): `created_by`, `created_at`, `updated_by`, `updated_at`, `is_active`, auditoría, RLS habilitada e índice en `organization_id`.

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `01-base` | `src/app/(app)/layout.tsx`, `src/app/(auth)/login/page.tsx` | shell y formulario visual de login |
| `01-base` | `messages/catalog.json` (`auth.*`, `settings.*`, `errors.*`) | textos compartidos |
| `workspace/` | `tests/e2e/helpers.ts` → `login`, `USERS`, `DEMO_PASSWORD`, `supabaseAdmin()`, `supabaseAs(email)` | usuarios sembrados por `E2-T2` con contraseña `Mmi-Demo-2026!` |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| SQL `public.has_permission` | `(p_org uuid, p_code text) returns boolean` | todas |
| SQL `public.auth_org_ids()` / `private.apply_standard(table)` | RLS P1–P4 y columnas estándar | todas |
| `src/lib/env.ts` | `publicSupabaseEnv()`, `readSupabasePublicEnv()`, `serviceEnv()`, `siteEnv()`, `emailEnv()`, `cronEnv()`, `logEnv()`, `isProduction()`, `EnvError` | todas |
| `src/lib/result.ts` | `Result<T>`, `ok()`, `fail(code, message, fields?)`, `httpStatus(code)`, `toResultError(err)` | todas |
| `src/lib/supabase/server.ts` → `createSupabaseServerClient()` | cliente con la sesión del usuario (RLS) | todas |
| `src/lib/supabase/client.ts` → `getSupabaseBrowserClient()` | singleton del navegador | 05, 06 |
| `src/lib/supabase/admin.ts` → `createSupabaseAdminClient()` | service role; solo servidor | 03–09 |
| `src/lib/auth/session.ts` → `getSessionContext()` | `{ user, profile, memberships, org, permissions: Set<string>, can(code) } \| null` | todas |
| `src/lib/auth/guards.ts` | `decideAccess(ctx, rule)`, `requireUser()`, `requireInternal(permission?)`, `requireClient(permission?)` | todas |

## Conventions that bite in this area

- **`getUser()`, nunca `getSession()`**, en el servidor. El proxy refresca la sesión pero no es el único control: cada página, server action y route handler vuelve a verificar con los guards.
- **Solo `src/lib/env.ts` lee `process.env`**, por grupo y de forma perezosa: una variable es obligatoria desde el paso que la consume (URL/ANON → T3, `NEXT_PUBLIC_SITE_URL` → T6, `SUPABASE_SERVICE_ROLE_KEY` → T8). Nunca valide todo al arrancar: rompería los gates de la épica 01.
- **SQLSTATE propios** `MM001`–`MM012`; la traducción a códigos de error vive solo en `toResultError`.
- Toda tabla nueva: RLS habilitada, `revoke all … from anon`, índice en `organization_id`, FK compuesta `(organization_id, <padre>_id)`.
- Las pruebas pgTAP corren dentro de `begin; … rollback;` y usan `tests.create_user`, `tests.authenticate_as`, `tests.clear_auth` (de `seed.sql`).
- Afirme propiedades, no conteos escritos a mano.

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E2-T1` — Fundación de datos y auditoría

**Depends on:** `E1-T8` · **Priority:** p0 — metadata for scope cuts, not a running order

Cree la migración con `pnpm exec supabase migration new foundation` y pegue el bloque `-- §4.1` completo de `blueprint.md` §4. En `seed.sql` cree el esquema `tests` con `tests.create_user(p_id uuid, p_email text, p_full_name text default '')` (inserta en `auth.users` con `instance_id '00000000-0000-0000-0000-000000000000'`, `aud`/`role` `'authenticated'`, `encrypted_password = extensions.crypt('Mmi-Demo-2026!', extensions.gen_salt('bf'))`, `email_confirmed_at = now()`, `raw_app_meta_data '{"provider":"email","providers":["email"]}'` y `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change` en `''`; luego `auth.identities` con `provider 'email'`, `provider_id = p_id::text` e `identity_data` con `sub` y `email`), `tests.authenticate_as(p_user uuid)` (`set_config('role','authenticated',true)` + `request.jwt.claims` con `sub` y `role`) y `tests.clear_auth()`; `security definer` solo donde inserta en `auth`. La prueba pgTAP cubre: las 4 tablas, perfil creado por trigger, aislamiento org A / sin membresía, `42501` al insertar organización, `MM011` al auto-promoverse, fila de auditoría.

**Files**
- `supabase/migrations/*_foundation.sql` — new (nombre elegido por la CLI)
- `supabase/seed.sql` — new
- `supabase/tests/database/01_foundation.test.sql` — new
- `src/lib/supabase/database.types.ts` — generado con `pnpm db:types`, nunca a mano

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm db:reset` runs **THE SYSTEM SHALL** apply the `foundation` migration and `supabase/seed.sql` and exit 0.
2. **WHEN** a row is inserted into `auth.users` **THE SYSTEM SHALL** create exactly one `profiles` row with the same `id`, as asserted in `supabase/tests/database/01_foundation.test.sql`.
3. **WHEN** a member of org A selects from `organizations` **THE SYSTEM SHALL** return only org A, and a user without memberships SHALL get 0 rows.
4. **WHEN** a non-platform-admin inserts into `organizations` **THE SYSTEM SHALL** raise SQLSTATE `42501`, and WHEN a user sets their own `is_platform_admin` it SHALL raise `MM011`.
5. **WHEN** an `organizations` row is inserted **THE SYSTEM SHALL** write one `audit_logs` row with `table_name = 'organizations'` and `action = 'INSERT'`.
6. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0 with every pgTAP assertion passing.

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
git add -A && git commit -m "step 9: db-foundation"
git tag step-09-db-foundation
```

### `E2-T2` — Permisos, roles y has_permission

**Depends on:** `E2-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new permissions_roles` con el bloque `-- §4.2` completo (catálogo de permisos, roles, `seed_system_roles`, `has_permission`, guards). Al final de `seed.sql`: org A `aaaaaaaa-0000-4000-8000-000000000001` "Demo Mantenimiento" (`demo-mantenimiento`, `allow_example_procedures = true`) y org B `bbbbbbbb-0000-4000-8000-000000000002` "Otra Empresa" (`otra-empresa`); los usuarios internos con `tests.create_user`: superadmin `…f001` `plataforma@mmi.test` (`is_platform_admin = true`, sin membresía), admin A `…a001` `admin@demo.mmi.test`, líder `…a002` `lider@demo.mmi.test`, control `…a003` `control@demo.mmi.test`, técnicos `…a004` `tecnico1@demo.mmi.test` y `…a005` `tecnico2@demo.mmi.test`, admin B `…b001` `admin@otra.mmi.test` (todos con prefijo `00000000-0000-4000-8000-00000000`), una membresía activa por usuario y su `user_roles` buscando el rol por `system_key`. La prueba pgTAP lista literalmente los códigos del catálogo.

**Files**
- `supabase/migrations/*_permissions_roles.sql` — new
- `supabase/seed.sql` — edit: organizaciones y usuarios internos
- `supabase/tests/database/02_permissions.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a row is inserted into `organizations` **THE SYSTEM SHALL** create the 6 system roles `admin`, `leader`, `control`, `technician`, `client_manager` and `client_responsible` with the permission sets of §4.2.
2. **WHEN** `has_permission` is called as the seeded admin of org A **THE SYSTEM SHALL** return true for `costs.view` in org A and false in org B, and as the seeded technician it SHALL return false for `costs.view` and true for `orders.execute`.
3. **WHEN** the seeded technician inserts into `roles` or `user_roles` **THE SYSTEM SHALL** raise SQLSTATE `42501`.
4. **WHEN** a system role is deactivated **THE SYSTEM SHALL** raise `MM010`, and WHEN a `client` permission is attached to an internal role it SHALL raise `MM006`.
5. **WHEN** the seeded leader updates `organizations.tax_rate` **THE SYSTEM SHALL** raise `MM011`, and updating `preventive_lookahead_days` SHALL succeed.
6. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

(Los conjuntos de permisos por rol son los de la función `seed_system_roles` del bloque `-- §4.2`.)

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
git add -A && git commit -m "step 10: permissions-roles"
git tag step-10-permissions-roles
```

### `E2-T3` — Clientes Supabase, env y Result

**Depends on:** `E2-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

`env.ts` es el único lector de `process.env`: un esquema zod por grupo, parseado al llamar y lanzando `EnvError` con las variables faltantes en el mensaje; referencie `process.env.NEXT_PUBLIC_SUPABASE_URL` y `process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY` por nombre literal para que Next los incruste en el cliente. `emailEnv()`: `EMAIL_TRANSPORT` `log`|`resend` (por defecto `log`), `RESEND_API_KEY` obligatoria solo con `resend`, `RESEND_DEFAULT_FROM`; `cronEnv()`: `CRON_SECRET` ≥ 16 caracteres; `logEnv()`: `LOG_LEVEL` por defecto `info`; `isProduction()`: `process.env.VERCEL_ENV === "production"` (`VERCEL_ENV` la fija Vercel; en local no existe y vale `false`). `server.ts` usa `createServerClient<Database>` con `await cookies()` y `getAll`/`setAll` (ignora el error de escritura en Server Components). `result.ts` define el envoltorio `{ ok: true, data } | { ok: false, error: { code, message, fields? } }` y la tabla SQLSTATE → código: `MM001`→`INVALID_TRANSITION` 409; `MM002`/`MM004`/`MM005`/`MM009`→`PRECONDITION_FAILED` 409; `23505`/`MM003`/`MM006`/`MM010`/`MM011`→`CONFLICT` 409; `42501`/`MM012`→`FORBIDDEN` 403; `MM008`→`RATE_LIMITED` 429; resto → `INTERNAL` 500 (más `VALIDATION_FAILED` 422, `UNAUTHENTICATED` 401, `NOT_FOUND` 404).

**Files**
- `src/lib/env.ts` — new
- `src/lib/supabase/server.ts` — new
- `src/lib/supabase/client.ts` — new (`"use client"`)
- `src/lib/result.ts` — new
- `tests/unit/env-result.test.ts` — new (`// @vitest-environment node`, `vi.stubEnv`/`vi.unstubAllEnvs`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/env-result.test.ts` runs **THE SYSTEM SHALL** assert that `publicSupabaseEnv()` throws an `EnvError` naming `NEXT_PUBLIC_SUPABASE_URL` when that variable is absent, and that `readSupabasePublicEnv()` returns `undefined` in the same situation.
2. **WHEN** `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY` is absent **THE SYSTEM SHALL** make `emailEnv()` throw an `EnvError` naming `RESEND_API_KEY`, while with `EMAIL_TRANSPORT=log` it SHALL parse without it.
3. **WHEN** `toResultError` receives SQLSTATE `MM001`, `42501`, `23505` or an unknown code **THE SYSTEM SHALL** return `INVALID_TRANSITION` with 409, `FORBIDDEN` with 403, `CONFLICT` with 409 and `INTERNAL` with 500 respectively.
4. **WHEN** `src/` is searched for `process.env` **THE SYSTEM SHALL** find it only in `src/lib/env.ts`.
5. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/env-result.test.ts
rc=0; files=$(grep -rl "process\.env" src) || rc=$?; test "$rc" -eq 0 && test "$files" = "src/lib/env.ts"
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 11: supabase-lib"
git tag step-11-supabase-lib
```

### `E2-T4` — Login, logout y contexto de sesión

**Depends on:** `E2-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

La página de login pasa a `"use client"` con `useActionState(signIn)`, errores por campo, el error genérico, enlace a `/forgot-password` y campo oculto `next`. `signIn` valida con zod (`email`, `password` ≥ 8, `next` aceptado solo si empieza con `/` y no con `//`), llama `signInWithPassword` y redirige a `next` o, según `profiles.user_type`, a `/portal` o `/dashboard`; el error nunca revela si el correo existe. `POST /auth/signout` compara el host de `Origin` con el `Host` de la solicitud (403 si difiere), cierra sesión y responde 303 a `/login`. `getSessionContext()` va envuelto en `cache()` de React: `getUser()`, perfil, membresías activas, organización activa (cookie `mmi_org` si es una membresía válida, si no la primera) y `permissions` de esa organización (`user_roles` → `role_permissions`).

**Files**
- `src/app/(auth)/login/page.tsx` — edit
- `src/app/(auth)/login/actions.ts` — new (`"use server"`)
- `src/app/auth/signout/route.ts` — new
- `src/lib/auth/session.ts` — new
- `tests/e2e/auth-login.spec.ts` — new (usa `login()` y `USERS` de `tests/e2e/helpers.ts`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded admin `admin@demo.mmi.test` submits valid credentials on `/login` **THE SYSTEM SHALL** redirect to `/dashboard`.
2. **WHEN** a wrong password is submitted **THE SYSTEM SHALL** stay on `/login` and show "Correo o contraseña incorrectos." without revealing whether the email exists.
3. **WHEN** the email field holds a value that is not an email address **THE SYSTEM SHALL** show a field error and stay on `/login`.
4. **WHEN** `POST /auth/signout` is sent from the signed-in page **THE SYSTEM SHALL** respond 303 to `/login` and leave no cookie whose name starts with `sb-` in the browser context.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/auth-login.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 12: login"
git tag step-12-login
```

### `E2-T5` — Proxy y guards de rutas

**Depends on:** `E2-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

`src/proxy.ts` exporta `async function proxy(request: NextRequest)` (Next 16; no exporte `runtime`) e `isPublicPath(pathname)`. Rutas públicas: `/login`, `/forgot-password`, `/reset-password`, `/accept-invite`, `/auth/*`, `/api/health`, `/api/cron/*`. Si `readSupabasePublicEnv()` es `undefined`, trate la solicitud como anónima; si no, `createServerClient` sobre las cookies de request/response y `getUser()`. Anónimo en ruta protegida → 307 a `/login?next=<ruta codificada>`. `config.matcher = ["/((?!_next/static|_next/image|favicon.ico|brand/|sw.js|manifest.webmanifest|api/health|api/cron).*)"]`. `decideAccess(ctx, { area, permission? })` es pura y devuelve `"allow"`, `"not_found"` o `{ redirect }`; `requireUser/requireInternal/requireClient` la usan con `redirect()`/`notFound()`. El layout `(app)` llama `await requireInternal()`.

**Files**
- `src/proxy.ts` — new
- `src/app/(app)/layout.tsx` — edit: guard y nombre del usuario en la topbar
- `src/lib/auth/guards.ts` — new
- `tests/unit/guards.test.ts` — new (`// @vitest-environment node`; incluye `proxy(new NextRequest("http://localhost/dashboard"))` sin variables de Supabase)
- `tests/e2e/route-guard.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** an anonymous request hits `/dashboard` **THE SYSTEM SHALL** respond 307 with a `location` header containing `/login?next=%2Fdashboard`.
2. **WHEN** the seeded technician logs in and opens `/dashboard` **THE SYSTEM SHALL** respond 200 and render the navigation landmark "Principal" or "Navegación inferior".
3. **WHEN** `decideAccess` receives a client user for an internal area, an internal user lacking the required permission, or no user **THE SYSTEM SHALL** return `{ redirect: "/portal" }`, `"not_found"` and `{ redirect: "/login" }` respectively.
4. **WHEN** the Supabase public variables are absent **THE SYSTEM SHALL** make `proxy` answer a request for `/dashboard` with 307 to `/login?next=%2Fdashboard` instead of throwing.
5. **WHEN** `/api/health` is requested anonymously **THE SYSTEM SHALL** respond 200.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/guards.test.ts
pnpm db:reset
pnpm test:e2e tests/e2e/route-guard.spec.ts
pnpm test:e2e tests/e2e/shell.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 13: route-guard"
git tag step-13-route-guard
```

### `E2-T6` — Recuperación de contraseña

**Depends on:** `E2-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

`requestPasswordReset` valida el correo, llama `resetPasswordForEmail(email, { redirectTo: siteEnv().NEXT_PUBLIC_SITE_URL + "/auth/confirm?next=/reset-password" })` y **siempre** devuelve el mismo mensaje. `updatePassword(formData)` es una acción de formulario simple: `password` ≥ 8 y `confirm` igual; si no, `redirect("/reset-password?error=short")` o `?error=mismatch`; éxito → `auth.updateUser` y `/dashboard`. `/reset-password` (Server Component) sin sesión muestra "El enlace no es válido o venció. Solicite uno nuevo." con enlace a `/forgot-password`; con sesión, `<form action={updatePassword}>` y los mensajes "La contraseña debe tener al menos 8 caracteres." / "Las contraseñas no coinciden.". `/auth/confirm`: `code` → `exchangeCodeForSession`; `token_hash` + `type` (`invite`|`recovery`|`email`) → `verifyOtp`; éxito → `next` solo si es del mismo origen (empieza con `/`, no con `//`), si no `/dashboard`; fallo → `/forgot-password?error=link_invalid`.

**Files**
- `src/app/(auth)/forgot-password/page.tsx` — new (`"use client"`)
- `src/app/(auth)/actions.ts` — new (`"use server"`)
- `src/app/(auth)/reset-password/page.tsx` — new
- `src/app/auth/confirm/route.ts` — new
- `tests/e2e/auth-recovery.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `/forgot-password` is submitted with a registered email and with an unregistered email **THE SYSTEM SHALL** show the same message "Si el correo existe, le enviamos un enlace." in both cases.
2. **WHEN** `/auth/confirm` receives an invalid `token_hash` **THE SYSTEM SHALL** redirect to `/forgot-password?error=link_invalid` and show "El enlace no es válido o venció. Solicite uno nuevo."
3. **WHEN** `/reset-password` is opened without a session **THE SYSTEM SHALL** show the invalid-link message and a link to `/forgot-password`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/auth-recovery.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 14: password-recovery"
git tag step-14-password-recovery
```

### `E2-T7` — Invitaciones: esquema y plantilla

**Depends on:** `E2-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new invitations` con el bloque `-- §4.3` completo (tabla, política `invitations_rw`, `accept_invitation`). La prueba crea como `postgres` una invitación válida para `nuevo@demo.mmi.test` (token `tok-ok`, guardado como `encode(extensions.digest('tok-ok', 'sha256'), 'hex')`) y una vencida (`tok-old`), y cubre: aceptación correcta, reutilización, vencida y token de otro correo (`MM007`), visibilidad por rol. `invite.html` es HTML en español sin recursos externos: titular "Le invitaron a My Maintenance Intelligence.", botón con `href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next={{ .RedirectTo }}"` y "Si no esperaba esta invitación, ignore este correo.". En `supabase/config.jsonc` (JSON con comentarios generado por la CLI 3.5.0, no TOML), en el objeto de primer nivel `"auth"`: `"site_url": "http://127.0.0.1:3000"`, `"additional_redirect_urls": ["http://127.0.0.1:3000/**", "http://127.0.0.1:3100/**"]`; dentro de `"auth"` → `"email"` → `"template"` (cree los objetos que falten) `"invite": { "subject": "Invitación a My Maintenance Intelligence", "content_path": "./supabase/templates/invite.html" }`, borrando el ejemplo comentado de `content_path` que trae el generado; y en `"auth"` → `"rate_limit"` cambiar `"sign_in_sign_ups": 30` por `"sign_in_sign_ups": 1000`, escrito exactamente así — solo local, porque la suite E2E inicia sesión muchas veces desde la misma IP y el valor por defecto (30 cada 5 minutos) la cortaría.

**Files**
- `supabase/migrations/*_invitations.sql` — new
- `supabase/tests/database/03_invitations.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `supabase/templates/invite.html` — new
- `supabase/config.jsonc` — edit (excluido de Biome; se edita a mano)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the invited user calls `accept_invitation` with a valid token **THE SYSTEM SHALL** return the organization id and create an active membership and the invited `user_roles` rows.
2. **WHEN** `accept_invitation` receives a used, expired or other-email token **THE SYSTEM SHALL** raise SQLSTATE `MM007`.
3. **WHEN** the seeded technician or the admin of org B selects from `invitations` **THE SYSTEM SHALL** return 0 rows of org A, while the admin of org A SHALL see them.
4. **WHEN** `supabase/templates/invite.html` is read **THE SYSTEM SHALL** contain `token_hash={{ .TokenHash }}&type=invite`, and `supabase/config.jsonc` SHALL contain `"subject": "Invitación a My Maintenance Intelligence"` and `"sign_in_sign_ups": 1000`.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
grep -qF 'token_hash={{ .TokenHash }}&type=invite' supabase/templates/invite.html
grep -qF '"subject": "Invitación a My Maintenance Intelligence"' supabase/config.jsonc
grep -qF '"sign_in_sign_ups": 1000' supabase/config.jsonc
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 15: invitations-schema"
git tag step-15-invitations-schema
```

### `E2-T8` — Flujo de invitación y usuarios

**Depends on:** `E2-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

`admin.ts` crea el cliente de service role (`persistSession: false`, `autoRefreshToken: false`) y lanza un error si `typeof window !== "undefined"`; solo se importa desde `src/server/**`, `src/app/api/**`, `src/lib/email/**`, `src/lib/pdf/**` y `src/lib/rate-limit.ts`. `inviteUser` exige `can("users.manage")`, genera el token con `randomBytes(32).toString("base64url")`, guarda su SHA-256 hex con el cliente de sesión (RLS `invitations_rw`) y, si el correo no existe en Auth, llama `admin.auth.admin.inviteUserByEmail(email, { redirectTo: siteEnv().NEXT_PUBLIC_SITE_URL + "/accept-invite?token=" + token })`. `/accept-invite` sin sesión redirige a login con `next`; con sesión ofrece contraseña opcional y "Aceptar invitación", llama `rpc("accept_invitation", { p_token })` y traduce `MM007` al mensaje de invitación inválida. `/settings/users` (`requireInternal("users.manage")`) lista miembros e invita con checkboxes de roles.

**Files**
- `src/lib/supabase/admin.ts` — new
- `src/server/users/invite.ts` — new (`"use server"`; también `setMembershipStatus`)
- `src/app/(auth)/accept-invite/page.tsx` — new
- `src/app/(app)/settings/users/page.tsx` — new
- `tests/e2e/invite.spec.ts` — new (invitación nueva; usuario existente creado con `supabaseAdmin().auth.admin.createUser` y token conocido; técnico → 404)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded admin submits the invite form on `/settings/users` with a new email and the Técnico role **THE SYSTEM SHALL** show "Invitación enviada." and store one `invitations` row whose `token_hash` is a 64-character hex string.
2. **WHEN** a signed-in invited user opens `/accept-invite?token=<token>` and accepts **THE SYSTEM SHALL** create the membership and redirect to `/dashboard`.
3. **WHEN** the same token is accepted a second time **THE SYSTEM SHALL** show "Esta invitación ya no es válida. Pida una nueva a su administrador."
4. **WHEN** the seeded technician opens `/settings/users` **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/invite.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 16: invite-flow"
git tag step-16-invite-flow
```

### `E2-T9` — Gestión de roles y permisos

**Depends on:** `E2-T8` · **Priority:** p0 — metadata for scope cuts, not a running order

`/settings/roles` (`requireInternal("roles.manage")`) lista los roles de la organización activa con su alcance, marca los de sistema con "Rol del sistema" y ofrece "Nuevo rol" (nombre, alcance interno/cliente). Las acciones `createRole`, `setRolePermissions(roleId, codes[])` y `deactivateRole` usan el cliente de sesión y `toResultError`. El formulario de permisos agrupa checkboxes por prefijo del código y **filtra por el alcance del rol** (un rol de cliente nunca ve `costs.view`); botón "Guardar permisos". `docs/ROLE_MATRIX.md` tiene una fila por código del catálogo y una columna por `system_key` (✓ o vacío), copiada de `seed_system_roles`, más la sección "Cómo se cambia".

**Files**
- `src/app/(app)/settings/roles/page.tsx` — new
- `src/server/roles/actions.ts` — new
- `src/components/settings/role-permissions-form.tsx` — new (`"use client"`)
- `tests/e2e/roles.spec.ts` — new
- `docs/ROLE_MATRIX.md` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the seeded admin creates the role "Supervisor e2e" with `clients.view` and reloads `/settings/roles` **THE SYSTEM SHALL** show that permission checked for that role.
2. **WHEN** the permission form of a client-scope role is rendered **THE SYSTEM SHALL** not offer any internal permission such as `costs.view`.
3. **WHEN** the seeded technician opens `/settings/roles` **THE SYSTEM SHALL** render the not-found page.
4. **WHEN** `docs/ROLE_MATRIX.md` is read **THE SYSTEM SHALL** contain the six system keys `admin`, `leader`, `control`, `technician`, `client_manager` and `client_responsible`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
missing=0; for k in admin leader control technician client_manager client_responsible; do grep -q "$k" docs/ROLE_MATRIX.md || missing=1; done; test "$missing" -eq 0
pnpm db:reset
pnpm test:e2e tests/e2e/roles.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 17: roles-ui"
git tag step-17-roles-ui
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** `pnpm db:reset` and `pnpm db:test` run **THE SYSTEM SHALL** exit 0 with every pgTAP file of this epic passing.
2. **WHEN** an anonymous user or a user without the required permission reaches an internal page **THE SYSTEM SHALL** redirect to `/login` or render the not-found page, as the guard and invite specs assert.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/auth-login.spec.ts tests/e2e/route-guard.spec.ts tests/e2e/invite.spec.ts tests/e2e/roles.spec.ts
```

## Pitfalls

- **Validar todo el env al arrancar** — rompe `pnpm build` de la épica 01. Cada función de `env.ts` se llama donde se necesita.
- **`auth.users` en seed** — si falta alguno de los campos de token en `''`, GoTrue falla al iniciar sesión con "converting NULL to string"; `tests.create_user` los fija.
- **Política sin `organization_id` indexado** — toda política filtra por organización; sin índice, las consultas del portal se degradan.
- **Proxy como única barrera** — las server actions son POST a la ruta de la página; verifique la sesión también en cada acción y handler.
- **`Origin` contra `NEXT_PUBLIC_SITE_URL`** — rompe los E2E en :3100. Compare con el `Host` de la solicitud.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-09-db-foundation` … `step-17-roles-ui`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` ya lista `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` y `NEXT_PUBLIC_SITE_URL` (vino de `workspace/`); no se agregan variables nuevas.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
