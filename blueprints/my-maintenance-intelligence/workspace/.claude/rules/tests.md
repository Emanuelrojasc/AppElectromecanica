---
description: Pruebas unitarias, E2E y pgTAP
paths:
  - "tests/**"
  - "supabase/tests/**"
---

# Pruebas

- Unitarias en `tests/unit/*.test.ts(x)` (Vitest, jsdom). Pruebas de servidor con el docblock `// @vitest-environment node` en la primera línea.
- Vitest no lee `.env.local`: `tests/setup.ts` fija valores falsos; para otro valor use `vi.stubEnv` y `vi.unstubAllEnvs()` al terminar.
- Imports con `@/` en unitarias (alias de `vitest.config.ts`). Los specs E2E importan solo en relativo (`./helpers`, `../../src/lib/money/tax`), nunca `@/`; un módulo de `src/` que importe un spec no puede importar a su vez con `@/`.
- E2E en `tests/e2e/*.spec.ts` contra `next start` en :3100 y Supabase local; cada gate E2E empieza con `pnpm db:reset`.
- Prepare datos con las fábricas de `tests/e2e/helpers.ts` y valores únicos (`crypto.randomUUID()`); ningún spec depende de otro.
- La suite completa corre sobre una sola `db:reset`: no dependa de datos sembrados que otro spec cambia ni deje cambiados los sembrados. Si necesita un equipo sin preventiva abierta, créelo; si cambia la configuración de `ORG_A`, fíjela en `beforeAll` y restáurela en `afterAll`; si publica o aprueba versiones, hágalo sobre una plantilla o procedimiento propio de un tipo de equipo propio.
- Inicie sesión siempre con `login(page, USERS.<rol>)`: envía una IP distinta por llamada y así el rate limit del login no corta la suite.
- Localice por rol y nombre accesible; nunca `waitForTimeout`.
- Afirme propiedades (`exit 0`, "0 filas", primera línea del CSV, `%PDF-` al inicio), no conteos escritos a mano.
- Nunca `test.skip`, `test.only` ni `test.fixme` en un archivo comprometido; nunca edite un `verify` de `tasks.json`.
- pgTAP: `begin; select plan(n); … select * from finish(); rollback;` con `tests.authenticate_as` / `tests.clear_auth`.
- Archivos de fixtures en `tests/fixtures/`; ningún golden file byte a byte.
