# My Maintenance Intelligence — agent instructions

SaaS multiempresa de mantenimiento electromecánico (Next.js 16 + Supabase), interfaz en español de Costa Rica e inglés.

## Commands

| Task                      | Command                                                        |
| ------------------------- | -------------------------------------------------------------- |
| Install                   | `pnpm install`                                                 |
| Dev / build               | `pnpm dev` · `pnpm build` · `pnpm smoke /api/health=200 /=307` |
| Typecheck / lint / format | `pnpm typecheck` · `pnpm lint` · `pnpm format`                 |
| Unit / E2E                | `pnpm test` · `pnpm test:e2e`                                  |
| Base de datos (Docker)    | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types`             |
| Nueva migración           | `pnpm exec supabase migration new <nombre>`                    |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` must pass before any task is marked done.

## Non-negotiable

1. Toda tabla con RLS y aislamiento por `organization_id`; datos de otra organización o cliente son invisibles (404).
2. Costos invisibles sin `costs.view`, también por API directa.
3. El cliente admin (service role) solo en servidor y después de verificar el permiso.
4. Never commit secrets, `.env.local`, or generated build output.
5. Never edit generated files by hand (`database.types.ts`, migraciones ya en `main`).
6. Never mark a task done with a failing gate command.
7. No modifique `blueprints/`, salvo el campo `status` de cada tarea en `tasks.json`.

Plan de construcción: `blueprints/my-maintenance-intelligence/tasks.json`. Full architecture, boundaries, and design tokens: see `CLAUDE.md` in this directory.
