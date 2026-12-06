---

name: add-e2e-spec
description: Escribe un spec de Playwright contra el build real y Supabase local usando tests/e2e/helpers.ts. Úsela cuando un paso cree un archivo tests/e2e/*.spec.ts, pida probar un flujo por la interfaz, un guard de ruta o el aislamiento entre organizaciones.
---

# add-e2e-spec

## When to use

- El Verify de un paso corre `pnpm test:e2e tests/e2e/<archivo>.spec.ts`.
- Hay que probar un flujo por rol, un 404 por aislamiento o un mensaje de validación visible.

## Steps

1. Cree `tests/e2e/<archivo>.spec.ts` e importe solo en relativo: `import { login, USERS } from "./helpers";`. Un módulo de `src/` se importa como `../../src/<ruta>` (nunca `@/`) y ese módulo no puede importar con `@/`.
2. Prepare el estado con las fábricas de `helpers.ts` — `createPreventiveOrder`, `createCorrectiveOrder`, `startedOrder`, `fillRequiredResults`, `completedOrder`, `acceptedOrder`, `sentQuote` — o con `supabaseAdmin()` para datos de catálogo. Use `crypto.randomUUID()` en códigos y correos nuevos: el spec no puede depender del orden.
3. Inicie sesión con `login(page, USERS.<rol>)`; para otro rol use un contexto nuevo (`browser.newContext()`).
4. Localice por rol y nombre accesible (`getByRole`, `getByLabel`), nunca por clases CSS.
5. Afirme textos exactos del paso ("Indique el motivo del rechazo.") y efectos en la base con `supabaseAdmin()`.
6. Para una URL de otra organización o cliente, afirme la página 404 (`getByRole("heading", { name: ... })` del not-found o `response.status() === 404`).

## Verify

```bash
pnpm db:reset                                  # expect: exit 0 — base limpia con seed
pnpm test:e2e tests/e2e/<archivo>.spec.ts      # expect: exit 0, 0 failed
```

## Do not

- Usar `page.waitForTimeout`: espere por un localizador o una URL.
- Compartir estado entre specs o depender de datos creados por otro spec.
- Desactivar el rate limit o cambiar `login()`: ya envía una IP distinta por llamada.
- Saltar (`test.skip`) o marcar `test.fixme` para que el gate pase.
