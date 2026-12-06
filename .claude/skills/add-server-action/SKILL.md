---

name: add-server-action
description: Agrega una server action de Next.js con guard de permiso, validación zod y Result tipado. Úsela al crear o cambiar archivos en src/server/, al conectar un formulario a una mutación, o cuando un paso pida "acción", "guardar", "enviar" o "aprobar".
---

# add-server-action

## When to use

- Un formulario o botón de la UI necesita escribir en la base.
- Un paso nombra una función en `src/server/<dominio>/*.ts`.

## Steps

1. El archivo empieza con `"use server";` y vive en `src/server/<dominio>/`.
2. El esquema zod va en `src/lib/validation/<dominio>.ts` y lo comparten el formulario y la acción.
3. Orden dentro de la acción:
   1. `const ctx = await requireInternal("<permiso>")` (o `requireClient`) de `@/lib/auth/guards`.
   2. `const parsed = schema.safeParse(input)`; si falla → `fail("VALIDATION_FAILED", "<mensaje>", fields)`.
   3. `const supabase = await createSupabaseServerClient()` — la sesión del usuario, con RLS.
   4. Consulta o RPC; si `error` → `return toResultError(error)`.
   5. `revalidatePath(...)` de la ruta afectada y `return ok(data)`.
4. El cliente admin (`createSupabaseAdminClient`) solo después del paso 3.1 y solo para lo que RLS no permite por diseño (correo, PDF, invitaciones).
5. Los mensajes al usuario salen de `messages/catalog.json` o de `toResultError`, en español con "usted".

## Verify

```bash
pnpm format       # expect: exit 0
pnpm lint         # expect: exit 0
pnpm typecheck    # expect: exit 0
pnpm build        # expect: exit 0
```

## Do not

- Confiar solo en el guard o solo en RLS: van los dos.
- Devolver `error.message` de Postgres al usuario.
- Leer `process.env` fuera de `src/lib/env.ts`.
- Importar la acción en un componente cliente salvo como `action=` o prop.
