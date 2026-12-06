---

name: add-migration
description: Crea una migración SQL de Supabase con RLS, sus políticas y su prueba pgTAP, y regenera los tipos. Úsela cuando un paso diga "migración", "tabla nueva", "columna", "política RLS", "trigger" o "función SQL", o al tocar supabase/migrations.
---

# add-migration

## When to use

- Un paso de `tasks.json` crea o cambia tablas, vistas, triggers, funciones o políticas.
- Hay que agregar una columna o una restricción a una tabla existente.

## Steps

1. `pnpm exec supabase migration new <nombre_snake_case>` — la CLI elige el nombre del archivo; nunca lo invente ni lo renombre.
2. Escriba el SQL del bloque `-- §4.N` que nombra el paso en `blueprint.md` §4. Toda tabla nueva:
   `organization_id uuid not null`, FK compuesta `(organization_id, <padre>_id)`, `unique (organization_id, id)` si otra tabla la referencia, y `select private.apply_standard('public.<tabla>');` (RLS, `revoke` a `anon`, auditoría, `updated_at`).
3. Agregue las políticas de la _Matriz de políticas RLS_ de §4 para esa tabla, usando `public.auth_orgs_with('<permiso>')` o `public.has_permission(organization_id, '<permiso>')`, siempre `to authenticated`.
4. Funciones `security definer`: `set search_path = ''`, nombres calificados (`public.`, `private.`, `auth.`), `revoke execute … from public, anon` y `grant` explícito.
5. Escriba la prueba en `supabase/tests/database/<NN>_<nombre>.test.sql`: `begin; select plan(n); … select * from finish(); rollback;`, con `tests.authenticate_as(<uuid>)` por rol, un caso permitido y uno denegado por rol relevante.
6. `pnpm db:reset`, `pnpm db:test`, `pnpm db:types`.

## Verify

```bash
pnpm db:reset      # expect: exit 0 — todas las migraciones y seed.sql se aplican
pnpm db:test       # expect: exit 0 — todas las pruebas pgTAP pasan
pnpm db:types      # expect: exit 0 — src/lib/supabase/database.types.ts regenerado
pnpm typecheck     # expect: exit 0
```

## Do not

- Editar una migración que ya está en `main`: agregue una nueva.
- Crear una tabla sin RLS o con una política para `anon`.
- Escribir conteos fijos en las pruebas: compare contra filas que la propia prueba cuenta.
- Editar `src/lib/supabase/database.types.ts` a mano.
