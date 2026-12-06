---
description: Server actions, route handlers y librerías de servidor
paths:
  - "src/server/**"
  - "src/app/api/**"
  - "src/lib/**"
---

# Servidor

- Server actions en `src/server/<dominio>/*.ts` con `"use server"`; route handlers solo para health, cron, archivos, importación y callbacks de Auth (base `/api/v1`).
- Orden fijo: guard (`requireInternal`/`requireClient`) → `schema.safeParse` → `createSupabaseServerClient()` → consulta → `toResultError(error)` o `ok(data)`.
- Respuesta única: `Result<T>` de `src/lib/result.ts` — `{ ok: true, data }` o `{ ok: false, error: { code, message, fields? } }`. HTTP con `httpStatus(code)`.
- `getUser()` en el servidor, nunca `getSession()`.
- Solo `src/lib/env.ts` lee `process.env`, por grupo y de forma perezosa; una variable se exige desde el paso de la columna "Required by step" de §10 de `blueprint.md`.
- `src/lib/supabase/admin.ts` (service role) solo desde `src/server/**`, `src/app/api/**`, `src/lib/email/**`, `src/lib/pdf/**` y `src/lib/rate-limit.ts`, y siempre después de verificar el permiso del usuario.
- Handlers de escritura comparan el host de `Origin` con el header `Host`; distinto → 403.
- Handlers que generan PDF o XLSX: `export const runtime = "nodejs"` y `export const dynamic = "force-dynamic"`.
- URLs firmadas de Storage con vigencia de 300 segundos.
- Fechas de negocio en `America/Costa_Rica`; montos en CRC con `Intl.NumberFormat("es-CR")`.
- Nunca registre secretos ni datos personales; desde el paso 69 use `log()` de `src/lib/log.ts`.
- Una fila invisible por RLS se responde 404 (`NOT_FOUND`), nunca 403 con detalle.
