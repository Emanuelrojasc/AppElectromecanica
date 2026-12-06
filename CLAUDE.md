# My Maintenance Intelligence

SaaS multiempresa para gestionar mantenimiento electromecánico: clientes, equipos, órdenes, app del técnico en campo, portal del cliente, cotizaciones y analítica. Interfaz en español (Costa Rica, trato de usted) e inglés.

## Commands

| Task                    | Command                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| Install                 | `pnpm install` (CI: `pnpm install --frozen-lockfile`)                                                |
| Dev server              | `pnpm dev` — http://127.0.0.1:3000                                                                   |
| Build                   | `pnpm build`                                                                                         |
| Smoke del build         | `pnpm smoke /api/health=200 /=307` — arranca `next start` en :3100; exige build previo               |
| Typecheck               | `pnpm typecheck`                                                                                     |
| Lint / format           | `pnpm lint` · `pnpm format` (ejecute `pnpm format` antes de cada Verify)                             |
| Unit tests              | `pnpm test` · one file: `pnpm test tests/unit/<archivo>.test.ts`                                     |
| E2E                     | `pnpm test:e2e` · one spec: `pnpm test:e2e tests/e2e/<archivo>.spec.ts` (construye y sirve en :3100) |
| DB: nueva migración     | `pnpm exec supabase migration new <nombre_snake_case>`                                               |
| DB: aplicar todo + seed | `pnpm db:reset`                                                                                      |
| DB: pruebas pgTAP       | `pnpm db:test`                                                                                       |
| DB: tipos generados     | `pnpm db:types` (después de cada migración)                                                          |
| DB: servicios           | `pnpm db:start` · `pnpm db:stop` · `pnpm db:env` (reescribe `.env.local`)                            |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` must pass before any task is marked done.

Docker Desktop u OrbStack debe estar corriendo para todo `pnpm db:*` y para `pnpm test:e2e` desde el paso 9; los scripts fallan con un mensaje claro si no lo está. `.env.local` lo escribe `pnpm db:env` (o cualquier `pnpm db:*`) desde `supabase status`.

Si falta pnpm: `npm install -g --allow-scripts=pnpm pnpm@12.26.0` (sin `--allow-scripts=pnpm` el binario queda roto). pnpm 12 trae `minimumReleaseAge`: ante `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`, espere 24 h o agregue el `nombre@versión` exacto a `minimumReleaseAgeExclude` en `pnpm-workspace.yaml`; nunca desactive la política. `supabase/config.jsonc` es JSON con comentarios (no TOML) y Biome no lo toca.

Runtime version is pinned in `.nvmrc` (`24`). Dependency versions live in the lockfile — read it, never guess one.

Plan de construcción: `blueprints/my-maintenance-intelligence/tasks.json` y `epics/`. Trabaje la tarea siguiente en orden; un paso = un commit + su tag `step-NN-<slug>`.

## Stack

Next.js 16 App Router (`src/`, `src/proxy.ts`) · TypeScript · Tailwind CSS 4 + shadcn/ui · Supabase (Postgres con RLS, Auth, Storage, Realtime) · migraciones SQL de Supabase CLI, sin ORM · next-intl · zod · Vitest + pgTAP + Playwright · Biome · Vercel.

## Architecture

**Request path.** Navegador → `src/proxy.ts` (refresca la sesión, redirige anónimos a `/login`) → `src/app/(app)/<ruta>/page.tsx` (Server Component; llama `requireInternal("<permiso>")` de `src/lib/auth/guards.ts`) → `createSupabaseServerClient()` de `src/lib/supabase/server.ts` → Postgres con RLS (`has_permission`). Las mutaciones van por server actions en `src/server/<dominio>/*.ts` (`"use server"`), que validan con zod y devuelven `Result<T>` de `src/lib/result.ts`. El portal del cliente vive en `src/app/(portal)/portal/**` con `requireClient("<permiso>")`.

**Boundaries.** Cross one of these the wrong way and the build breaks:

| Layer                       | May import from                                                           | Must never                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/app/**`                | `components`, `server`, `lib`                                             | importar la carpeta de otra ruta                                                                                        |
| `src/components/**`         | `lib`, otros componentes; acciones de `server` solo como prop o `action=` | importar `src/lib/supabase/admin.ts`                                                                                    |
| `src/server/**`             | `lib`                                                                     | importar componentes React                                                                                              |
| `src/lib/supabase/admin.ts` | `lib/env`                                                                 | ser importado fuera de `src/server/**`, `src/app/api/**`, `src/lib/email/**`, `src/lib/pdf/**`, `src/lib/rate-limit.ts` |
| `scripts/*.mjs`             | solo módulos `node:`                                                      | importar nada de `src/`                                                                                                 |

**Where things live.**

| Concern            | Single source of truth                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Esquema de BD      | `supabase/migrations/` (una migración nueva por cambio) → `pnpm db:types` → `src/lib/supabase/database.types.ts` |
| Permisos           | tabla `permissions` + `has_permission(org, code)` en SQL; en TS `getSessionContext().can(code)`                  |
| Env                | `src/lib/env.ts` — lectura perezosa por grupo; nunca lea `process.env` en otro archivo                           |
| Errores            | `toResultError` en `src/lib/result.ts` traduce SQLSTATE (`MM001`–`MM012`, `23505`, `42501`) a códigos            |
| Máquina de estados | `private.order_transitions` (BD) y su espejo `src/lib/orders/state-machine.ts`                                   |
| Textos             | `messages/catalog.json` (`{ es, en }`, mismas claves)                                                            |
| Tokens de diseño   | `src/app/globals.css` (`@theme`) y `src/lib/design/tokens.ts`                                                    |
| Rutas de Storage   | `src/lib/storage/paths.ts` — el primer segmento siempre es el `organization_id`                                  |

## Code rules

1. **Un componente por archivo, máximo 250 líneas.** Más largo = dividir.
2. **Imports con alias `@/` → `src/`.** Relativos solo dentro de la misma carpeta. Specs E2E importan solo en relativo (`./helpers`, `../../src/lib/money/tax`), nunca `@/`. Sin barrel files.
3. **Server Components por defecto.** `"use client"` solo para estado, efectos o eventos, empujado a la hoja.
4. **Validar en la frontera.** Toda server action y route handler parsea su entrada con un esquema de `src/lib/validation/` antes de tocar la BD.
5. **Errores tipados:** `{ ok: true, data } | { ok: false, error: { code, message, fields? } }`. Nunca se muestra `error.message` técnico al usuario.
6. **Autorización antes del trabajo:** guard en la página/acción y RLS en la tabla; nunca uno solo. En el servidor, `getUser()`, nunca `getSession()`.
7. **Toda tabla nueva:** RLS activada, `revoke all … from anon`, `organization_id` con índice, FK compuesta `(organization_id, <padre>_id)`, `select private.apply_standard('public.<tabla>')`.
8. **Textos en español costarricense con "usted"**, frases cortas, sin emojis; cada texto visible existe también en inglés.
9. **Sin dependencias nuevas** salvo que un paso las nombre; las versiones están en el lockfile.

## Design system

Tokens definidos una vez en `src/app/globals.css`. Los componentes usan solo nombres de token, nunca hex sueltos.

| Role            | Light     | Dark      | Used for                                         |
| --------------- | --------- | --------- | ------------------------------------------------ |
| Primary         | `#0E2C4F` | `#3DBFA0` | botones primarios, títulos, sidebar              |
| Accent          | `#1F9E7E` | `#3DBFA0` | estados activos, foco, iconos (no texto pequeño) |
| CTA             | `#157A60` | `#3DBFA0` | botón principal con texto blanco                 |
| Link            | `#1A4576` | `#3DBFA0` | enlaces                                          |
| Background      | `#FAFAF7` | `#0A1F36` | página                                           |
| Surface         | `#FFFFFF` | `#10263F` | tarjetas, paneles, modales                       |
| Border          | `#E5E3DE` | `#1A4576` | divisores, inputs                                |
| Text            | `#0E2C4F` | `#FAFAF7` | texto                                            |
| Muted text      | `#5C6478` | `#8691A3` | texto secundario, eyebrows                       |
| Destructive     | `#B5473A` | `#E07A6E` | peligro, fuera de rango, vencido                 |
| Warning (texto) | `#8C5A14` | `#E0A74F` | advertencias                                     |
| Success (texto) | `#157A60` | `#3DBFA0` | confirmaciones                                   |

- **Type:** Manrope (variable 200–800, `src/app/fonts/Manrope.ttf` vía `next/font/local`). Display 800, titulares 700, eyebrow 600 en MAYÚSCULAS con tracking 0.24em, body 16/1.6, datos con `tabular-nums`.
- **Spacing:** base 4 px — 4, 8, 12, 16, 24, 32, 48, 64. Sin valores arbitrarios.
- **Radius:** 8 px botones, inputs y tarjetas; completo para avatares y badges.
- **Elevation:** casi plano — borde de 1 px; popover `0 4px 12px rgba(14, 44, 79, 0.08)`; modal `0 12px 32px rgba(14, 44, 79, 0.12)`.
- **Motion:** 150 ms `cubic-bezier(0.2, 0, 0, 1)`; solo transform y opacity; respetar `prefers-reduced-motion`.
- **Layout:** ancho máximo 1200 px; `lg` (1024) cambia bottom-nav → sidebar; objetivos táctiles ≥ 44 px en la app del técnico.
- **Gráficos:** `#0E2C4F` → `#1F9E7E` → `#1A4576` → `#3DBFA0` → `#157A60` → `#5C6478` → `#8691A3`.

## Environment

| Variable                        | Required                    | Used by                              | Source                                      |
| ------------------------------- | --------------------------- | ------------------------------------ | ------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | yes (paso 11+)              | `src/lib/env.ts`                     | `pnpm db:env` / Supabase → API              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes (paso 11+)              | `src/lib/env.ts`                     | `pnpm db:env` / Supabase → API Keys         |
| `SUPABASE_SERVICE_ROLE_KEY`     | yes (paso 16+)              | `src/lib/supabase/admin.ts`          | `pnpm db:env` / Supabase → API Keys         |
| `NEXT_PUBLIC_SITE_URL`          | yes (paso 14+)              | enlaces de correo                    | local `http://127.0.0.1:3000`               |
| `EMAIL_TRANSPORT`               | yes (paso 40+)              | `src/lib/email/send.ts`              | `log` local, `resend` producción            |
| `RESEND_API_KEY`                | solo con `resend`           | `src/lib/email/send.ts`              | resend.com → API Keys                       |
| `RESEND_DEFAULT_FROM`           | yes (paso 40+)              | `src/lib/email/send.ts`              | dirección del dominio verificado            |
| `CRON_SECRET`                   | yes (paso 38+)              | `src/app/api/cron/daily/route.ts`    | `openssl rand -hex 32`                      |
| `LOG_LEVEL`                     | no                          | `src/lib/log.ts`                     | `info` por defecto                          |
| `VERCEL_ENV`                    | no (la fija Vercel)         | `isProduction()` en `src/lib/env.ts` | automática en Vercel; ausente en local y CI |
| `CI`                            | no (la fija GitHub Actions) | `playwright.config.ts`               | automática en CI; ausente en local          |

`.env.example` is committed and stays in sync. `.env*` files with real values never are.

## Rules

Deferred conventions — read the matching file before editing that area:

| File                        | Applies to                                             |
| --------------------------- | ------------------------------------------------------ |
| `.claude/rules/database.md` | `supabase/**`                                          |
| `.claude/rules/server.md`   | `src/server/**`, `src/app/api/**`, `src/lib/**`        |
| `.claude/rules/ui.md`       | `src/app/**/*.tsx`, `src/components/**`, `messages/**` |
| `.claude/rules/tests.md`    | `tests/**`, `supabase/tests/**`                        |

## Non-negotiable

1. **Toda tabla con RLS y aislamiento por `organization_id`;** una fila de otra organización o de otro cliente es invisible (404), nunca 403 con datos.
2. **Costos invisibles sin `costs.view`:** técnicos, líderes, control y clientes nunca ven costos ni márgenes, tampoco por API directa.
3. **El cliente admin (service role) solo en servidor** y solo después de verificar el permiso del usuario.
4. Never commit secrets, `.env.local`, or generated build output.
5. Never edit generated files by hand: migraciones ya en `main`, `src/lib/supabase/database.types.ts`, `src/components/ui/**` salvo ajustes de tokens.
6. Never mark a task done with a failing gate command, and never edit a `verify` command to make it pass.
7. No modifique `blueprints/` (es el plan, no código del proyecto), salvo el campo `status` de cada tarea en `tasks.json`.
