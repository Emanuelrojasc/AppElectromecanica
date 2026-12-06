# Epic 01: Base

> Después de esta épica existe una app Next.js que compila, arranca con `next start`, responde `/api/health`, habla español e inglés, lleva la marca MMI, tiene shell responsive, es instalable como PWA y corre en CI.

| | |
|---|---|
| **Epic id** | `01-base` |
| **Tasks** | `E1-T1` … `E1-T8` |
| **Depends on** | nothing — start here (después del Bootstrap de §10, que ya corrió) |
| **Unlocks** | `02-data-security` |
| **Parallel with** | ninguna — todas las épicas siguientes dependen de esta |

You do not need any other file to complete this epic. Everything below is repeated here on purpose.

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
| E2E (un spec) | `pnpm test:e2e tests/e2e/<archivo>` — `playwright.config.ts` construye y arranca `next start` en el puerto 3100 |
| Smoke del build | `pnpm smoke /api/health=200 /=307` (exige `pnpm build` antes) |
| Base de datos local | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types` (no se usan en esta épica) |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` passes before any task here is marked done.

Ninguna tarea de esta épica necesita Docker ni Supabase local. `tests/e2e/helpers.ts`, `playwright.config.ts`, `vitest.config.ts`, `tests/setup.ts`, `scripts/smoke.mjs`, `biome.json`, `tsconfig.json`, `next.config.ts` y los binarios de marca ya están en la raíz: llegaron con la copia de `workspace/` del Bootstrap. No los reescriba; edítelos solo donde una tarea lo dice.

## Directory subtree

```
src/
  app/
    api/health/route.ts            # NEW (T1) — GET { ok: true, service: "mmi" }
    page.tsx                       # edit (T1) — redirect("/login")
    layout.tsx                     # edit (T3, T7) — Manrope, providers, SW
    globals.css                    # edit (T4) — tokens de §7
    manifest.ts                    # NEW (T7)
    fonts/Manrope.ttf, OFL.txt     # exists (workspace), read-only
    (auth)/login/page.tsx          # NEW (T5) — visual; la acción llega en la épica 02
    (app)/layout.tsx               # NEW (T6) — shell
    (app)/dashboard/page.tsx       # NEW (T6)
  i18n/request.ts, locale.ts       # NEW (T2)
  components/
    providers/theme-provider.tsx   # NEW (T3)
    shell/theme-toggle.tsx, sidebar.tsx, bottom-nav.tsx   # NEW (T3, T6)
    brand/logo.tsx, wordmark.tsx   # NEW (T5)
    pwa/sw-register.tsx            # NEW (T7)
  lib/design/tokens.ts             # NEW (T4)
messages/catalog.json              # NEW (T2)
next.config.ts                     # exists (workspace) — edit en T2
public/sw.js                       # NEW (T7)
public/brand/simbolo.png, simbolo-blanco.png   # exists (workspace), read-only
.github/workflows/ci.yml           # NEW (T8)
docs/DECISIONS.md                  # NEW (T8)
tests/
  unit/health.test.ts, messages-parity.test.ts, theme-toggle.test.tsx,
       tokens-contrast.test.ts, wordmark.test.tsx, ci-config.test.ts      # NEW
  e2e/login-visual.spec.ts, shell.spec.ts, pwa.spec.ts                    # NEW
  e2e/helpers.ts                   # exists (workspace), read-only
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| — | — | Esta épica no toca la base de datos. |

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| Bootstrap (§10) | scripts de `package.json`: `dev`, `build`, `start`, `typecheck`, `lint`, `format`, `test`, `test:e2e`, `smoke`, `db:*` | definidos con `npm pkg set` |
| `workspace/` | `scripts/smoke.mjs` | `node scripts/smoke.mjs <ruta=status>…`: arranca el build en :3100; exit 0 si todo coincide, 1 si un status difiere, 2 por uso incorrecto o falta de `.next/BUILD_ID` |
| `workspace/` | `tests/e2e/helpers.ts` → `login(page, email)`, `USERS`, `DEMO_PASSWORD` | `login` llena "Correo electrónico"/"Contraseña" y pulsa "Ingresar" |
| shadcn (Bootstrap) | `@/components/ui/*` (button, input, label, sonner, …) | componentes editables |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/i18n/locale.ts` → `resolveLocale` | `(value: string \| undefined) => "es" \| "en"` | 02, 06 |
| `src/i18n/locale.ts` → `defineCopy` | `<T>(copy: { es: T; en: T }) => { es: T; en: T }` | todas |
| `src/lib/design/tokens.ts` → `tokens`, `contrastRatio` | `tokens.light/dark`, `chartSeries`; `(a: string, b: string) => number` | 09 |
| `src/components/shell/theme-toggle.tsx` → `ThemeToggle` | componente cliente sin props | 02, 05 |
| `src/app/(app)/layout.tsx` | layout del área interna con `<main id="main">` | 02 (guard), 05 (campana) |

## Conventions that bite in this area

- Textos compartidos en `messages/catalog.json` con forma `{ "es": {…}, "en": {…} }`; textos propios de una funcionalidad con `defineCopy` en el mismo archivo. Trato de usted en español.
- Biome es el único lint/format (comillas dobles, punto y coma, 2 espacios, ancho 100). Ejecute `pnpm format` antes de cada Verify.
- Nunca `middleware.ts`: el proxy de Next 16 es `src/proxy.ts` (épica 02).
- `next.config.ts` conserva `cacheComponents: false` y `poweredByHeader: false`.
- Los colores salen de los tokens CSS (`--primary`, `--cta`, `--accent`, …); nunca hex sueltos en componentes. CTA = `#157A60` (blanco sobre `#1F9E7E` no llega a 4.5:1).
- Objetivos táctiles ≥ 44 px en móvil; un `h1` por página; enlace "Saltar al contenido".

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E1-T1` — Health endpoint y smoke del build

**Depends on:** nothing · **Priority:** p0 — metadata for scope cuts, not a running order

Crear el primer punto de entrada y **ejecutarlo**: el handler `GET` devuelve `NextResponse.json({ ok: true, service: "mmi" })` con 200 y `export const dynamic = "force-dynamic"`, sin tocar la base. La página raíz reemplaza la del scaffold por un Server Component que llama `redirect("/login")` (307). La prueba unitaria lleva el docblock `// @vitest-environment node` e importa `GET` desde `@/app/api/health/route`.

**Files**
- `src/app/api/health/route.ts` — new
- `src/app/page.tsx` — edit: reemplaza la página del scaffold
- `tests/unit/health.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/health.test.ts` runs **THE SYSTEM SHALL** assert that `GET` from `src/app/api/health/route.ts` returns status 200 with body `{"ok":true,"service":"mmi"}`.
2. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.
3. **WHEN** `pnpm smoke /api/health=200 /=307` runs after the build **THE SYSTEM SHALL** start the built app on port 3100 and exit 0 because `/api/health` answers 200 and `/` answers 307.
4. **WHEN** `node scripts/smoke.mjs /no-existe=200` runs **THE SYSTEM SHALL** exit 1 because that path answers 404, proving the smoke check fails for a status mismatch and not for a usage error.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/health.test.ts
pnpm build
pnpm smoke /api/health=200 /=307
rc=0; node scripts/smoke.mjs /no-existe=200 || rc=$?; test "$rc" -eq 1
```

**Checkpoint**

```bash
git add -A && git commit -m "step 1: health-smoke"
git tag step-01-health-smoke
```

Run both after the last `Verify` command exits 0, before starting the next task. The tag is this task's rollback target and the thing the build's final gate counts. Never invent the tag: copy the `checkpoint` field.

### `E1-T2` — i18n es/en sin prefijo

**Depends on:** `E1-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`src/i18n/locale.ts` exporta `locales = ["es", "en"] as const`, `type Locale`, `resolveLocale` (devuelve `"es"` salvo que el valor sea exactamente `"en"`) y `defineCopy`. `src/i18n/request.ts` usa `getRequestConfig` de `next-intl/server`: lee la cookie `NEXT_LOCALE` con `cookies()`, aplica `resolveLocale` y devuelve `{ locale, messages: catalog[locale], timeZone: "America/Costa_Rica" }`. `messages/catalog.json` trae los textos compartidos de las épicas 01–02: `common` (appName "My Maintenance Intelligence", guardar, cancelar, reintentar, cargando, sinConexion), `theme` (toDark "Cambiar a modo oscuro", toLight "Cambiar a modo claro"), `shell` (skipToContent "Saltar al contenido", navPrincipal "Principal", navInferior "Navegación inferior", logout "Cerrar sesión"), `nav` (dashboard, clients, equipment, orders, calendar, tech, quotes, settings), `auth.login` (title "Ingresar.", email "Correo electrónico", password "Contraseña", submit "Ingresar", invalid "Correo o contraseña incorrectos.", forgot "¿Olvidó su contraseña?", tagline "Del mantenimiento a la decisión."), `auth.forgot`, `auth.reset`, `auth.invite`, `settings.users`, `settings.roles` y `errors` (un texto por código: VALIDATION_FAILED, UNAUTHENTICATED, FORBIDDEN, NOT_FOUND, INVALID_TRANSITION, PRECONDITION_FAILED, CONFLICT, RATE_LIMITED, INTERNAL), con su traducción en `en` (tagline "From maintenance to decision."). En `next.config.ts` envuelva la configuración con `createNextIntlPlugin("./src/i18n/request.ts")` sin perder `cacheComponents: false` ni `poweredByHeader: false`.

**Files**
- `src/i18n/request.ts` — new
- `src/i18n/locale.ts` — new
- `messages/catalog.json` — new
- `next.config.ts` — edit: plugin de next-intl
- `tests/unit/messages-parity.test.ts` — new: aplana `es` y `en`, compara claves, ninguna cadena vacía, prueba `resolveLocale`

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/messages-parity.test.ts` runs **THE SYSTEM SHALL** assert that `catalog.es` and `catalog.en` in `messages/catalog.json` have the same set of keys and no empty string values.
2. **WHEN** `resolveLocale` receives `undefined`, `"fr"` or `"es"` **THE SYSTEM SHALL** return `"es"`, and for `"en"` it SHALL return `"en"`.
3. **WHEN** `pnpm build` runs with the next-intl plugin in `next.config.ts` **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/messages-parity.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 2: i18n"
git tag step-02-i18n
```

### `E1-T3` — Layout raíz: Manrope, tema, i18n

**Depends on:** `E1-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

El layout raíz carga la fuente autoalojada con `next/font/local` (`src: "./fonts/Manrope.ttf"`, `weight: "200 800"`, `display: "swap"`, `variable: "--font-manrope"`), renderiza `<html lang={locale} suppressHydrationWarning className={manrope.variable}>`, `NextIntlClientProvider` (con `getLocale()`/`getMessages()`), `ThemeProvider`, el `Toaster` de `@/components/ui/sonner` y el enlace "Saltar al contenido" a `#main`; `metadata.title = "My Maintenance Intelligence"`. El proveedor de tema envuelve next-themes con `attribute="class"`, `defaultTheme="light"`, `enableSystem={false}`. El toggle es un botón ≥ 44 px con `aria-label` de `theme.toDark`/`theme.toLight`. La prueba simula `next-themes` con `vi.mock` y renderiza dentro de `NextIntlClientProvider` con `catalog.es`.

**Files**
- `src/app/layout.tsx` — edit: reemplaza el layout del scaffold
- `src/components/providers/theme-provider.tsx` — new (`"use client"`)
- `src/components/shell/theme-toggle.tsx` — new (`"use client"`)
- `tests/unit/theme-toggle.test.tsx` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/theme-toggle.test.tsx` runs **THE SYSTEM SHALL** assert that clicking the button labelled "Cambiar a modo oscuro" calls `setTheme("dark")`.
2. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0 with `src/app/layout.tsx` loading `./fonts/Manrope.ttf` through `next/font/local` with `display: "swap"`.
3. **WHEN** `pnpm smoke /api/health=200 /=307` runs after the build **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/theme-toggle.test.tsx
pnpm build
grep -q 'Manrope.ttf' src/app/layout.tsx
grep -q 'display: "swap"' src/app/layout.tsx
pnpm smoke /api/health=200 /=307
```

**Checkpoint**

```bash
git add -A && git commit -m "step 3: root-layout"
git tag step-03-root-layout
```

### `E1-T4` — Tokens de diseño y contraste

**Depends on:** `E1-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

`tokens.ts` exporta `tokens = { light, dark }` con las claves primary, primaryFg, accent, cta, link, background, surface, border, fg, fgMuted, fgSubtle, destructive, warning, warningFg, success, successFg, info (los hex son los de la tabla de colores de `CLAUDE.md` / §7), `chartSeries` (7 colores) y `contrastRatio` (fórmula WCAG de luminancia relativa). `globals.css` (el que dejó shadcn) lleva `@import "tailwindcss";`, variables `:root` y `.dark` con los mismos hex mapeados a las variables de shadcn (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted-foreground`, `--border`, `--destructive`, `--radius: 0.5rem`), `@theme inline` con `--font-sans: var(--font-manrope), system-ui, sans-serif`, la regla global `prefers-reduced-motion: reduce` y la utilidad `.tabular`. La prueba recorre los pares de texto (≥ 4.5) y de componente (≥ 3) en claro y oscuro y confirma que cada hex de `tokens.light` aparece en `globals.css`.

**Files**
- `src/app/globals.css` — edit (incluye `@source not "../../blueprints";` justo después del último `@import` (si queda entre los `@import`, Biome falla con `noInvalidPositionAtImportRule`): Tailwind v4 recorre el repositorio y `blueprints/` está comprometido)
- `src/lib/design/tokens.ts` — new
- `tests/unit/tokens-contrast.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/tokens-contrast.test.ts` runs **THE SYSTEM SHALL** assert a contrast ratio of at least 4.5 for every text pair and at least 3 for every component pair listed in the test, in light and dark mode.
2. **WHEN** the same test reads `src/app/globals.css` **THE SYSTEM SHALL** find every hex value of `tokens.light` in it.
3. **WHEN** `contrastRatio("#FFFFFF", "#1F9E7E")` is computed **THE SYSTEM SHALL** return a value below 4.5, which is why the CTA token is `#157A60`.
4. **WHEN** `src/app/globals.css` is read **THE SYSTEM SHALL** contain the line `@source not "../../blueprints";`.
5. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/tokens-contrast.test.ts
grep -qxF '@source not "../../blueprints";' src/app/globals.css
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 4: design-tokens"
git tag step-04-design-tokens
```

### `E1-T5` — Marca y pantalla de login (visual)

**Depends on:** `E1-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

`Logo` usa `next/image` con `/brand/simbolo.png` (o `/brand/simbolo-blanco.png` con `variant="light-on-dark"`), `alt="My Maintenance Intelligence"`, mínimo 24 px, nunca recoloreado. `Wordmark` es texto vivo: "MY MAINTENANCE" (peso 800, `--fg`, tracking −0.01em) sobre "INTELLIGENCE" (600, `--accent`, tracking 0.34em), con `orientation`. La página `/login` muestra el lockup vertical, un único `h1` "Ingresar.", la tagline y el formulario con etiquetas visibles y botón CTA ≥ 44 px; aún sin acción (se conecta en `E2-T4`).

**Files**
- `src/components/brand/wordmark.tsx` — new
- `src/components/brand/logo.tsx` — new
- `src/app/(auth)/login/page.tsx` — new
- `tests/unit/wordmark.test.tsx` — new
- `tests/e2e/login-visual.spec.ts` — new: 1440 px y 375 px, `h1`, alt del logo, inputs por etiqueta, sin scroll horizontal

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/wordmark.test.tsx` runs **THE SYSTEM SHALL** find the texts "MY MAINTENANCE" and "INTELLIGENCE" in the rendered wordmark.
2. **WHEN** `/login` is opened at 375 px and at 1440 px wide **THE SYSTEM SHALL** render exactly one `h1` with "Ingresar.", the logo image with alt "My Maintenance Intelligence", and no horizontal scroll.
3. **WHEN** the login form is inspected **THE SYSTEM SHALL** expose inputs labelled "Correo electrónico" and "Contraseña" and a button "Ingresar" at least 44 px tall.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/wordmark.test.tsx
pnpm test:e2e tests/e2e/login-visual.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 5: brand-login"
git tag step-05-brand-login
```

### `E1-T6` — App shell: sidebar y bottom-nav

**Depends on:** `E1-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

El layout `(app)` arma `Sidebar` (visible desde `lg`, fondo Navy 900, logo blanco, `<nav aria-label="Principal">`), topbar con wordmark horizontal y `ThemeToggle`, `<main id="main">` y `BottomNav` (`"use client"`, `<nav aria-label="Navegación inferior">` fija abajo bajo `lg`, 4 destinos: dashboard, orders, tech, settings, cada enlace ≥ 44 × 44 px con `aria-current="page"` en el activo). El dashboard muestra eyebrow "PANEL", titular "Resumen." y texto secundario. El spec abre `/dashboard` y, **si la URL termina en `/login`, inicia sesión con `login(page, USERS.admin)`** y vuelve, para seguir pasando cuando llegue el guard (`E2-T5`).

**Files**
- `src/app/(app)/layout.tsx` — new
- `src/components/shell/sidebar.tsx` — new
- `src/components/shell/bottom-nav.tsx` — new
- `src/app/(app)/dashboard/page.tsx` — new
- `tests/e2e/shell.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `/dashboard` is opened at 1440 px **THE SYSTEM SHALL** show the navigation landmark "Principal" and hide "Navegación inferior".
2. **WHEN** `/dashboard` is opened at 375 px **THE SYSTEM SHALL** show "Navegación inferior" with every link at least 44 px tall and hide "Principal".
3. **WHEN** either width is rendered **THE SYSTEM SHALL** have `document.documentElement.scrollWidth` not greater than `clientWidth`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test:e2e tests/e2e/shell.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 6: app-shell"
git tag step-06-app-shell
```

### `E1-T7` — PWA: manifest y service worker

**Depends on:** `E1-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`manifest.ts` devuelve `name: "My Maintenance Intelligence"`, `short_name: "MMI"`, `start_url: "/"`, `display: "standalone"`, `background_color: "#FAFAF7"`, `theme_color: "#0E2C4F"` e icono `/brand/simbolo.png`. `public/sw.js` es mínimo y escrito a mano: `install` → `skipWaiting()`, `activate` → `clients.claim()`, `fetch` solo para navegaciones con red primero y una página HTML mínima "Sin conexión" si falla; no cachea datos ni API (no hay modo offline en v1; no use `@serwist/next`). `SwRegister` registra `/sw.js` en `useEffect` fuera de `next dev`; el layout lo monta y declara `themeColor` vía `viewport`.

**Files**
- `src/app/manifest.ts` — new
- `public/sw.js` — new
- `src/components/pwa/sw-register.tsx` — new
- `src/app/layout.tsx` — edit: monta `<SwRegister />`
- `tests/e2e/pwa.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `GET /manifest.webmanifest` is requested **THE SYSTEM SHALL** respond 200 with JSON whose `name` is "My Maintenance Intelligence" and `display` is "standalone".
2. **WHEN** `GET /sw.js` is requested **THE SYSTEM SHALL** respond 200 with a JavaScript content type.
3. **WHEN** `/login` has loaded in the production build **THE SYSTEM SHALL** have a registered service worker.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test:e2e tests/e2e/pwa.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 7: pwa"
git tag step-07-pwa
```

### `E1-T8` — CI y registro de decisiones

**Depends on:** `E1-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

`ci.yml` corre en `push` y `pull_request` a `main` con tres jobs en `ubuntu-latest`, cada uno con `actions/checkout@v4`, `actions/setup-node@v4` (`node-version-file: .nvmrc`), `npm install -g --allow-scripts=pnpm pnpm@12.26.0` (sin `--allow-scripts=pnpm` el binario queda como stub sin shebang) y `pnpm install --frozen-lockfile` — las versiones `@v4` de las acciones son **UNVERIFIED** (no están en el informe de versiones; anotado 2026-12-06): no las cambie en el build, se confirman en la lista de lanzamiento de §20.1 —: `quality` (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`), `database` (`pnpm db:reset`, `pnpm db:test`) y `e2e`, que depende de `database` (`pnpm exec playwright install --with-deps chromium`, `pnpm db:reset`, `pnpm test:e2e`). `docs/DECISIONS.md` copia la tabla de decisiones de `blueprint.md` §20.3 con el encabezado `| # | Decisión | Alternativa descartada | Por qué | Se revierte si |` (es la única lectura de `blueprint.md` que esta épica necesita: el contenido es un documento, no código). La prueba lee ambos archivos como texto.

**Files**
- `.github/workflows/ci.yml` — new
- `tests/unit/ci-config.test.ts` — new
- `docs/DECISIONS.md` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `pnpm test tests/unit/ci-config.test.ts` runs **THE SYSTEM SHALL** assert that `.github/workflows/ci.yml` contains the commands `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm db:test` and `pnpm test:e2e` and the setting `node-version-file: .nvmrc`.
2. **WHEN** the same test reads `docs/DECISIONS.md` **THE SYSTEM SHALL** find the header `| # | Decisión |`.
3. **WHEN** `pnpm test` runs the whole unit suite **THE SYSTEM SHALL** exit 0 with 0 failed.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/ci-config.test.ts
pnpm test
```

**Checkpoint**

```bash
git add -A && git commit -m "step 8: ci"
git tag step-08-ci
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** `pnpm build` and then `pnpm smoke /api/health=200 /=307` run **THE SYSTEM SHALL** exit 0 on both.
2. **WHEN** the full unit suite and the three E2E specs of this epic run **THE SYSTEM SHALL** exit 0 with 0 failed.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm smoke /api/health=200 /=307
pnpm test:e2e tests/e2e/login-visual.spec.ts tests/e2e/shell.spec.ts tests/e2e/pwa.spec.ts
```

Run from the project root. Both criteria must be decidable by these commands.

## Pitfalls

- **Cache Components** — Next 16 lo activa por defecto en proyectos nuevos; `next.config.ts` (workspace) lo deja en `false`. No lo borre al agregar el plugin de next-intl.
- **Fuente variable** — `Manrope.ttf` es variable; declare `weight: "200 800"` o Next falla al construir.
- **El spec del shell debe sobrevivir al guard** — el login condicional es lo que mantiene verde `shell.spec.ts` después de `E2-T5`; no lo quite.
- **Service worker en desarrollo** — registrarlo en `next dev` cachea navegaciones viejas; registre solo en producción.
- **`pnpm smoke` sin build** — sale 2 (uso). Siempre `pnpm build` antes.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `git tag -l 'step-*'` lists `step-01-health-smoke` … `step-08-ci`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
