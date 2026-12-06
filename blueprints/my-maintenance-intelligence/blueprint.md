# My Maintenance Intelligence — Blueprint

> Generado por The Architect el 2026-12-05
> Shape: saas-webapp · `knowledge/shapes/saas-webapp.md`
> Runtime track: ts-node · `knowledge/runtime-tracks/ts-node.md`
> Modo de emisión: bundle
> Versión del blueprint: 1
> Versiones verificadas por última vez: 2026-12-05 — ver §11 para la procedencia por paquete

**Cómo leer este documento.** Este archivo explica el *porqué*. `epics/*.md` explican el *cómo* de cada
grupo de pasos y son autocontenidos. `tasks.json` decide *qué sigue*. `workspace/` es el único
directorio que se copia al proyecto: el bloque de Bootstrap de §10 lo copia a la raíz del repositorio
con un comando no destructivo (`rsync -a --ignore-existing`), antes del paso 1.

Palabras clave EARS: los criterios usan `WHEN … THE SYSTEM SHALL …` en inglés (convención fija de la
plantilla); todo lo demás está en español. Código, tablas, columnas y rutas están en inglés.

---

## 1. Project Overview & Non-Goals

### Vision

My Maintenance Intelligence (MMI) es una plataforma web *mobile-first*, multiempresa, que una empresa
de mantenimiento electromecánico de Costa Rica usa para administrar a sus clientes finales, sus sedes
y sus equipos —transformadores de media tensión primero; UPS, plantas eléctricas, aires acondicionados
y chillers después— y para ejecutar en campo órdenes preventivas y correctivas con cuadrillas: el
técnico sigue en su teléfono un procedimiento de seguridad versionado y bloqueante, completa el
checklist con mediciones validadas por rango, toma fotos con GPS según la política de la empresa,
registra repuestos, viáticos y observaciones, cierra la orden y recoge la firma del cliente; el sistema
genera un informe PDF inmutable con el logo de la empresa de mantenimiento y se lo envía al cliente.

El cliente final entra a un portal propio donde solo ve los datos de su `client_id`: historial y
tendencias de sus equipos, cotizaciones por aprobar, trabajos por recibir (aceptar, aceptar con
observaciones o rechazar, con firma), reportes de falla, calificaciones y reclamos. La jefatura de la
empresa de mantenimiento ve costos internos y márgenes que ningún otro rol puede leer —ni por la
interfaz, ni por una llamada directa a la base de datos—, controla la vida útil de componentes y
exporta vistas en español para Power BI. El desarrollador (superadministrador de plataforma) vende
MMI como SaaS y da de alta a cada empresa con su propio remitente de correo; la primera empresa
cliente atiende a ~110 clientes finales.

### Users

| Persona | Qué viene a hacer | Frecuencia |
|---|---|---|
| Superadministrador de plataforma (desarrollador) | Crear organizaciones y configurar su remitente de correo | Al dar de alta una empresa |
| Administrador / Jefatura | Configurar la organización, usuarios y roles; revisar costos, gastos, vida útil, reclamos y analítica | Diaria |
| Líder de mantenimiento / Jefe de cuadrilla | Plantillas, órdenes, correctivos, cotizaciones, aprobación de gastos, preventivos sugeridos | Diaria |
| Control de cuadrillas y cotizaciones | Asignar cuadrillas, cotizar y pedir aprobación (sin costos) | Diaria |
| Técnico | Ejecutar sus órdenes en el teléfono: seguridad, checklist, fotos, repuestos, viáticos, cierre, firma | Diaria, en campo |
| Jefe del cliente | Ver equipos e informes de su empresa, aprobar cotizaciones, reportar fallas, calificar | Semanal |
| Responsable designado del cliente | Dar el recibido de trabajos, reportar fallas, calificar | Por cada visita |

### Goals — v1 scope

1. Aislamiento multiempresa y por cliente aplicado por RLS en Postgres y probado con pgTAP en cada tabla.
2. Permisos granulares: catálogo fijo de permisos, roles editables por organización y una sola función `has_permission`.
3. Clientes, sedes, contactos y equipos con datos de placa, cargables desde Excel/CSV con validación fila por fila.
4. Plantillas de checklist y procedimientos de seguridad versionados; las órdenes guardan una copia (snapshot) inmutable.
5. Órdenes multi-equipo de una misma sede con máquina de estados validada en la base de datos.
6. App del técnico: seguridad previa bloqueante, checklist con validación de rango, fotos comprimidas con GPS, borrador local, firma, cierre validado.
7. Informe PDF inmutable por orden en el idioma del contacto principal, enviado por correo y descargable en el portal.
8. Cotizaciones con PDF y aprobación del cliente, autorización directa, repuestos, mano de obra y costos visibles solo con `costs.view`.
9. Viáticos vinculados a la orden con aprobación (nadie aprueba lo propio), vida útil de componentes, calificaciones y reclamos.
10. Dashboards, vistas `analytics_*` en español para Power BI y exportaciones CSV/XLSX que respetan organización y permisos.

### Non-Goals — explicitly out of scope for v1

| No se construye | Por qué no ahora | Revisar cuando |
|---|---|---|
| App nativa (App Store / Play Store) | La PWA instalable cubre cámara, GPS y pantalla de inicio; una app nativa duplica la superficie | El piloto reporta una capacidad que la PWA no puede dar (p. ej. captura en segundo plano) |
| Modo offline completo con sincronización | Resolver conflictos de escritura multiusuario es un subsistema propio; v1 ofrece borrador local y reintento de fotos | Más del 20 % de las órdenes del piloto quedan sin enviar por conectividad |
| QR por equipo | `equipment.internal_code` queda listo; la impresión y lectura de QR no se validó con usuarios | La empresa etiqueta físicamente sus equipos |
| OCR de facturas de viáticos | Precisión variable y costo por documento | El volumen de viáticos supera lo que la jefatura revisa a mano |
| Factura electrónica de Hacienda / integración contable | Requiere certificación y un proveedor fiscal; `billing_records` es un registro no fiscal | La empresa pide emitir comprobantes desde MMI |
| Firma digital certificada | La firma en pantalla es una imagen y la interfaz lo dice | Un cliente exige firma con validez legal reforzada |
| WhatsApp / YCloud | `notifications.channel` queda preparado; el canal no se implementa | El correo deja de ser suficiente para avisos urgentes |
| Inventario / existencias | El catálogo de repuestos no lleva stock | La empresa necesita controlar bodega |
| IA predictiva / voz a texto propio | Sin datos históricos suficientes; el dictado lo da el teclado del teléfono | Haya 12 meses de mediciones en producción |
| Cobro de suscripción / billing de la plataforma | El desarrollador factura por fuera; `organizations.plan` es solo texto | Haya más de 5 organizaciones pagando |
| Landing de marketing | `/` redirige a `/login` o al panel | Se lance una campaña comercial pública |
| Asesoría legal o de seguridad ocupacional | El software documenta y aplica un flujo; no sustituye evaluación de riesgos, LOTO físico, verificación de ausencia de tensión ni supervisión SST | Nunca dentro del producto: lo aprueba personal competente del cliente |

**El builder no implementa nada de esta tabla**, aunque parezca un agregado pequeño mientras trabaja en
un paso vecino. Si un paso parece requerir un no-objetivo, es un defecto del blueprint: deténgase y
repórtelo en lugar de ampliar el alcance.

### Success metrics

| Métrica | Meta | Cómo se mide |
|---|---|---|
| Fugas entre organizaciones o clientes | 0 filas en toda la matriz pgTAP | `pnpm db:test` (archivos `supabase/tests/database/*.test.sql`) |
| Órdenes del piloto cerradas en la app con informe PDF | 100 % de las órdenes del piloto | `select count(*) filter (where report_pdf_path is not null)::numeric / count(*) from work_orders where status in ('pending_acceptance','accepted')` |
| Pasos críticos de seguridad omitidos | 0 órdenes `in_progress` con pasos críticos sin respuesta cuando la política lo exige | prueba pgTAP `13_state_machine.test.sql` + consulta de auditoría sobre `work_order_status_history` |
| Fotos con `gps_status <> 'ok'` en organizaciones con política `required` | 0 | `select count(*) from work_order_photos p join organizations o on o.id = p.organization_id where o.gps_policy = 'required' and p.gps_status <> 'ok'` |
| Cotizaciones aprobadas en el portal (sin papel) | ≥ 80 % de las cotizaciones aprobadas del piloto | `quote_approvals` con `decision = 'approved'` frente a `quotes.status = 'approved'` |

No hay fechas: la prioridad declarada del dueño es calidad antes que velocidad; el orden es por dependencias.

---

## 2. Tech Stack

**Runtime track: ts-node.** Esta tabla nombra *elecciones*, no versiones. Cada versión vive en la §11
y solo ahí.

Los pines vienen del informe de `stack-researcher` de esta sesión (verificado en vivo el 2026-12-05),
que es la autoridad. `knowledge/runtime-tracks/ts-node.md` es solo respaldo, y en este blueprint no
aportó ningún pin: el informe resolvió todos los paquetes o los marcó como no verificados.

| Capa | Elección | Por qué esta y no otra |
|---|---|---|
| Lenguaje / runtime | TypeScript sobre Node 24.x | Un solo lenguaje para UI, server actions, route handlers y scripts. Node 24 y no 26: ambos son LTS, pero 24 lleva más tiempo en LTS y Vercel lo soporta; se fija solo el major |
| Framework | Next.js (App Router, `src/`) | Server Components + server actions eliminan una API intermedia; Vercel lo despliega sin configuración. Se descartó un SPA con API aparte porque duplica la capa de autorización |
| Estilos | Tailwind CSS v4 con tokens en `@theme` | Configuración CSS-first, sin runtime; los tokens de marca viven en un solo archivo CSS. Se descartó CSS-in-JS en runtime porque obliga a componentes cliente |
| Componentes | shadcn/ui (código copiado al repo) + lucide-react + sonner | Primitivas accesibles que se editan en el repo, sin dependencia de una librería de UI cerrada |
| Base de datos | Supabase Postgres (us-east-1, plan Pro en producción, proyecto aparte para staging) | RLS en la base es la única barrera que también protege llamadas directas con el JWT del usuario; Auth, Storage y Realtime en el mismo proveedor |
| Acceso a datos | `@supabase/ssr` + `@supabase/supabase-js`, migraciones SQL con Supabase CLI, **sin ORM** | Las políticas RLS, triggers y funciones se escriben en SQL de todos modos; un ORM sería un segundo sistema de migraciones (combinación prohibida en stack-compatibility) |
| Auth | Supabase Auth (email + contraseña, invitaciones, recuperación) | Fila "Lean SaaS": un solo dueño de sesión y `auth.uid()` disponible dentro de las políticas RLS. Nunca un segundo proveedor de identidad |
| Trabajo en segundo plano | Vercel Cron diario → Route Handler `GET /api/cron/daily` protegido con `CRON_SECRET` | Las tareas son diarias e idempotentes (preventivos sugeridos, vencimiento de cotizaciones); no justifican una cola |
| Pagos | NOT APPLICABLE — v1 no cobra suscripciones (Non-Goal); `organizations.plan` es texto informativo | — |
| Archivos | Supabase Storage, buckets privados con rutas `{organization_id}/…` y URLs firmadas temporales | Las políticas de Storage reutilizan las mismas funciones de permisos que RLS |
| Correo / notificaciones | Resend (clave de plataforma, remitente por organización) + tabla `notifications` con Realtime solo para avisos in-app | Resend tiene SDK Node y dominios verificados por organización; Realtime de base de datos evita operar un servidor de WebSockets |
| Hosting | Vercel (app + cron) + Supabase | Despliegue sin configuración del framework elegido |
| Gestor de paquetes | pnpm | Node_modules estricto que detecta dependencias fantasma; instalado con `npm install -g` porque corepack no está garantizado |

Otras elecciones fijas (todas con pin en §11): next-intl (es/en sin prefijo en la URL), react-hook-form
+ zod (zod también para env y fronteras de API), @tanstack/react-query solo en el wizard del técnico,
@react-pdf/renderer en servidor, read-excel-file / write-excel-file / papaparse para importación y
exportación, signature_pad para la firma, idb-keyval para el borrador local, recharts, date-fns,
next-themes, Biome (único lint/format), Vitest + pgTAP + Playwright.

### Compatibility check

Revisado contra `knowledge/stack-compatibility.md`:

- **Fila "Lean SaaS"**: Supabase Auth es el único proveedor de identidad; no hay Clerk ni otra librería de auth. Sin facturación de plataforma, la parte merchant-of-record no aplica.
- **Linter con parser CSS + Tailwind v4**: `biome.json` (§19.6) lleva `css.parser.tailwindDirectives: true` desde antes del primer `lint`.
- **Dos sistemas de migraciones**: solo Supabase CLI escribe el esquema; el dashboard de Supabase es de solo lectura para el esquema.
- **Proceso de larga duración en host serverless**: no hay workers ni colas en memoria; el trabajo periódico es Vercel Cron.
- **Estado realtime en memoria**: no hay; Realtime de Supabase entrega cambios de la tabla `notifications`.

Ninguna combinación conocida como mala queda en el stack.

---

## 3. Directory Structure

```
AppElectromecanica/                        # raíz del repo (ya existe, rama main)
  README.md                                # existente, no se sobrescribe
  .gitignore                               # §10 Bootstrap (escrito antes del primer commit del Bootstrap)
  .nvmrc                                   # workspace/ (§19.6) — "24"
  .env.example                             # workspace/ (§19.6) — todas las variables, valores vacíos o locales evidentes
  biome.json                               # workspace/ (§19.6) — único lint/format; excluye blueprints/
  tsconfig.json                            # workspace/ (§19.6) — excluye blueprints/ y supabase/
  next.config.ts                           # workspace/ (§19.6); paso 2 añade next-intl; paso 70 añade cabeceras
  postcss.config.mjs                       # workspace/ (§19.6) — @tailwindcss/postcss
  vitest.config.ts                         # workspace/ (§19.6)
  playwright.config.ts                     # workspace/ (§19.6)
  vercel.json                              # paso 70 — cron diario
  package.json / pnpm-lock.yaml            # §10 Bootstrap (create-next-app + ediciones explícitas)
  pnpm-workspace.yaml                      # §10 Bootstrap — allowBuilds
  components.json                          # §10 Bootstrap (shadcn init)
  CLAUDE.md / AGENTS.md                    # workspace/ (§19.1, §19.2)
  .claude/
    settings.json                          # workspace/ (§19.3)
    skills/add-migration/SKILL.md          # workspace/ (§19.4)
    skills/add-server-action/SKILL.md      # workspace/ (§19.4)
    skills/add-e2e-spec/SKILL.md           # workspace/ (§19.4)
    rules/database.md                      # workspace/ (§19.5)
    rules/server.md                        # workspace/ (§19.5)
    rules/ui.md                            # workspace/ (§19.5)
    rules/tests.md                         # workspace/ (§19.5)
  .github/workflows/ci.yml                 # paso 8
  docs/
    source/requisitos.pdf                  # §10 Bootstrap (movido desde la raíz si existe)
    source/Plan_Construccion_SaaS_Mantenimiento_Electromecanico.pdf  # ídem
    DECISIONS.md                           # paso 8
    ROLE_MATRIX.md                         # paso 17
    SAFETY_GOVERNANCE.md                   # paso 30
    DEPLOYMENT.md                          # paso 70
    PRD.md / ACCEPTANCE.md / DATA_DICTIONARY.md  # paso 72
  messages/catalog.json                    # paso 2 — textos compartidos { es: {…}, en: {…} } (shell, auth, común)
  public/
    brand/simbolo.png, simbolo-blanco.png  # workspace/ (binarios preexistentes)
    sw.js                                  # paso 7 — service worker mínimo escrito a mano
  scripts/                                 # Node puro (.mjs), sin importar nada de src/
    smoke.mjs                              # workspace/ — arranca `next start` y comprueba status HTTP
    write-env-local.mjs                    # workspace/ — escribe .env.local desde `supabase status`
    require-docker.mjs                     # workspace/ — falla con mensaje claro si no hay Docker
  supabase/
    config.jsonc                           # §10 Bootstrap (`supabase init`, CLI 3.5.0 → JSON con comentarios); editado en el paso 15
    .gitignore                             # §10 Bootstrap (`supabase init`)
    migrations/                            # un archivo por paso de datos, creado con `pnpm exec supabase migration new <nombre>`
    seed.sql                               # paso 9 (helpers de prueba) y pasos de datos (fixtures); solo local/CI
    tests/database/*.test.sql              # pgTAP — una por paso de datos (ver §9)
  src/
    proxy.ts                               # paso 13 — refresco de sesión + redirección de anónimos (NO middleware.ts)
    instrumentation.ts                     # paso 69 — onRequestError → log estructurado
    app/
      layout.tsx                           # raíz: Manrope, next-intl, next-themes, registro del SW
      globals.css                          # tokens @theme (paso 4)
      fonts/Manrope.ttf, fonts/OFL.txt     # workspace/ (binarios preexistentes)
      page.tsx                             # paso 1 — redirige a /login
      manifest.ts                          # paso 7
      error.tsx, global-error.tsx          # paso 69
      api/health/route.ts                  # paso 1
      api/cron/daily/route.ts              # paso 38
      api/v1/imports/[entity]/route.ts     # paso 26
      api/v1/orders/[id]/report/route.ts   # paso 49
      api/v1/quotes/[id]/pdf/route.ts      # paso 55
      api/v1/exports/[view]/route.ts       # paso 66
      api/v1/exports/expenses/route.ts     # paso 60
      auth/confirm/route.ts, auth/signout/route.ts   # pasos 14 y 12
      (auth)/login, forgot-password, reset-password, accept-invite   # pasos 5, 12, 14, 16
      (app)/                               # personal interno: sidebar escritorio / bottom-nav móvil
        layout.tsx, dashboard/, clients/, equipment/, imports/, catalog/, orders/, calendar/,
        preventive/, tech/, quotes/, parts/, billing/, expenses/, complaints/, settings/, platform/
      (portal)/                            # usuarios del cliente
        layout.tsx, portal/ (equipos, fallas, cotizaciones, recepciones, calificación)
    components/
      ui/                                  # shadcn (generado por la CLI; editable)
      brand/, shell/, providers/, pwa/, clients/, orders/, tech/, signature/, charts/, notifications/, …
    lib/
      env.ts                               # paso 11 — lectura de env validada con zod, perezosa por grupo
      supabase/server.ts, client.ts (paso 11), admin.ts (paso 16), database.types.ts (generado por `pnpm db:types`)
      result.ts                            # paso 11 — Result<T> y traducción SQLSTATE → código de error
      auth/session.ts, auth/guards.ts      # pasos 12–13
      design/tokens.ts                     # paso 4
      validation/*.ts                      # esquemas zod por dominio
      orders/state-machine.ts              # paso 35 — espejo TS de las transiciones de la BD
      images/compress.ts (paso 45), geo/position.ts (paso 46), tech/draft.ts (paso 42), tech/range.ts (paso 44)
      pdf/ (pasos 49, 55), email/send.ts (paso 40), email/templates/notice.tsx (paso 50), import/ (paso 25), export/serialize.ts (paso 66)
      lifespan/compute.ts (paso 61), money/tax.ts (paso 53), log.ts (paso 69), rate-limit.ts (paso 68)
      storage/paths.ts                     # paso 18 — rutas de Storage con el organization_id primero
    server/                                # server actions por dominio ("use server"); nunca importado desde componentes cliente salvo como acción
      users/, roles/, platform/, clients/, equipment/, catalog/, templates/, safety/, orders/,
      preventive/, faults/, tech/, receptions/, quotes/, costs/, expenses/, components/, quality/, analytics/
    i18n/request.ts, i18n/locale.ts        # paso 2
  tests/
    setup.ts                               # workspace/ (§19.6) — jest-dom + env falsa para unit tests
    e2e/helpers.ts                         # workspace/ (§19.6) — login, usuarios sembrados, clientes Supabase y fábricas de órdenes
    unit/*.test.ts(x)                      # Vitest (jsdom)
    e2e/*.spec.ts                          # Playwright (contra Supabase local + `next start`)
    fixtures/import/clients.csv            # paso 25
  blueprints/my-maintenance-intelligence/  # este bundle — excluido de Biome, tsc, Vitest y Playwright
```

**Reglas de frontera**
- `src/components/**` no importa de `src/lib/supabase/admin.ts` ni de `src/server/**` salvo para pasar una server action como prop o `action=`.
- `src/lib/supabase/admin.ts` (service role) solo se importa desde `src/server/**`, `src/app/api/**`, `src/lib/email/**`, `src/lib/pdf/**` y `src/lib/rate-limit.ts`; lanza un error si `typeof window !== "undefined"`.
- Ninguna ruta importa de la carpeta de otra ruta; lo compartido va a `src/components/` o `src/lib/`.
- Toda lectura/escritura de negocio pasa por el cliente Supabase con la sesión del usuario (RLS activa). El cliente admin solo se usa para: invitaciones, cron, envío de correo y generación de PDF tras verificar el permiso del usuario.
- Imports: alias `@/` → `src/`; relativos solo dentro de la misma carpeta. La convención completa y su reconciliación por cargador están en la *Resolution convention matrix* de §19.6.
- Los archivos marcados `workspace/` llegan con la copia de §10; todos los demás los crea el paso indicado.

---

## 4. Data Model

### Entities

Todas las tablas de negocio llevan las **columnas estándar** que añade `private.apply_standard()`
(definida en §4 *Schema*, migración del paso 9): `created_by uuid → profiles`, `created_at timestamptz`,
`updated_by uuid → profiles`, `updated_at timestamptz`, `is_active boolean default true` (borrado
lógico), el trigger `set_audit_columns` (llena autor y fechas con `auth.uid()`), el trigger
`audit_row_change` (escribe en `audit_logs`), RLS habilitada, `revoke all … from anon` e índice en
`organization_id`. Ninguna tabla de negocio se borra físicamente desde la app: se marca `is_active = false`.

Integridad entre organizaciones: cada tabla padre declara `unique (organization_id, id)` y cada hija
referencia `(organization_id, <padre>_id)` con FK compuesta, así una fila nunca apunta a un padre de
otra organización.

| Tabla | Qué representa / ciclo de vida | Paso |
|---|---|---|
| `organizations` | Empresa de mantenimiento (tenant). La crea el superadmin. Configuración: IVA, moneda, política GPS, anticipación de preventivos, umbrales de vida útil, meta de reclamos, remitente de correo, aviso de fallas a jefatura, uso de procedimientos de ejemplo | 9 |
| `profiles` | Espejo de `auth.users` (1:1). Tipo `internal`/`client`, `client_id` si es cliente, idioma, consentimiento GPS, superadmin | 9 (FK a clients en 20) |
| `organization_memberships` | Pertenencia usuario ↔ organización, `active`/`suspended` | 9 |
| `audit_logs` | Registro inmutable de INSERT/UPDATE/DELETE con `old_data`/`new_data` | 9 |
| `permissions` | Catálogo fijo de permisos (código, descripción, alcance), sembrado por migración | 10 |
| `roles`, `role_permissions`, `user_roles` | Roles por organización (6 de sistema, no eliminables, permisos editables) y su asignación | 10 |
| `invitations` | Invitación por correo con roles y `client_id`; token guardado como hash SHA-256, un solo uso, expira a los 7 días | 15 |
| `clients`, `client_sites`, `client_contacts` | Cliente final, sus sedes (provincia/cantón/distrito, coordenadas) y contactos | 20 |
| `equipment_types`, `control_points`, `equipment_type_control_points` | Tipos de equipo (5 sembrados por organización), puntos de control/medición y su asociación | 23 |
| `equipment`, `equipment_attributes` | Equipo instalado en una sede y sus datos de placa | 23 |
| `maintenance_templates`, `maintenance_template_steps` | Plantillas de checklist versionadas (`draft → active → retired`); una versión activa es inmutable | 28 |
| `safety_procedure_templates`, `safety_procedure_versions`, `safety_procedure_steps` | Procedimientos de seguridad versionados con aprobación; ejemplos marcados `is_example` | 30 |
| `component_templates`, `equipment_components`, `component_replacements` | Componentes con vida útil y su historial de reemplazos | 32 |
| `org_counters` | Consecutivos por organización y año (órdenes, cotizaciones, reclamos) | 33 |
| `work_orders`, `work_order_equipment`, `work_order_assignments` | La orden ES la visita/proyecto: 1..N equipos de la misma sede y su cuadrilla | 33 |
| `work_order_checklist_steps`, `work_order_safety_steps` | Snapshot inmutable de checklist (por equipo) y de procedimiento (por orden) | 34 |
| `work_order_status_history`, `work_order_results`, `work_order_safety_results`, `work_order_activities`, `work_order_stops` | Línea de tiempo de estados, respuestas, trabajo libre y "detener trabajo" | 35 |
| `preventive_suggestions`, `notifications` | Preventivos sugeridos por el cron y avisos in-app/correo | 38 |
| `fault_reports` | Reporte de falla del cliente → orden correctiva | 40 |
| `work_order_photos` | Fotos con momento, GPS y estado GPS | 45 |
| `work_receptions` | Recepción del cliente (aceptado / con observaciones / rechazado) con firma | 48 |
| `work_order_reports` | Versiones inmutables del informe PDF (borrador al pasar a `pending_acceptance`, final al `accepted`) | 48 |
| `parts`, `part_costs`, `work_order_parts`, `work_order_part_costs` | Catálogo de repuestos (sin existencias); costo separado del precio | 51 |
| `quotes`, `quote_items`, `quote_approvals`, `work_authorizations` | Cotizaciones con aprobación del cliente y autorización directa sin presupuesto | 53 |
| `user_cost_rates`, `work_order_labor`, `work_order_labor_costs`, `billing_records` | Mano de obra (horas visibles; costo/hora oculto) y registro de facturación no fiscal | 56 |
| `expense_categories`, `expenses`, `expense_receipts`, `expense_reviews` | Viáticos vinculados a la orden, con revisión | 58 |
| `service_ratings`, `service_complaints`, `complaint_events` | Calificación 1–5 y reclamos con seguimiento | 62 |
| `rate_limits` | Contadores de ventana fija para limitar intentos (login, acciones sensibles) | 68 |

Las columnas de cada tabla están en el bloque *Schema* (la referencia completa); el diccionario en
español con descripción por columna lo escribe el paso 72 en `docs/DATA_DICTIONARY.md`.

### Relationships

| Relación | Cardinalidad | Al borrar el padre |
|---|---|---|
| `auth.users → profiles` | 1 — 1 | cascade (borrar la cuenta borra el perfil; la app nunca borra cuentas en v1) |
| `organizations → organization_memberships / roles / clients / equipment_types / …` | 1 — N | cascade a nivel de BD (solo el superadmin podría borrar una organización, y no hay UI para eso) |
| `roles → role_permissions`, `roles → user_roles` | 1 — N | cascade |
| `clients → client_sites → equipment` | 1 — N — N | restrict (se desactiva con `is_active`, nunca se borra) |
| `clients → client_contacts`, `client_sites → client_contacts` (opcional) | 1 — N | restrict / set null en `site_id` |
| `equipment_types → equipment`, `→ maintenance_templates`, `→ component_templates` | 1 — N | restrict |
| `maintenance_templates → maintenance_template_steps` | 1 — N | cascade (solo borradores pueden borrar pasos) |
| `safety_procedure_templates → versions → steps` | 1 — N — N | restrict / cascade en pasos de borrador |
| `equipment → equipment_components → component_replacements` | 1 — N — N | restrict |
| `work_orders → work_order_equipment → work_order_checklist_steps → work_order_results` | 1 — N — N — 1 | restrict (historial inmutable) |
| `work_orders → work_order_safety_steps → work_order_safety_results` | 1 — N — 1 | restrict |
| `work_orders → assignments / photos / stops / activities / parts / labor / receptions / reports / expenses / ratings / complaints` | 1 — N | restrict |
| `fault_reports → work_orders` (`converted_work_order_id`) | 1 — 0..1 | set null |
| `quotes → quote_items / quote_approvals`; `work_orders.quote_id → quotes` | 1 — N; N — 0..1 | cascade en items de borrador / restrict |
| `expenses → expense_receipts / expense_reviews` | 1 — N | restrict |
| `service_complaints → complaint_events` | 1 — N | restrict |

### Indexes

| Tabla | Índice | Por qué |
|---|---|---|
| toda tabla de negocio | `(organization_id)` | lo exigen todas las políticas RLS (riesgo 3 de §20.2) |
| `organization_memberships` | `(user_id)` | `auth_org_ids()` filtra por usuario en cada consulta |
| `user_roles` | `(user_id, organization_id)` | `has_permission()` / `auth_orgs_with()` |
| `clients` | unique `(organization_id, id_number)` | identificación única por organización |
| `equipment`, `work_orders`, `quotes`, `fault_reports` | `(client_id)` | aislamiento por cliente en el portal |
| `work_order_assignments` | `(user_id, work_order_id)` | "mis órdenes de hoy" y la política del técnico |
| `work_orders` | `(organization_id, status, scheduled_at)` | listas por estado y calendario |
| `work_order_equipment` | `(equipment_id)` | historial por equipo |
| `equipment` | `(organization_id, last_maintenance_on)` | cálculo diario de preventivos |
| `preventive_suggestions` | unique `(equipment_id, due_on)` where `status = 'open'` | idempotencia del cron |
| `notifications` | `(user_id, read_at)` | campana de avisos |
| `expenses` | unique `(submitted_by, client_request_id)` | anti-duplicado por reintento |
| `service_ratings` | unique `(work_order_id, client_user_id)` | una calificación por usuario y orden |
| `audit_logs` | `(organization_id, created_at desc)` | consulta de auditoría |
| `rate_limits` | primary key `(key, window_start)` | contador por ventana |

### Schema

El esquema se entrega como migraciones SQL, una por paso de datos. Cada bloque `-- §4.N` es el
contenido de la migración que ese paso crea con `pnpm exec supabase migration new <nombre>` (la CLI
pone el prefijo de fecha; nadie inventa ese nombre). Las políticas RLS de cada tabla están en la
*Matriz de políticas RLS* debajo del SQL y siguen los cuatro patrones escritos en §4.1.

```sql
-- §4.1 · paso 9 · migración "foundation" ------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public;

create type public.gps_policy as enum ('required', 'optional');
create type public.user_type as enum ('internal', 'client');
create type public.app_locale as enum ('es', 'en');
create type public.membership_status as enum ('active', 'suspended');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  user_type public.user_type not null default 'internal',
  client_id uuid,                                   -- FK y check en §4.4 (paso 20)
  locale public.app_locale not null default 'es',
  is_platform_admin boolean not null default false,
  gps_consent_at timestamptz,
  last_sign_in_at timestamptz
);

create or replace function private.set_audit_columns() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid,
  user_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon;
revoke insert, update, delete on public.audit_logs from authenticated;

create or replace function private.audit_row_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_row := coalesce(v_new, v_old);
  insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
  values (
    coalesce(nullif(v_row ->> 'organization_id', ''),
             case when tg_table_name = 'organizations' then v_row ->> 'id' end)::uuid,
    auth.uid(), tg_op, tg_table_name, v_row ->> 'id', v_old, v_new);
  return null;
end $$;

create or replace function private.apply_standard(p_table regclass, p_has_org boolean default true)
returns void language plpgsql set search_path = '' as $$
declare
  v_name text := replace(p_table::text, 'public.', '');
begin
  execute format('alter table %s
      add column if not exists created_by uuid references public.profiles (id),
      add column if not exists created_at timestamptz not null default now(),
      add column if not exists updated_by uuid references public.profiles (id),
      add column if not exists updated_at timestamptz not null default now(),
      add column if not exists is_active boolean not null default true', p_table);
  execute format('create trigger set_audit_columns before insert or update on %s
      for each row execute function private.set_audit_columns()', p_table);
  execute format('create trigger audit_row_change after insert or update or delete on %s
      for each row execute function private.audit_row_change()', p_table);
  execute format('alter table %s enable row level security', p_table);
  execute format('revoke all on %s from anon', p_table);
  if p_has_org then
    execute format('create index if not exists %I on %s (organization_id)', v_name || '_org_idx', p_table);
  end if;
end $$;

select private.apply_standard('public.profiles', false);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  legal_name text,
  tax_id text,
  logo_path text,
  plan text not null default 'standard',
  tax_rate numeric(5, 2) not null default 13.00 check (tax_rate between 0 and 100),
  default_currency char(3) not null default 'CRC' check (default_currency in ('CRC', 'USD')),
  gps_policy public.gps_policy not null default 'optional',
  preventive_lookahead_days int not null default 30 check (preventive_lookahead_days between 0 and 365),
  lifespan_warn_pct int not null default 70 check (lifespan_warn_pct between 1 and 99),
  lifespan_critical_pct int not null default 90 check (lifespan_critical_pct between 2 and 100),
  complaint_target_hours int not null default 72 check (complaint_target_hours > 0),
  email_from_name text,
  email_from_address text check (email_from_address is null or email_from_address ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  email_reply_to text,
  notify_management_on_fault_report boolean not null default true,
  allow_example_procedures boolean not null default false,
  check (lifespan_warn_pct < lifespan_critical_pct)
);
select private.apply_standard('public.organizations', false);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.membership_status not null default 'active',
  unique (organization_id, user_id)
);
select private.apply_standard('public.organization_memberships');
create index organization_memberships_user_idx on public.organization_memberships (user_id);

-- Perfil automático al crear un usuario de Auth
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Columnas protegidas del perfil: solo funciones security definer (current_user <> 'authenticated') las cambian
create or replace function private.guard_profile_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and (
       new.is_platform_admin is distinct from old.is_platform_admin
    or new.user_type is distinct from old.user_type
    or new.client_id is distinct from old.client_id
    or new.email is distinct from old.email) then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  return new;
end $$;
create trigger guard_profile_update before update on public.profiles
  for each row execute function private.guard_profile_update();

-- Helpers de RLS (stable, security definer, search_path fijo). Úsense SIEMPRE envueltos en (select …).
create or replace function public.auth_org_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.organization_id from public.organization_memberships m
  where m.user_id = auth.uid() and m.status = 'active' and m.is_active
$$;

create or replace function public.auth_client_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.client_id from public.profiles p where p.id = auth.uid() and p.user_type = 'client'
$$;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_platform_admin from public.profiles p where p.id = auth.uid()), false)
$$;

revoke execute on function public.auth_org_ids(), public.auth_client_id(), public.is_platform_admin() from anon, public;
grant execute on function public.auth_org_ids(), public.auth_client_id(), public.is_platform_admin() to authenticated;

-- Los cuatro patrones de política (se repiten en cada tabla según la matriz):
--  P1 interno con permiso:  organization_id in (select public.auth_orgs_with('<permiso>'))
--  P2 miembro de la org:    organization_id in (select public.auth_org_ids())
--  P3 usuario del cliente:  client_id = (select public.auth_client_id())
--                           and organization_id in (select public.auth_orgs_with('portal.view'))
--  P4 técnico asignado:     work_order_id in (select public.auth_assigned_order_ids())   -- §4.8
create policy organizations_select on public.organizations for select to authenticated
  using (id in (select public.auth_org_ids()) or (select public.is_platform_admin()));
create policy organizations_insert on public.organizations for insert to authenticated
  with check ((select public.is_platform_admin()));
create policy profiles_select_self on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy memberships_select_self on public.organization_memberships for select to authenticated
  using (user_id = (select auth.uid()));

-- §4.2 · paso 10 · migración "permissions_roles" ----------------------------------------------
create table public.permissions (
  code text primary key check (code ~ '^[a-z_]+\.[a-z_]+$'),
  description text not null,
  scope public.user_type not null
);
alter table public.permissions enable row level security;
revoke all on public.permissions from anon;
create policy permissions_read on public.permissions for select to authenticated using (true);

insert into public.permissions (code, description, scope) values
  ('users.manage', 'Invitar y administrar usuarios y sus roles', 'internal'),
  ('roles.manage', 'Editar los permisos de los roles', 'internal'),
  ('org.settings', 'Configurar la organización (GPS, umbrales, logo, avisos)', 'internal'),
  ('preventive.settings', 'Editar los días de anticipación de preventivos', 'internal'),
  ('clients.view', 'Ver clientes, sedes y contactos', 'internal'),
  ('clients.edit', 'Crear y editar clientes, sedes y contactos', 'internal'),
  ('equipment.view', 'Ver todos los equipos de la organización', 'internal'),
  ('equipment.edit', 'Crear y editar equipos y componentes', 'internal'),
  ('templates.edit', 'Editar catálogos, plantillas y procedimientos (borradores)', 'internal'),
  ('safety.approve', 'Aprobar versiones de procedimientos de seguridad', 'internal'),
  ('orders.create', 'Crear y cancelar órdenes', 'internal'),
  ('orders.assign', 'Asignar cuadrillas y programar órdenes', 'internal'),
  ('orders.execute', 'Ejecutar las órdenes asignadas', 'internal'),
  ('orders.view_all', 'Ver todas las órdenes de la organización', 'internal'),
  ('corrective.create', 'Crear órdenes correctivas', 'internal'),
  ('quotes.create', 'Crear cotizaciones', 'internal'),
  ('quotes.send', 'Enviar cotizaciones al cliente', 'internal'),
  ('fault_reports.manage', 'Gestionar y convertir reportes de falla', 'internal'),
  ('costs.view', 'Ver costos internos y márgenes', 'internal'),
  ('parts.view_cost', 'Ver el costo unitario de repuestos', 'internal'),
  ('expenses.create', 'Registrar viáticos propios', 'internal'),
  ('expenses.approve', 'Aprobar o rechazar viáticos', 'internal'),
  ('expenses.export', 'Exportar viáticos', 'internal'),
  ('complaints.manage', 'Gestionar reclamos', 'internal'),
  ('reports.view_all', 'Ver todos los informes de la organización', 'internal'),
  ('analytics.export', 'Ver dashboards y exportar analítica', 'internal'),
  ('imports.run', 'Importar clientes, sedes, contactos y equipos', 'internal'),
  ('portal.view', 'Ver equipos, historial e informes del propio cliente', 'client'),
  ('portal.quotes', 'Ver las cotizaciones del propio cliente', 'client'),
  ('quotes.approve', 'Aprobar o rechazar cotizaciones del propio cliente', 'client'),
  ('work.accept', 'Dar el recibido de trabajos', 'client'),
  ('fault_reports.create', 'Reportar fallas', 'client'),
  ('ratings.create', 'Calificar servicios', 'client'),
  ('complaints.create', 'Presentar reclamos', 'client');

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  scope public.user_type not null,
  is_system boolean not null default false,
  system_key text check (system_key in ('admin', 'leader', 'control', 'technician', 'client_manager', 'client_responsible')),
  unique (organization_id, name),
  unique (organization_id, system_key),
  unique (organization_id, id)
);
select private.apply_standard('public.roles');

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  role_id uuid not null,
  permission_code text not null references public.permissions (code),
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade,
  unique (role_id, permission_code)
);
select private.apply_standard('public.role_permissions');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null,
  foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade,
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id) on delete cascade,
  unique (user_id, role_id)
);
select private.apply_standard('public.user_roles');
create index user_roles_user_org_idx on public.user_roles (user_id, organization_id);

create or replace function public.has_permission(p_org uuid, p_code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id and r.is_active
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.is_active
    join public.organization_memberships m
      on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
    where ur.user_id = auth.uid() and ur.organization_id = p_org and ur.is_active and rp.permission_code = p_code)
$$;

create or replace function public.auth_orgs_with(p_code text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct ur.organization_id
  from public.user_roles ur
  join public.roles r on r.id = ur.role_id and r.is_active
  join public.role_permissions rp on rp.role_id = ur.role_id and rp.is_active
  join public.organization_memberships m
    on m.organization_id = ur.organization_id and m.user_id = ur.user_id and m.status = 'active' and m.is_active
  where ur.user_id = auth.uid() and ur.is_active and rp.permission_code = p_code
$$;
revoke execute on function public.has_permission(uuid, text), public.auth_orgs_with(text) from anon, public;
grant execute on function public.has_permission(uuid, text), public.auth_orgs_with(text) to authenticated;

-- Alcance: un permiso client solo en roles client; un usuario client solo con roles client
create or replace function private.check_role_scope() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_role_scope public.user_type;
  v_other public.user_type;
begin
  select r.scope into v_role_scope from public.roles r where r.id = new.role_id;
  if tg_table_name = 'role_permissions' then
    select p.scope into v_other from public.permissions p where p.code = new.permission_code;
  else
    select pr.user_type into v_other from public.profiles pr where pr.id = new.user_id;
  end if;
  if v_role_scope is distinct from v_other then
    raise exception 'cross_scope_reference' using errcode = 'MM006';
  end if;
  return new;
end $$;
create trigger check_scope before insert or update on public.role_permissions
  for each row execute function private.check_role_scope();
create trigger check_scope before insert or update on public.user_roles
  for each row execute function private.check_role_scope();

-- Un rol de sistema no se desactiva ni se renombra
create or replace function private.guard_system_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_system and (new.is_active = false or new.name <> old.name or new.system_key is distinct from old.system_key) then
    raise exception 'immutable_record' using errcode = 'MM010';
  end if;
  return new;
end $$;
create trigger guard_system_role before update on public.roles
  for each row execute function private.guard_system_role();

-- Roles de sistema sembrados en cada organización nueva
create or replace function private.seed_system_roles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.roles (organization_id, name, scope, is_system, system_key) values
    (new.id, 'Administrador / Jefatura', 'internal', true, 'admin'),
    (new.id, 'Líder de mantenimiento', 'internal', true, 'leader'),
    (new.id, 'Control de cuadrillas y cotizaciones', 'internal', true, 'control'),
    (new.id, 'Técnico', 'internal', true, 'technician'),
    (new.id, 'Jefe del cliente', 'client', true, 'client_manager'),
    (new.id, 'Responsable designado del cliente', 'client', true, 'client_responsible');
  insert into public.role_permissions (organization_id, role_id, permission_code)
  select new.id, r.id, x.code
  from public.roles r
  join (values
    ('admin', 'users.manage'), ('admin', 'roles.manage'), ('admin', 'org.settings'), ('admin', 'preventive.settings'),
    ('admin', 'clients.view'), ('admin', 'clients.edit'), ('admin', 'equipment.view'), ('admin', 'equipment.edit'),
    ('admin', 'templates.edit'), ('admin', 'safety.approve'), ('admin', 'orders.create'), ('admin', 'orders.assign'),
    ('admin', 'orders.execute'), ('admin', 'orders.view_all'), ('admin', 'corrective.create'), ('admin', 'quotes.create'),
    ('admin', 'quotes.send'), ('admin', 'fault_reports.manage'), ('admin', 'costs.view'), ('admin', 'parts.view_cost'),
    ('admin', 'expenses.create'), ('admin', 'expenses.approve'), ('admin', 'expenses.export'), ('admin', 'complaints.manage'),
    ('admin', 'reports.view_all'), ('admin', 'analytics.export'), ('admin', 'imports.run'),
    ('leader', 'preventive.settings'), ('leader', 'clients.view'), ('leader', 'clients.edit'), ('leader', 'equipment.view'),
    ('leader', 'equipment.edit'), ('leader', 'templates.edit'), ('leader', 'orders.create'), ('leader', 'orders.assign'),
    ('leader', 'orders.execute'), ('leader', 'orders.view_all'), ('leader', 'corrective.create'), ('leader', 'quotes.create'),
    ('leader', 'quotes.send'), ('leader', 'fault_reports.manage'), ('leader', 'expenses.create'), ('leader', 'expenses.approve'),
    ('leader', 'reports.view_all'),
    ('control', 'clients.view'), ('control', 'equipment.view'), ('control', 'orders.assign'), ('control', 'orders.view_all'),
    ('control', 'quotes.create'), ('control', 'quotes.send'),
    ('technician', 'orders.execute'), ('technician', 'expenses.create'),
    ('client_manager', 'portal.view'), ('client_manager', 'portal.quotes'), ('client_manager', 'quotes.approve'),
    ('client_manager', 'fault_reports.create'), ('client_manager', 'ratings.create'), ('client_manager', 'complaints.create'),
    ('client_responsible', 'portal.view'), ('client_responsible', 'work.accept'), ('client_responsible', 'fault_reports.create'),
    ('client_responsible', 'ratings.create'), ('client_responsible', 'complaints.create')
  ) as x (system_key, code) on x.system_key = r.system_key
  where r.organization_id = new.id;
  return new;
end $$;
create trigger seed_system_roles after insert on public.organizations
  for each row execute function private.seed_system_roles();

-- Quien no tiene org.settings solo puede cambiar preventive_lookahead_days (con preventive.settings);
-- el remitente de correo solo lo cambia el superadmin
create or replace function private.guard_org_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' or public.is_platform_admin() then
    return new;
  end if;
  if (new.email_from_name, new.email_from_address, new.email_reply_to, new.slug, new.plan)
     is distinct from (old.email_from_name, old.email_from_address, old.email_reply_to, old.slug, old.plan) then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  if not public.has_permission(old.id, 'org.settings')
     and (to_jsonb(new) - 'preventive_lookahead_days' - 'updated_at' - 'updated_by')
         is distinct from (to_jsonb(old) - 'preventive_lookahead_days' - 'updated_at' - 'updated_by') then
    raise exception 'forbidden_column_change' using errcode = 'MM011';
  end if;
  return new;
end $$;
create trigger guard_org_update before update on public.organizations
  for each row execute function private.guard_org_update();

create policy organizations_update on public.organizations for update to authenticated
  using ((select public.is_platform_admin())
      or id in (select public.auth_orgs_with('org.settings'))
      or id in (select public.auth_orgs_with('preventive.settings')));
create policy memberships_select_admin on public.organization_memberships for select to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')));
create policy memberships_write on public.organization_memberships for all to authenticated
  using ((select public.is_platform_admin()) or organization_id in (select public.auth_orgs_with('users.manage')))
  with check ((select public.is_platform_admin()) or organization_id in (select public.auth_orgs_with('users.manage')));
create or replace function public.auth_org_member_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m2.user_id
  from public.organization_memberships m1
  join public.organization_memberships m2 on m2.organization_id = m1.organization_id
  where m1.user_id = auth.uid() and m1.status = 'active' and m1.is_active
$$;
revoke execute on function public.auth_org_member_ids() from anon, public;
grant execute on function public.auth_org_member_ids() to authenticated;
create policy profiles_select_org on public.profiles for select to authenticated
  using ((select public.auth_client_id()) is null and id in (select public.auth_org_member_ids()));
create policy roles_select on public.roles for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy roles_write on public.roles for all to authenticated
  using (organization_id in (select public.auth_orgs_with('roles.manage')))
  with check (organization_id in (select public.auth_orgs_with('roles.manage')));
create policy role_permissions_select on public.role_permissions for select to authenticated
  using (organization_id in (select public.auth_org_ids()));
create policy role_permissions_write on public.role_permissions for all to authenticated
  using (organization_id in (select public.auth_orgs_with('roles.manage')))
  with check (organization_id in (select public.auth_orgs_with('roles.manage')));
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or organization_id in (select public.auth_orgs_with('users.manage')));
create policy user_roles_write on public.user_roles for all to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')))
  with check (organization_id in (select public.auth_orgs_with('users.manage')));
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage'))
     and (table_name not in ('part_costs', 'work_order_part_costs', 'work_order_labor_costs', 'user_cost_rates')
          or organization_id in (select public.auth_orgs_with('costs.view'))));
```
```sql
-- §4.3 · paso 15 · migración "invitations" ----------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email)),
  role_ids uuid[] not null check (cardinality(role_ids) > 0),
  client_id uuid,                                  -- FK en §4.4
  token_hash text not null unique,                 -- sha256 hex del token; el token en claro nunca se guarda
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id)
);
select private.apply_standard('public.invitations');
create policy invitations_rw on public.invitations for all to authenticated
  using (organization_id in (select public.auth_orgs_with('users.manage')))
  with check (organization_id in (select public.auth_orgs_with('users.manage')));

create or replace function public.accept_invitation(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
  v_email text;
  v_role uuid;
begin
  select * into v_inv from public.invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and is_active
  for update;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();
  if v_inv.id is null or v_inv.accepted_at is not null or v_inv.expires_at < now() or v_inv.email <> v_email then
    raise exception 'invitation_invalid' using errcode = 'MM007';
  end if;
  update public.profiles
     set user_type = case when v_inv.client_id is null then 'internal' else 'client' end::public.user_type,
         client_id = v_inv.client_id
   where id = auth.uid();
  insert into public.organization_memberships (organization_id, user_id, status)
  values (v_inv.organization_id, auth.uid(), 'active')
  on conflict (organization_id, user_id) do update set status = 'active', is_active = true;
  foreach v_role in array v_inv.role_ids loop
    insert into public.user_roles (organization_id, user_id, role_id)
    values (v_inv.organization_id, auth.uid(), v_role)
    on conflict (user_id, role_id) do nothing;
  end loop;
  update public.invitations set accepted_at = now(), accepted_by = auth.uid() where id = v_inv.id;
  return v_inv.organization_id;
end $$;
revoke execute on function public.accept_invitation(text) from anon, public;
grant execute on function public.accept_invitation(text) to authenticated;

-- §4.4 · paso 20 · migración "clients" --------------------------------------------------------
create type public.id_type as enum ('fisica', 'juridica', 'dimex', 'nite');
create type public.cr_province as enum ('san_jose', 'alajuela', 'cartago', 'heredia', 'guanacaste', 'puntarenas', 'limon');

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  trade_name text not null check (length(trim(trade_name)) > 0),
  legal_name text,
  id_type public.id_type not null,
  id_number text not null,
  economic_activity_code text,
  phone text,
  billing_email text,
  preferred_locale public.app_locale not null default 'es',
  unique (organization_id, id_number),
  unique (organization_id, id)
);
select private.apply_standard('public.clients');

create table public.client_sites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  name text not null,
  province public.cr_province not null,
  canton text not null,
  district text not null,
  address text,
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  unique (organization_id, id),
  unique (organization_id, client_id, id)
);
select private.apply_standard('public.client_sites');
create index client_sites_client_idx on public.client_sites (client_id);

create table public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid,
  name text not null,
  position text,
  email text,
  phone text,
  is_primary boolean not null default false,
  receives_reports boolean not null default false,
  locale public.app_locale not null default 'es',
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  check (not receives_reports or email is not null)
);
select private.apply_standard('public.client_contacts');
create unique index client_contacts_one_primary on public.client_contacts (client_id) where is_primary and is_active;

alter table public.profiles add constraint profiles_client_fk foreign key (client_id) references public.clients (id);
alter table public.profiles add constraint profiles_client_required check (user_type = 'internal' or client_id is not null);
alter table public.invitations add constraint invitations_client_fk foreign key (organization_id, client_id)
  references public.clients (organization_id, id);

-- §4.5 · paso 23 · migración "equipment" ------------------------------------------------------
create type public.control_data_type as enum ('number', 'boolean', 'text', 'option', 'photo');
create type public.equipment_status as enum ('operational', 'faulty', 'out_of_service');

create table public.equipment_types (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  code text not null check (code ~ '^[a-z_]+$'),
  unique (organization_id, code),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment_types');

create table public.control_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  data_type public.control_data_type not null,
  unit text,
  min_value numeric,
  max_value numeric,
  options jsonb,
  check (min_value is null or max_value is null or min_value < max_value),
  check (data_type <> 'option' or (jsonb_typeof(options) = 'array' and jsonb_array_length(options) > 0)),
  unique (organization_id, id)
);
select private.apply_standard('public.control_points');

create table public.equipment_type_control_points (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  control_point_id uuid not null,
  is_nameplate boolean not null default false,   -- true = dato de placa del equipo
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (equipment_type_id, control_point_id)
);
select private.apply_standard('public.equipment_type_control_points');

create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid not null,
  equipment_type_id uuid not null,
  internal_code text not null,
  location_detail text,
  brand text,
  model text,
  serial_number text,
  installed_on date,
  last_maintenance_on date,
  preventive_frequency_days int check (preventive_frequency_days is null or preventive_frequency_days > 0),
  status public.equipment_status not null default 'operational',
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, internal_code),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment');
create index equipment_client_idx on public.equipment (client_id);
create index equipment_last_maint_idx on public.equipment (organization_id, last_maintenance_on);

create table public.equipment_attributes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  control_point_id uuid not null,
  value text not null,
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (equipment_id, control_point_id)
);
select private.apply_standard('public.equipment_attributes');

-- 5 tipos sembrados por organización (trigger + relleno para organizaciones existentes)
create or replace function private.seed_equipment_types() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.equipment_types (organization_id, name, code) values
    (new.id, 'Transformador', 'transformer'), (new.id, 'UPS', 'ups'), (new.id, 'Planta eléctrica', 'generator'),
    (new.id, 'Aire acondicionado', 'air_conditioner'), (new.id, 'Chiller', 'chiller')
  on conflict (organization_id, code) do nothing;
  return new;
end $$;
create trigger seed_equipment_types after insert on public.organizations
  for each row execute function private.seed_equipment_types();
insert into public.equipment_types (organization_id, name, code)
select o.id, x.name, x.code from public.organizations o
cross join (values ('Transformador', 'transformer'), ('UPS', 'ups'), ('Planta eléctrica', 'generator'),
                   ('Aire acondicionado', 'air_conditioner'), ('Chiller', 'chiller')) as x (name, code)
on conflict (organization_id, code) do nothing;

-- Equipos visibles para el técnico solo si están en una orden suya (función definida en §4.8; hasta
-- entonces la política de técnico no existe y el técnico no ve equipos)

-- §4.6 · paso 23 · parte final de la migración "equipment" (la usa el paso 26) --------------------------------------------------
-- Importación transaccional por archivo: una llamada = un archivo; cualquier fila inválida aborta todo.
create or replace function public.import_rows(p_org uuid, p_entity text, p_rows jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare
  v_count int := 0;
begin
  if not public.has_permission(p_org, 'imports.run') then
    raise exception 'forbidden' using errcode = 'MM012';
  end if;
  if p_entity = 'clients' then
    insert into public.clients (organization_id, trade_name, legal_name, id_type, id_number, economic_activity_code, phone, billing_email, preferred_locale)
    select p_org, r ->> 'trade_name', r ->> 'legal_name', (r ->> 'id_type')::public.id_type, r ->> 'id_number',
           r ->> 'economic_activity_code', r ->> 'phone', r ->> 'billing_email', coalesce(r ->> 'preferred_locale', 'es')::public.app_locale
    from jsonb_array_elements(p_rows) r;
  elsif p_entity = 'sites' then
    insert into public.client_sites (organization_id, client_id, name, province, canton, district, address, latitude, longitude)
    select p_org, c.id, r ->> 'name', (r ->> 'province')::public.cr_province, r ->> 'canton', r ->> 'district', r ->> 'address',
           nullif(r ->> 'latitude', '')::numeric, nullif(r ->> 'longitude', '')::numeric
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number';
  elsif p_entity = 'contacts' then
    insert into public.client_contacts (organization_id, client_id, name, position, email, phone, is_primary, receives_reports, locale)
    select p_org, c.id, r ->> 'name', r ->> 'position', r ->> 'email', r ->> 'phone',
           coalesce((r ->> 'is_primary')::boolean, false), coalesce((r ->> 'receives_reports')::boolean, false),
           coalesce(r ->> 'locale', 'es')::public.app_locale
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number';
  elsif p_entity = 'equipment' then
    insert into public.equipment (organization_id, client_id, site_id, equipment_type_id, internal_code, location_detail,
                                  brand, model, serial_number, installed_on, last_maintenance_on, preventive_frequency_days)
    select p_org, c.id, s.id, t.id, r ->> 'internal_code', r ->> 'location_detail', r ->> 'brand', r ->> 'model',
           r ->> 'serial_number', nullif(r ->> 'installed_on', '')::date, nullif(r ->> 'last_maintenance_on', '')::date,
           nullif(r ->> 'preventive_frequency_days', '')::int
    from jsonb_array_elements(p_rows) r
    join public.clients c on c.organization_id = p_org and c.id_number = r ->> 'client_id_number'
    join public.client_sites s on s.client_id = c.id and s.name = r ->> 'site_name'
    join public.equipment_types t on t.organization_id = p_org and t.code = r ->> 'equipment_type_code';
  else
    raise exception 'unknown entity %', p_entity using errcode = '22023';
  end if;
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_rows) then
    raise exception 'unresolved references: % of % rows', v_count, jsonb_array_length(p_rows) using errcode = '23503';
  end if;
  return v_count;
end $$;
revoke execute on function public.import_rows(uuid, text, jsonb) from anon, public;
grant execute on function public.import_rows(uuid, text, jsonb) to authenticated;

-- §4.7 · pasos 28, 30, 32 · migraciones "templates", "safety", "components" ---------------------
create type public.template_status as enum ('draft', 'active', 'retired');

create table public.maintenance_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  family_id uuid not null default gen_random_uuid(),  -- todas las versiones de una plantilla comparten family_id
  name text not null,
  version int not null default 1 check (version > 0),
  status public.template_status not null default 'draft',
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (family_id, version),
  unique (organization_id, id)
);
select private.apply_standard('public.maintenance_templates');
create unique index maintenance_templates_one_active on public.maintenance_templates (family_id) where status = 'active';

create table public.maintenance_template_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  template_id uuid not null,
  position int not null check (position > 0),
  control_point_id uuid not null,
  instruction text not null,
  is_required boolean not null default true,
  requires_photo boolean not null default false,
  foreign key (organization_id, template_id) references public.maintenance_templates (organization_id, id) on delete cascade,
  foreign key (organization_id, control_point_id) references public.control_points (organization_id, id),
  unique (template_id, position)
);
select private.apply_standard('public.maintenance_template_steps');
-- trigger private.guard_template_steps: INSERT/UPDATE/DELETE de pasos cuya plantilla no está en 'draft' → MM010
-- trigger private.guard_template_status: transiciones permitidas draft→active, active→retired; nada vuelve a draft → MM010
-- public.publish_template(p_template uuid) returns uuid (security invoker, exige templates.edit):
--   si la plantilla es 'draft' la activa y retira la versión activa anterior de la familia;
--   si es 'active', crea una copia 'draft' con version = max+1 y copia sus pasos (para editar sin tocar la activa)

create type public.maintenance_kind as enum ('preventive', 'corrective', 'any');
create type public.safety_version_status as enum ('draft', 'approved', 'retired');
create type public.safety_step_kind as enum ('risk_assessment', 'loto', 'verification', 'permit', 'ppe', 'other');
create type public.safety_response_type as enum ('confirm', 'yes_no', 'text', 'photo');
create type public.risk_kind as enum ('height', 'electrical_energy', 'unexpected_start', 'residual_energy', 'fluids', 'confined_space', 'other');

create table public.safety_procedure_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  equipment_type_id uuid,
  maintenance_kind public.maintenance_kind not null default 'any',
  name text not null,
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.safety_procedure_templates');

create table public.safety_procedure_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  template_id uuid not null,
  version int not null check (version > 0),
  status public.safety_version_status not null default 'draft',
  is_example boolean not null default false,
  declared_risks public.risk_kind[] not null default '{}',
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  foreign key (organization_id, template_id) references public.safety_procedure_templates (organization_id, id),
  unique (template_id, version),
  unique (organization_id, id),
  check ((status = 'draft') or (approved_by is not null and approved_at is not null))
);
select private.apply_standard('public.safety_procedure_versions');
create unique index safety_versions_one_approved on public.safety_procedure_versions (template_id) where status = 'approved';

create table public.safety_procedure_steps (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  version_id uuid not null,
  position int not null check (position > 0),
  kind public.safety_step_kind not null,
  instruction text not null,
  requires_evidence boolean not null default false,
  is_critical boolean not null default false,
  response_type public.safety_response_type not null default 'confirm',
  foreign key (organization_id, version_id) references public.safety_procedure_versions (organization_id, id) on delete cascade,
  unique (version_id, position)
);
select private.apply_standard('public.safety_procedure_steps');
-- trigger private.guard_safety_steps: cambios a pasos de una versión no 'draft' → MM010
-- public.approve_safety_version(p_version uuid) (security invoker): exige has_permission(org,'safety.approve');
--   pone status='approved', approved_by=auth.uid(), approved_at=now() y retira la aprobada anterior del template.
--   Una versión is_example sigue siendo aprobable, pero nunca "usable" si la organización no lo permite:
create or replace function public.usable_safety_version(p_org uuid, p_equipment_type uuid, p_kind public.maintenance_kind)
returns uuid language sql stable security invoker set search_path = '' as $$
  select v.id
  from public.safety_procedure_versions v
  join public.safety_procedure_templates t on t.id = v.template_id and t.is_active
  join public.organizations o on o.id = v.organization_id
  where v.organization_id = p_org and v.status = 'approved' and v.is_active
    and (not v.is_example or o.allow_example_procedures)
    and (t.equipment_type_id = p_equipment_type or t.equipment_type_id is null)
    and t.maintenance_kind in (p_kind, 'any')
  order by (t.equipment_type_id is null), (t.maintenance_kind = 'any'), v.approved_at desc
  limit 1
$$;

create type public.life_source as enum ('manufacturer', 'internal_policy', 'client');

create table public.component_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_type_id uuid not null,
  name text not null,
  default_life_years numeric(5, 2) check (default_life_years is null or default_life_years > 0),
  foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.component_templates');

create table public.equipment_components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  component_template_id uuid,
  name text not null,
  manufacturer text,
  model text,
  installed_on date,
  expected_life_years numeric(5, 2) check (expected_life_years is null or expected_life_years > 0),
  life_source public.life_source,
  life_reference_date date,
  replaced_at date,
  cycle int not null default 1 check (cycle > 0),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, component_template_id) references public.component_templates (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.equipment_components');

create table public.component_replacements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  component_id uuid not null,
  replaced_on date not null,
  reason text not null,
  evidence_path text,
  replaced_by uuid references public.profiles (id),
  foreign key (organization_id, component_id) references public.equipment_components (organization_id, id)
);
select private.apply_standard('public.component_replacements');
-- public.replace_component(p_component uuid, p_replaced_on date, p_reason text, p_evidence text)
--   (security invoker, exige equipment.edit): inserta component_replacements, pone replaced_at,
--   cycle = cycle + 1, life_reference_date = p_replaced_on. El trigger de auditoría guarda el valor anterior.

-- §4.8 · pasos 33, 34, 35 · migraciones "work_orders", "order_snapshot", "state_machine" ---------
create type public.order_kind as enum ('preventive', 'corrective');
create type public.order_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.order_status as enum ('diagnosis', 'awaiting_approval', 'approved', 'scheduled', 'in_progress',
  'stopped', 'completed', 'pending_acceptance', 'accepted', 'rejected', 'cancelled');
create type public.woe_status as enum ('pending', 'in_progress', 'done', 'not_done');

create table public.org_counters (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('work_order', 'quote', 'complaint')),
  year int not null,
  last_value int not null default 0,
  primary key (organization_id, kind, year)
);
alter table public.org_counters enable row level security;  -- sin políticas: solo next_number() (security definer) la toca
revoke all on public.org_counters from anon, authenticated;

create or replace function private.next_number(p_org uuid, p_kind text, p_prefix text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_year int := extract(year from (now() at time zone 'America/Costa_Rica'))::int;
  v_value int;
begin
  insert into public.org_counters (organization_id, kind, year, last_value) values (p_org, p_kind, v_year, 1)
  on conflict (organization_id, kind, year) do update set last_value = public.org_counters.last_value + 1
  returning last_value into v_value;
  return p_prefix || '-' || v_year || '-' || lpad(v_value::text, 6, '0');   -- p. ej. OT-2026-000123
end $$;

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  number text not null,
  kind public.order_kind not null,
  client_id uuid not null,
  site_id uuid not null,
  priority public.order_priority not null default 'medium',
  reason text,
  fault_report_id uuid,                -- FK en §4.10
  quote_id uuid,                       -- FK en §4.12
  authorization_id uuid,               -- FK en §4.12
  safety_version_id uuid,
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  status public.order_status not null,
  general_notes text,
  cancel_reason text,
  report_pdf_path text,
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, safety_version_id) references public.safety_procedure_versions (organization_id, id),
  unique (organization_id, number),
  unique (organization_id, id),
  check (kind = 'preventive' or length(trim(coalesce(reason, ''))) > 0),
  check (status <> 'cancelled' or length(trim(coalesce(cancel_reason, ''))) > 0)
);
select private.apply_standard('public.work_orders');
create index work_orders_client_idx on public.work_orders (client_id);
create index work_orders_status_idx on public.work_orders (organization_id, status, scheduled_at);

create table public.work_order_equipment (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  equipment_id uuid not null,
  maintenance_template_version_id uuid,
  status public.woe_status not null default 'pending',
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, maintenance_template_version_id) references public.maintenance_templates (organization_id, id),
  unique (work_order_id, equipment_id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_equipment');
create index work_order_equipment_equipment_idx on public.work_order_equipment (equipment_id);
-- trigger private.check_same_site: el equipo debe pertenecer al client_id y site_id de la orden → MM006

create table public.work_order_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  user_id uuid not null,
  is_lead boolean not null default false,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id),
  unique (work_order_id, user_id)
);
select private.apply_standard('public.work_order_assignments');
create index work_order_assignments_user_idx on public.work_order_assignments (user_id, work_order_id);
create unique index work_order_assignments_one_lead on public.work_order_assignments (work_order_id) where is_lead and is_active;

create or replace function public.auth_assigned_order_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.work_order_id from public.work_order_assignments a where a.user_id = auth.uid() and a.is_active
$$;
revoke execute on function public.auth_assigned_order_ids() from anon, public;
grant execute on function public.auth_assigned_order_ids() to authenticated;

create table public.work_order_checklist_steps (           -- paso 34: snapshot por equipo
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  work_order_equipment_id uuid not null,
  position int not null,
  control_point_id uuid,
  cp_name text not null,
  cp_data_type public.control_data_type not null,
  cp_unit text,
  cp_min numeric,
  cp_max numeric,
  cp_options jsonb,
  instruction text not null,
  is_required boolean not null,
  requires_photo boolean not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id),
  unique (work_order_equipment_id, position),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_checklist_steps');

create table public.work_order_safety_steps (              -- paso 34: snapshot por orden
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  safety_version_id uuid not null,
  position int not null,
  kind public.safety_step_kind not null,
  instruction text not null,
  requires_evidence boolean not null,
  is_critical boolean not null,
  response_type public.safety_response_type not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, position),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_safety_steps');
-- trigger private.guard_snapshot: UPDATE/DELETE en las dos tablas de snapshot → MM010 (solo INSERT desde create_work_order)

-- public.create_work_order(p jsonb) returns uuid — security invoker; p = {kind, client_id, site_id, priority,
--   reason, scheduled_at, fault_report_id, equipment_ids[], template_ids{equipment_id: template_id}, assignments[{user_id,is_lead}]}
--   1. exige orders.create (preventivo) o corrective.create (correctivo)
--   2. number := private.next_number(org, 'work_order', 'OT'); status := 'scheduled' (preventivo) o 'diagnosis' (correctivo)
--   3. safety_version_id := public.usable_safety_version(org, tipo del primer equipo, kind); null → MM004
--   4. inserta work_order_equipment (el trigger check_same_site rechaza otra sede → MM006)
--   5. copia los pasos de la plantilla 'active' indicada a work_order_checklist_steps (cp_* desde control_points)
--   6. copia safety_procedure_steps de la versión a work_order_safety_steps
--   7. inserta assignments (exige orders.assign si viene alguno)

create table public.work_order_status_history (            -- paso 35: línea de tiempo
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  from_status public.order_status,
  to_status public.order_status not null,
  note text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_status_history');

create table public.work_order_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  step_id uuid not null unique,
  value_number numeric,
  value_text text,
  value_boolean boolean,
  is_out_of_range boolean not null default false,      -- calculado por trigger private.compute_out_of_range desde cp_min/cp_max del snapshot
  comment text,
  recorded_by uuid not null default auth.uid() references public.profiles (id),
  recorded_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id)
);
select private.apply_standard('public.work_order_results');

create table public.work_order_safety_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  safety_step_id uuid not null unique,
  response text not null,
  evidence_path text,
  responsible_id uuid not null default auth.uid() references public.profiles (id),
  responded_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, safety_step_id) references public.work_order_safety_steps (organization_id, id)
);
select private.apply_standard('public.work_order_safety_results');

create table public.work_order_activities (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  description text not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_activities');

create table public.work_order_stops (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  reason text not null,
  unsafe_condition text,
  escalated_to uuid references public.profiles (id),
  stopped_at timestamptz not null default now(),
  resumed_at timestamptz,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.work_order_stops');

-- Máquina de estados (trigger BEFORE UPDATE OF status en work_orders → private.validate_transition)
create table private.order_transitions (
  from_status public.order_status not null,
  to_status public.order_status not null,
  permission text not null,
  primary key (from_status, to_status)
);
insert into private.order_transitions values
  ('diagnosis', 'awaiting_approval', 'corrective.create'),
  ('awaiting_approval', 'approved', 'corrective.create'),   -- además exige quote_id aprobado o authorization_id (§4.12)
  ('approved', 'scheduled', 'orders.assign'),
  ('scheduled', 'in_progress', 'orders.execute'),
  ('in_progress', 'stopped', 'orders.execute'),
  ('stopped', 'in_progress', 'orders.execute'),
  ('in_progress', 'completed', 'orders.execute'),
  ('completed', 'pending_acceptance', 'orders.execute'),
  ('pending_acceptance', 'accepted', 'work.accept'),
  ('pending_acceptance', 'rejected', 'work.accept'),
  ('rejected', 'in_progress', 'orders.execute'),
  ('diagnosis', 'cancelled', 'orders.create'), ('awaiting_approval', 'cancelled', 'orders.create'),
  ('approved', 'cancelled', 'orders.create'), ('scheduled', 'cancelled', 'orders.create'),
  ('in_progress', 'cancelled', 'orders.create'), ('stopped', 'cancelled', 'orders.create');

create or replace function private.validate_transition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_perm text;
  v_policy public.gps_policy;
begin
  if new.status = old.status then return new; end if;
  select t.permission into v_perm from private.order_transitions t
  where t.from_status = old.status and t.to_status = new.status;
  if v_perm is null then
    raise exception 'invalid_transition % -> %', old.status, new.status using errcode = 'MM001';
  end if;
  if current_setting('mmi.system_transition', true) is distinct from 'on' then
    if not public.has_permission(new.organization_id, v_perm) then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
    if v_perm = 'orders.execute' and new.id not in (select public.auth_assigned_order_ids())
       and not public.has_permission(new.organization_id, 'orders.view_all') then
      raise exception 'forbidden' using errcode = 'MM012';
    end if;
  end if;
  if old.status = 'awaiting_approval' and new.status = 'approved'
     and new.quote_id is null and new.authorization_id is null then
    raise exception 'precondition_failed: approval required' using errcode = 'MM002';
  end if;
  if new.status = 'in_progress' and old.status = 'scheduled' and exists (
       select 1 from public.work_order_safety_steps s
       where s.work_order_id = new.id and s.is_critical
         and not exists (select 1 from public.work_order_safety_results r where r.safety_step_id = s.id)) then
    raise exception 'precondition_failed: critical safety steps pending' using errcode = 'MM002';
  end if;
  if new.status = 'completed' and exists (
       select 1 from public.work_order_checklist_steps s
       where s.work_order_id = new.id and s.is_required
         and not exists (select 1 from public.work_order_results r where r.step_id = s.id)) then
    raise exception 'precondition_failed: required checklist steps pending' using errcode = 'MM002';
  end if;
  -- desde el paso 45 se añade aquí la verificación de fotos requeridas (requires_photo) — ver §4.11
  if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
  if new.status = 'completed' then new.finished_at := now(); end if;
  insert into public.work_order_status_history (organization_id, work_order_id, from_status, to_status, note)
  values (new.organization_id, new.id, old.status, new.status, new.cancel_reason);
  return new;
end $$;
create trigger validate_transition before update of status on public.work_orders
  for each row execute function private.validate_transition();
```

Decisión registrada: el checklist de seguridad previo es **siempre** bloqueante en pasos críticos (el
brief dice "si la política lo exige"; la política que se modela es que todo procedimiento aprobado con
pasos `is_critical` los exige — un procedimiento sin pasos críticos no bloquea). Ver §20.3 #12.

```sql
-- §4.9 · paso 18 · migración "storage" --------------------------------------------------------
insert into storage.buckets (id, name, public) values
  ('order-photos', 'order-photos', false), ('signatures', 'signatures', false),
  ('expense-receipts', 'expense-receipts', false), ('reports', 'reports', false),
  ('quotes', 'quotes', false), ('org-assets', 'org-assets', false), ('imports', 'imports', false)
on conflict (id) do nothing;
-- Regla común: el primer segmento de la ruta es el organization_id: (storage.foldername(name))[1]::uuid
create policy storage_org_assets_read on storage.objects for select to authenticated
  using (bucket_id = 'org-assets' and (storage.foldername(name))[1]::uuid in (select public.auth_org_ids()));
create policy storage_org_assets_write on storage.objects for insert to authenticated
  with check (bucket_id = 'org-assets' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('org.settings')));
create policy storage_imports_rw on storage.objects for all to authenticated
  using (bucket_id = 'imports' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('imports.run')))
  with check (bucket_id = 'imports' and (storage.foldername(name))[1]::uuid in (select public.auth_orgs_with('imports.run')));
-- 'reports' y 'quotes': ninguna política de escritura para authenticated (solo el servidor con service role escribe
--   PDFs inmutables). Lectura: personal con reports.view_all de la org; rutas {org}/{client_id}/… legibles por P3.
-- 'order-photos', 'signatures', 'expense-receipts': las políticas detalladas llegan en los pasos 45, 48 y 58
--   (técnico asignado escribe en {org}/{work_order_id}/…; lectura con orders.view_all, asignación o P3).
-- No hay UPDATE ni DELETE para authenticated en ningún bucket: los archivos son inmutables.

-- §4.10 · pasos 38 y 40 · migraciones "preventive_notifications" y "fault_reports" ---------------
create table public.preventive_suggestions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  equipment_id uuid not null,
  due_on date not null,
  source text not null default 'cron' check (source in ('cron', 'client_request')),
  status text not null default 'open' check (status in ('open', 'converted', 'dismissed')),
  work_order_id uuid,
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.preventive_suggestions');
create unique index preventive_suggestions_open_uq on public.preventive_suggestions (equipment_id, due_on) where status = 'open';

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,                         -- quote_pending | work_ready | preventive_due | expense_pending | fault_report | complaint_assigned | expense_returned
  reference_table text,
  reference_id uuid,
  payload jsonb not null default '{}',
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),   -- 'whatsapp' se añadirá sin migrar la lógica
  delivery_status text not null default 'pending' check (delivery_status in ('pending', 'sent', 'failed', 'skipped')),
  delivery_attempts int not null default 0,
  read_at timestamptz
);
select private.apply_standard('public.notifications');
create index notifications_user_idx on public.notifications (user_id, read_at);
alter publication supabase_realtime add table public.notifications;

-- public.compute_preventive_suggestions(p_today date) returns int — security definer, la llama SOLO el cron
--   (revoke execute from authenticated; grant to service_role). Inserta una sugerencia 'open' por equipo activo con
--   last_maintenance_on + preventive_frequency_days <= p_today + organizations.preventive_lookahead_days
--   y sin orden preventiva abierta (status fuera de accepted/cancelled) que lo incluya; on conflict do nothing.
--   Por cada sugerencia nueva inserta una notificación in_app 'preventive_due' para cada usuario con rol system_key 'leader'.
--   Devuelve cuántas sugerencias nuevas creó (segunda ejecución el mismo día → 0).

create type public.urgency as enum ('low', 'medium', 'high', 'urgent');
create table public.fault_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  client_id uuid not null,
  site_id uuid not null,
  equipment_id uuid,
  description text not null check (length(trim(description)) >= 10),
  urgency public.urgency not null default 'medium',
  photo_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'converted', 'dismissed')),
  converted_work_order_id uuid,
  reported_by uuid not null default auth.uid() references public.profiles (id),
  foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  foreign key (organization_id, converted_work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.fault_reports');
create index fault_reports_client_idx on public.fault_reports (client_id);
alter table public.work_orders add constraint work_orders_fault_fk foreign key (organization_id, fault_report_id)
  references public.fault_reports (organization_id, id);
-- trigger private.notify_fault_report AFTER INSERT: notificación channel 'email' (delivery_status 'pending') a cada
--   usuario con rol system_key 'leader'; y a cada 'admin' solo si organizations.notify_management_on_fault_report.
-- trigger private.convert_fault_report AFTER INSERT ON work_orders (security definer): si new.fault_report_id no es
--   nulo, pone fault_reports.status = 'converted' y converted_work_order_id = new.id.

-- §4.11 · pasos 45 y 48 · migraciones "photos" y "receptions" (esta incluye work_order_reports) ---------------------
create type public.photo_moment as enum ('before', 'during', 'after');
create type public.gps_status as enum ('ok', 'denied', 'unavailable', 'inaccurate');
create table public.work_order_photos (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  work_order_equipment_id uuid,
  step_id uuid,
  storage_path text not null unique,
  moment public.photo_moment not null,
  description text,
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  accuracy_m numeric(8, 2),
  gps_status public.gps_status not null,
  taken_by uuid not null default auth.uid() references public.profiles (id),
  taken_at timestamptz not null default now(),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id),
  foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id),
  check ((gps_status = 'ok') = (latitude is not null and longitude is not null and accuracy_m is not null and accuracy_m <= 100)
         or gps_status = 'inaccurate'),
  check (storage_path like organization_id::text || '/' || work_order_id::text || '/%')
);
select private.apply_standard('public.work_order_photos');
-- trigger private.enforce_gps_policy BEFORE INSERT: si organizations.gps_policy = 'required' y gps_status <> 'ok' → MM005
--   (el cambio de política se audita en organizations y aplica solo a fotos nuevas, porque solo se evalúa en INSERT).
-- La migración reemplaza private.validate_transition() añadiendo: no se pasa a 'completed' si existe un paso
--   requires_photo sin ninguna fila en work_order_photos con ese step_id → MM002.
-- Storage 'order-photos': INSERT si (foldername)[1] = org y (foldername)[2]::uuid in auth_assigned_order_ids();
--   SELECT con orders.view_all, asignación, o P3 sobre la orden.

create type public.reception_decision as enum ('accepted', 'accepted_with_notes', 'rejected');
create table public.work_receptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  channel text not null check (channel in ('onsite', 'remote')),
  client_user_id uuid references public.profiles (id),      -- remota: usuario del cliente autenticado
  signer_name text,                                          -- en sitio: nombre de quien firma en el teléfono del técnico
  decision public.reception_decision not null,
  comment text,
  signature_path text,
  signed_at timestamptz not null default now(),
  report_pdf_path text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  check (decision = 'accepted' or length(trim(coalesce(comment, ''))) > 0),
  check ((channel = 'remote' and client_user_id is not null)
      or (channel = 'onsite' and length(trim(coalesce(signer_name, ''))) > 0 and signature_path is not null))
);
select private.apply_standard('public.work_receptions');
-- public.record_reception(p_order uuid, p_decision reception_decision, p_comment text, p_signature_path text,
--   p_request_next boolean default false) security definer — recepción REMOTA: exige auth_client_id() =
--   work_orders.client_id, has_permission(org,'work.accept') y status = 'pending_acceptance'; inserta la recepción
--   (channel 'remote') y cambia status a 'accepted' (accepted / accepted_with_notes) o 'rejected'. Si p_request_next y
--   la orden fue aceptada, inserta preventive_suggestions(source 'client_request') por cada equipo de la orden.
-- public.record_onsite_reception(p_order uuid, p_decision reception_decision, p_comment text, p_signer_name text,
--   p_signature_path text) security definer — firma EN SITIO: exige que auth.uid() sea el líder asignado (is_lead)
--   con orders.execute y status = 'pending_acceptance'; inserta channel 'onsite' y transiciona con
--   set_config('mmi.system_transition','on',true). La UI dice que la firma es una imagen, no una firma certificada.

create table public.work_order_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  version int not null check (version > 0),
  kind text not null check (kind in ('draft', 'final')),
  locale public.app_locale not null,
  storage_path text not null unique,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, version)
);
select private.apply_standard('public.work_order_reports');
-- trigger private.guard_snapshot también en work_order_reports (inmutable: sin UPDATE/DELETE).

-- §4.12 · pasos 51, 53, 56, 57 · migraciones "parts", "quotes", "labor_costs", "quote_expiry" ----
create table public.parts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  name text not null,
  unit text not null default 'unidad',
  sale_price numeric(14, 2) not null check (sale_price >= 0),
  currency char(3) not null default 'CRC' check (currency in ('CRC', 'USD')),
  unique (organization_id, code),
  unique (organization_id, id)
);
select private.apply_standard('public.parts');

create table public.part_costs (                       -- costo separado: RLS con costs.view o parts.view_cost
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  part_id uuid not null unique,
  unit_cost numeric(14, 2) not null check (unit_cost >= 0),
  foreign key (organization_id, part_id) references public.parts (organization_id, id)
);
select private.apply_standard('public.part_costs');

create table public.work_order_parts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  part_id uuid not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price_at_time numeric(14, 2) not null,
  currency char(3) not null check (currency in ('CRC', 'USD')),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_parts');

create table public.work_order_part_costs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_part_id uuid not null unique,
  unit_cost_at_time numeric(14, 2) not null,
  foreign key (organization_id, work_order_part_id) references public.work_order_parts (organization_id, id)
);
select private.apply_standard('public.work_order_part_costs');
-- trigger private.snapshot_part_cost AFTER INSERT ON work_order_parts (security definer): copia part_costs.unit_cost
--   a work_order_part_costs; BEFORE INSERT copia parts.sale_price/currency a unit_price_at_time/currency.

create type public.quote_status as enum ('draft', 'sent', 'approved', 'rejected', 'expired');
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  number text not null,
  client_id uuid not null,
  work_order_id uuid,
  equipment_id uuid,
  description text not null,
  subtotal numeric(14, 2) not null default 0,
  tax numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  currency char(3) not null check (currency in ('CRC', 'USD')),
  valid_until date not null,
  status public.quote_status not null default 'draft',
  sent_at timestamptz,
  pdf_path text,
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, equipment_id) references public.equipment (organization_id, id),
  unique (organization_id, number),
  unique (organization_id, id)
);
select private.apply_standard('public.quotes');
create index quotes_client_idx on public.quotes (client_id);

create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  quote_id uuid not null,
  kind text not null check (kind in ('labor', 'part', 'other')),
  part_id uuid,
  description text not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price numeric(14, 2) not null check (unit_price >= 0),
  is_tax_exempt boolean not null default false,
  foreign key (organization_id, quote_id) references public.quotes (organization_id, id) on delete cascade,
  foreign key (organization_id, part_id) references public.parts (organization_id, id),
  check (kind <> 'part' or part_id is not null)
);
select private.apply_standard('public.quote_items');
-- trigger private.recalc_quote_totals AFTER INSERT/UPDATE/DELETE ON quote_items:
--   subtotal = round(sum(quantity * unit_price), 2); tax = round(sum(quantity * unit_price) filtrado por
--   not is_tax_exempt * organizations.tax_rate / 100, 2); total = subtotal + tax. Items solo editables con status 'draft' (MM010).

create table public.quote_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  quote_id uuid not null,
  client_user_id uuid not null default auth.uid() references public.profiles (id),
  decision text not null check (decision in ('approved', 'rejected')),
  comment text,
  decided_at timestamptz not null default now(),
  foreign key (organization_id, quote_id) references public.quotes (organization_id, id)
);
select private.apply_standard('public.quote_approvals');

create table public.work_authorizations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  client_actor_name text not null check (length(trim(client_actor_name)) > 0),
  client_user_id uuid references public.profiles (id),
  authorized_at timestamptz not null,
  accepted_text text not null check (length(trim(accepted_text)) > 0),
  evidence_path text,
  is_energized_work boolean not null default false,
  qualified_authorizer_name text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id),
  check (not is_energized_work or length(trim(coalesce(qualified_authorizer_name, ''))) > 0)
);
select private.apply_standard('public.work_authorizations');
alter table public.work_orders add constraint work_orders_quote_fk foreign key (organization_id, quote_id)
  references public.quotes (organization_id, id);
alter table public.work_orders add constraint work_orders_authorization_fk foreign key (organization_id, authorization_id)
  references public.work_authorizations (organization_id, id);
-- public.decide_quote(p_quote uuid, p_decision text, p_comment text) security definer: exige auth_client_id() =
--   quotes.client_id, quotes.approve, status 'sent' y valid_until >= hoy (America/Costa_Rica) → si no, MM009.
--   Inserta quote_approvals, cambia status; si aprobada y la orden enlazada está en 'awaiting_approval', pone
--   work_orders.quote_id y la pasa a 'approved' con set_config('mmi.system_transition','on',true).
-- public.authorize_work(p_order uuid, p_actor text, p_authorized_at timestamptz, p_text text, p_evidence text,
--   p_energized boolean, p_authorizer text) security invoker: exige corrective.create; inserta work_authorizations y
--   pone work_orders.authorization_id; luego la transición awaiting_approval → approved pasa el trigger.
-- La migración reemplaza validate_transition(): con quote_id, exige quotes.status = 'approved' → si no, MM002.

create table public.user_cost_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  user_id uuid not null,
  hourly_cost numeric(14, 2) not null check (hourly_cost >= 0),
  currency char(3) not null default 'CRC' check (currency in ('CRC', 'USD')),
  foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id),
  unique (organization_id, user_id)
);
select private.apply_standard('public.user_cost_rates');

create table public.work_order_labor (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  user_id uuid not null references public.profiles (id),
  hours numeric(6, 2) not null check (hours > 0),
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (organization_id, id)
);
select private.apply_standard('public.work_order_labor');

create table public.work_order_labor_costs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_labor_id uuid not null unique,
  hourly_cost_at_time numeric(14, 2) not null,
  foreign key (organization_id, work_order_labor_id) references public.work_order_labor (organization_id, id)
);
select private.apply_standard('public.work_order_labor_costs');
-- trigger private.snapshot_labor_cost AFTER INSERT ON work_order_labor (security definer) desde user_cost_rates (0 si no hay tarifa).

create view public.order_cost_summary with (security_invoker = on) as
select wo.organization_id, wo.id as work_order_id, wo.number,
       coalesce((select sum(p.quantity * p.unit_price_at_time) from public.work_order_parts p where p.work_order_id = wo.id and p.is_active), 0) as parts_price,
       coalesce((select sum(p.quantity * c.unit_cost_at_time) from public.work_order_parts p
                 join public.work_order_part_costs c on c.work_order_part_id = p.id where p.work_order_id = wo.id and p.is_active), 0) as parts_cost,
       coalesce((select sum(l.hours * c.hourly_cost_at_time) from public.work_order_labor l
                 join public.work_order_labor_costs c on c.work_order_labor_id = l.id where l.work_order_id = wo.id and l.is_active), 0) as labor_cost
from public.work_orders wo
where wo.organization_id in (select public.auth_orgs_with('costs.view'));

create table public.billing_records (                 -- registro NO fiscal
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null check (currency in ('CRC', 'USD')),
  external_invoice_ref text not null,
  billed_on date not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)
);
select private.apply_standard('public.billing_records');
-- paso 57: public.expire_quotes(p_today date) returns int, security definer, solo service_role:
--   update quotes set status = 'expired' where status = 'sent' and valid_until < p_today; devuelve filas afectadas.

-- §4.13 · paso 58 · migración "expenses" ------------------------------------------------------
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  unique (organization_id, name),
  unique (organization_id, id)
);
select private.apply_standard('public.expense_categories');
-- seed por trigger en organizations + relleno: Combustible, Alimentación, Hospedaje, Peajes, Parqueo, Materiales/insumos, Otros

create type public.expense_status as enum ('draft', 'submitted', 'approved', 'rejected', 'corrected');
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  category_id uuid not null,
  spent_on date not null,
  vendor text,
  amount numeric(14, 2) not null check (amount > 0),
  currency char(3) not null check (currency in ('CRC', 'USD')),
  notes text,
  reimbursable boolean not null default true,
  billable boolean not null default false,
  status public.expense_status not null default 'draft',
  submitted_by uuid not null default auth.uid() references public.profiles (id),
  client_request_id uuid not null,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, category_id) references public.expense_categories (organization_id, id),
  unique (submitted_by, client_request_id),
  unique (organization_id, id)
);
select private.apply_standard('public.expenses');

create table public.expense_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  expense_id uuid not null,
  storage_path text not null unique,
  foreign key (organization_id, expense_id) references public.expenses (organization_id, id)
);
select private.apply_standard('public.expense_receipts');

create table public.expense_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  expense_id uuid not null,
  reviewer_id uuid not null default auth.uid() references public.profiles (id),
  decision text not null check (decision in ('approved', 'rejected')),
  reason text,
  reviewed_at timestamptz not null default now(),
  foreign key (organization_id, expense_id) references public.expenses (organization_id, id),
  check (decision = 'approved' or length(trim(coalesce(reason, ''))) > 0)
);
select private.apply_standard('public.expense_reviews');
-- trigger private.guard_expense_review BEFORE INSERT: reviewer_id = expenses.submitted_by → MM003 (nadie aprueba lo propio);
--   exige expenses.approve y que el revisor sea líder (is_lead) de la orden del gasto o tenga rol 'admin'; aplica la decisión
--   (status approved/rejected). El técnico corrige un rechazado: UPDATE de su gasto pone status 'corrected' → nueva revisión.

-- §4.14 · paso 62 · migración "quality" -------------------------------------------------------
create table public.service_ratings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  work_order_id uuid not null,
  client_user_id uuid not null default auth.uid() references public.profiles (id),
  score int not null check (score between 1 and 5),
  comment text,
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  unique (work_order_id, client_user_id)
);
select private.apply_standard('public.service_ratings');
-- trigger private.guard_rating BEFORE INSERT: la orden debe estar 'accepted' y su client_id = auth_client_id() → MM002;
--   UPDATE/DELETE de calificaciones bloqueados para todos (MM010).

create type public.complaint_status as enum ('open', 'in_review', 'resolved', 'closed');
create table public.service_complaints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  folio text not null,
  work_order_id uuid not null,
  client_id uuid not null,
  category text not null check (category in ('quality', 'timeliness', 'conduct', 'billing', 'safety', 'other')),
  description text not null,
  attachment_paths text[] not null default '{}',
  status public.complaint_status not null default 'open',
  assigned_to uuid references public.profiles (id),
  due_at timestamptz not null,               -- trigger: created_at + organizations.complaint_target_hours
  foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id),
  foreign key (organization_id, client_id) references public.clients (organization_id, id),
  unique (organization_id, folio),
  unique (organization_id, id)
);
select private.apply_standard('public.service_complaints');
-- trigger BEFORE INSERT: folio := private.next_number(org, 'complaint', 'RC'); due_at; client_id := orden.client_id

create table public.complaint_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  complaint_id uuid not null,
  note text,
  from_status public.complaint_status,
  to_status public.complaint_status,
  actor_id uuid not null default auth.uid() references public.profiles (id),
  foreign key (organization_id, complaint_id) references public.service_complaints (organization_id, id)
);
select private.apply_standard('public.complaint_events');

-- §4.15 · paso 64 · migración "analytics" (vistas con security_invoker, columnas en español) -----
-- analytics_ordenes(organizacion, numero, tipo, estado, prioridad, cliente, sede, provincia, programada, inicio, fin, tecnico_lider)
-- analytics_mediciones(organizacion, numero_orden, equipo, tipo_equipo, punto_control, unidad, valor, minimo, maximo, fuera_de_rango, registrado)
-- analytics_gastos(organizacion, numero_orden, categoria, fecha, proveedor, monto, moneda, estado, reembolsable, facturable, tecnico)
-- analytics_vida_util(organizacion, equipo, componente, instalado, vida_anios, porcentaje_consumido, fecha_reemplazo_estimada, semaforo)
-- analytics_calificaciones(organizacion, numero_orden, cliente, puntaje, comentario, fecha)
-- analytics_costos(organizacion, numero_orden, precio_repuestos, costo_repuestos, costo_mano_obra, margen) — lee de
--   order_cost_summary, por lo que devuelve 0 filas sin costs.view.
-- Todas: create view … with (security_invoker = on) as … where organization_id in (select public.auth_orgs_with('analytics.export'))
-- Ninguna vista salvo analytics_costos expone columnas de costo.

-- §4.16 · paso 68 · migración "rate_limits" ---------------------------------------------------
create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;   -- sin políticas
revoke all on public.rate_limits from anon, authenticated;
create or replace function public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;          -- false = bloqueado
end $$;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
```

### Matriz de políticas RLS

Patrones P1–P4 definidos en §4.1. "—" = sin política (denegado). Todas las políticas son `to authenticated`;
`anon` no tiene privilegios sobre ninguna tabla.

| Tabla | SELECT | INSERT / UPDATE |
|---|---|---|
| `clients`, `client_sites`, `client_contacts` | P1 `clients.view` · P3 (solo `clients` propia y sus sedes) | P1 `clients.edit` |
| `equipment`, `equipment_attributes` | P1 `equipment.view` · P3 · técnico: equipos en `work_order_equipment` de órdenes P4 | P1 `equipment.edit` |
| `equipment_types`, `control_points`, `equipment_type_control_points`, `component_templates` | P2 (catálogo de la org) | P1 `templates.edit` |
| `maintenance_templates`/`_steps`, `safety_procedure_*` | P2 | P1 `templates.edit` (aprobar: función con `safety.approve`) |
| `equipment_components`, `component_replacements` | P1 `equipment.view` · P3 | P1 `equipment.edit` |
| `work_orders` | P1 `orders.view_all` · P4 (`id in auth_assigned_order_ids()`) · P3 | INSERT solo vía `create_work_order`; UPDATE P1 `orders.assign` o P4 (el trigger valida la transición) |
| `work_order_equipment`, `_checklist_steps`, `_safety_steps`, `_status_history`, `_activities`, `_stops`, `_reports` | P1 `orders.view_all` · P4 · P3 (excepto `_stops`) | `_activities`, `_stops`: P4 con `orders.execute`; el resto solo funciones |
| `work_order_assignments` | P1 `orders.view_all` · `user_id = auth.uid()` | P1 `orders.assign` |
| `work_order_results`, `work_order_safety_results` | P1 `orders.view_all` · P4 · P3 | P4 con `orders.execute` mientras la orden está `in_progress` (resultados) o `scheduled`/`in_progress` (seguridad) |
| `work_order_photos` | P1 `orders.view_all` · P4 · P3 | INSERT P4 con `orders.execute` |
| `work_receptions` | P1 `orders.view_all` · P3 | solo `record_reception` |
| `preventive_suggestions` | P1 `orders.create` · P3 (`source = 'client_request'` propias) | P1 `orders.create` |
| `notifications` | `user_id = auth.uid()` | UPDATE propio (solo `read_at`); INSERT solo triggers/servidor |
| `fault_reports` | P1 `fault_reports.manage` · P3 | INSERT P3 con `fault_reports.create`; UPDATE P1 `fault_reports.manage` |
| `parts` | P2 interno (`auth_client_id() is null`) | P1 `templates.edit` |
| `part_costs`, `work_order_part_costs` | P1 `costs.view` **o** `parts.view_cost` | P1 `costs.view` (`work_order_part_costs` solo trigger) |
| `work_order_parts` | P1 `orders.view_all` · P4 | INSERT P4 con `orders.execute` |
| `quotes`, `quote_items` | P1 `quotes.create` · P3 con `portal.quotes` y `status <> 'draft'` | P1 `quotes.create`; enviar: `quotes.send` |
| `quote_approvals` | P1 `quotes.create` · P3 | solo `decide_quote` |
| `work_authorizations` | P1 `orders.view_all` · P3 | solo `authorize_work` |
| `user_cost_rates`, `work_order_labor_costs` | P1 `costs.view` | P1 `costs.view` (labor_costs solo trigger) |
| `work_order_labor` | P1 `orders.view_all` · P4 | P1 `orders.assign` |
| `billing_records` | P1 `costs.view` | P1 `costs.view` |
| `expense_categories` | P2 interno | P1 `expenses.approve` |
| `expenses`, `expense_receipts` | `submitted_by = auth.uid()` · líder (`is_lead`) de la orden con `expenses.approve` · rol `admin` con `expenses.approve` | INSERT propio con `expenses.create` en orden P4 o propia; UPDATE propio en `draft`/`rejected` |
| `expense_reviews` | igual que `expenses` | INSERT con `expenses.approve` (trigger impide lo propio) |
| `service_ratings` | P1 `complaints.manage` o `reports.view_all` · P3 | INSERT P3 con `ratings.create` (trigger: orden `accepted`) |
| `service_complaints`, `complaint_events` | P1 `complaints.manage` · P3 (propias) — técnicos nunca | INSERT P3 con `complaints.create`; UPDATE/events P1 `complaints.manage` |
| vistas `analytics_*` | `security_invoker`, filtradas por `analytics.export` | — |

### Migrations

- Herramienta: Supabase CLI (devDependency `supabase`). Una migración nueva se crea **siempre** con
  `pnpm exec supabase migration new <nombre_en_snake_case>`; la CLI elige el nombre de archivo con prefijo
  de fecha. En este documento una migración se nombra por su `<nombre>` (p. ej. "la migración `clients`",
  el archivo `supabase/migrations/*_clients.sql`), nunca por un nombre de archivo inventado.
- Aplicar en local: `pnpm db:reset` (recrea la base, aplica todas las migraciones y `supabase/seed.sql`).
- Tipos: `pnpm db:types` regenera `src/lib/supabase/database.types.ts` después de cada migración.
- Nunca se edita una migración que ya llegó a `main`; se agrega una nueva. El dashboard de Supabase es de
  solo lectura para el esquema.
- Producción: `supabase db push` desde CI o a mano antes del despliegue del código que la necesita
  (expandir → desplegar → contraer). Nunca una migración destructiva en el mismo despliegue que el código.

### Seed data

`supabase/seed.sql` corre solo en local y en CI (`pnpm db:reset`); nunca en staging ni producción. Contiene:

1. **Paso 9:** el esquema `tests` con `tests.create_user(id, email, full_name)` (inserta en `auth.users` y
   `auth.identities` con contraseña `Mmi-Demo-2026!`, correo confirmado y los campos de token en `''`),
   `tests.authenticate_as(user_id)` (`set_config('role','authenticated',true)` + `request.jwt.claims`) y
   `tests.clear_auth()`.
2. **Paso 10:** organizaciones y usuarios internos con UUID fijos (las pruebas pgTAP y E2E los usan):

| Fixture | UUID | Correo / slug | Rol |
|---|---|---|---|
| Org A "Demo Mantenimiento" | `aaaaaaaa-0000-4000-8000-000000000001` | `demo-mantenimiento` (`allow_example_procedures = true`) | — |
| Org B "Otra Empresa" | `bbbbbbbb-0000-4000-8000-000000000002` | `otra-empresa` | — |
| Superadmin | `00000000-0000-4000-8000-00000000f001` | `plataforma@mmi.test` | `is_platform_admin`, sin membresía |
| Admin A | `00000000-0000-4000-8000-00000000a001` | `admin@demo.mmi.test` | admin (org A) |
| Líder A | `00000000-0000-4000-8000-00000000a002` | `lider@demo.mmi.test` | leader |
| Control A | `00000000-0000-4000-8000-00000000a003` | `control@demo.mmi.test` | control |
| Técnico 1 A | `00000000-0000-4000-8000-00000000a004` | `tecnico1@demo.mmi.test` | technician |
| Técnico 2 A | `00000000-0000-4000-8000-00000000a005` | `tecnico2@demo.mmi.test` | technician |
| Admin B | `00000000-0000-4000-8000-00000000b001` | `admin@otra.mmi.test` | admin (org B) |

3. **Paso 20:** clientes `cccccccc-0000-4000-8000-000000000001` "Hospital Central" (org A),
   `…0002` "Planta Industrial Norte" (org A), `…0003` "Cliente Otra Empresa" (org B); una sede por cliente
   `dddddddd-0000-4000-8000-00000000000N` (N = 1, 2, 3); usuarios del cliente
   `00000000-0000-4000-8000-00000000c001` `cliente.jefe@demo.mmi.test` (client_manager, cliente 1),
   `…c002` `cliente.resp@demo.mmi.test` (client_responsible, cliente 1),
   `…c003` `cliente2.jefe@demo.mmi.test` (client_manager, cliente 2).
4. **Paso 23:** equipos `eeeeeeee-0000-4000-8000-00000000000N`: 1–3 transformadores en sede 1
   (`internal_code` `TR-001`, `TR-002`, `TR-003`), 4 UPS en sede 2 (`UPS-001`), 5 transformador de org B en
   sede 3 (`TR-B-001`); todos con `last_maintenance_on = current_date - 30` y `preventive_frequency_days = 180`
   (ninguno vence al sembrar; las pruebas que necesitan un vencimiento lo provocan ellas mismas); puntos de control de transformador (tensión primaria kV,
   resistencia de aislamiento MΩ con mínimo 1000, temperatura de aceite °C con máximo 90, nivel de aceite opción).
5. **Pasos 28 y 30:** plantilla activa de transformador y procedimiento de ejemplo aprobado
   "EJEMPLO – NO APROBADO" (`is_example = true`). Las plantillas de componentes (paso 32) y las categorías
   de gasto (paso 58) son datos de catálogo y los inserta su propia migración (también en producción); los
   repuestos, cotizaciones y gastos de prueba los crea cada test pgTAP o E2E que los necesita.
6. Paso 64: datos de demo para analítica — una orden preventiva de org A en estado `accepted` (insertada como
   `postgres` con `set_config('mmi.system_transition','on',true)`) con resultados de checklist, un repuesto
   usado (código `DEMO-ACEITE-1L`, distinto de `FUS-10A` que crean los pasos 51 y 52) y una calificación; las pruebas pgTAP del paso 64 calculan los totales esperados a partir de las
   filas base, nunca de un número escrito a mano.

---

## 5. API Design

### Conventions
- **Mutaciones desde la UI = server actions** en `src/server/<dominio>/*.ts` (`"use server"`). **Route Handlers**
  solo para lo que no es un formulario: health, cron, archivos (PDF, plantillas, exportaciones), importación
  multipart y callbacks de Auth. Base path de los handlers de negocio: `/api/v1`.
- **Envoltorio único** (server actions y handlers JSON):
  `{ "ok": true, "data": <T> }` · `{ "ok": false, "error": { "code": "<CODE>", "message": "<texto para el usuario>", "fields": { "<campo>": "<mensaje>" } } }`
  (`fields` solo en `VALIDATION_FAILED`). Tipo TS: `Result<T>` en `src/lib/result.ts` (paso 11). Los handlers
  que devuelven archivos responden el archivo con su `Content-Type` en éxito y el envoltorio JSON en error.
- **Códigos de error y HTTP:**

| `code` | HTTP | Cuándo | Origen típico |
|---|---|---|---|
| `VALIDATION_FAILED` | 422 | zod rechaza la entrada | frontera de la acción/handler |
| `UNAUTHENTICATED` | 401 | no hay sesión | guard |
| `FORBIDDEN` | 403 | sesión válida sin permiso (`MM012`, `42501`) | guard / RLS |
| `NOT_FOUND` | 404 | la fila no existe **o pertenece a otra organización/cliente** (RLS devuelve 0 filas) | consulta |
| `INVALID_TRANSITION` | 409 | `MM001` | trigger de estados |
| `PRECONDITION_FAILED` | 409 | `MM002`, `MM004`, `MM005`, `MM009` | triggers/funciones |
| `CONFLICT` | 409 | `23505` (duplicado), `MM003`, `MM006`, `MM010`, `MM011` | restricciones |
| `RATE_LIMITED` | 429 | `MM008` / `hit_rate_limit` = false | paso 68 |
| `INTERNAL` | 500 | cualquier otro error (se registra con `requestId`, nunca se filtra el detalle) | — |

  La traducción SQLSTATE → `code` vive en `src/lib/result.ts` (`toResultError`, paso 11) y es la única.
- **Validación:** zod 4; esquemas en `src/lib/validation/<dominio>.ts`, compartidos por formulario y acción.
- **Paginación:** offset con `?page=` (desde 1) y `?pageSize=` (por defecto 25, máximo 100) en listas.
- **Idempotencia:** `expenses.client_request_id` (uuid generado en el navegador; reenvío = misma fila por la
  restricción única); cron idempotente por diseño (`on conflict do nothing`, actualizaciones por estado).
- **Rate limits** (paso 68, `public.hit_rate_limit` vía `src/lib/rate-limit.ts`): login 10 intentos/minuto por
  IP + correo, respuesta 429 `RATE_LIMITED`. Recuperación de contraseña e invitaciones quedan cubiertas por los
  límites de envío de correo de Supabase Auth (`"auth"` → `"rate_limit"` en `supabase/config.jsonc` en local; ajustes
  del proyecto en staging/producción, §20.1); la importación exige `imports.run` y ≤ 2000 filas por archivo. El
  helper `checkRateLimit` queda listo para extender límites propios a otras acciones (§20.4).

### Routes

| Method | Path | Description | Auth | Rate limit |
|---|---|---|---|---|
| GET | `/api/health` | `{ ok: true, service: "mmi" }` con 200; no toca la base | público | — |
| GET | `/api/cron/daily` | Preventivos sugeridos + vencimiento de cotizaciones + reintento de correos pendientes | `Authorization: Bearer $CRON_SECRET` | — |
| GET | `/api/v1/imports/[entity]?template=xlsx\|csv` | Plantilla descargable (`entity` ∈ clients, sites, contacts, equipment) | `imports.run` | — |
| POST | `/api/v1/imports/[entity]` | multipart `file` + `mode=validate\|import`; reporte fila por fila | `imports.run` | — (≤ 5 MB, ≤ 2000 filas) |
| POST | `/api/v1/orders/[id]/report` | Genera el PDF del informe (borrador o final) y lo guarda inmutable | asignado o `orders.view_all` | — |
| GET | `/api/v1/orders/[id]/report` | Redirige (302) a una URL firmada de 5 min del último PDF | `reports.view_all`, asignado o P3 | — |
| GET | `/api/v1/quotes/[id]/pdf` | Genera (si falta) y redirige a la URL firmada del PDF de la cotización | `quotes.create` o P3 con `portal.quotes` | — |
| GET | `/api/v1/exports/[view]?format=csv\|xlsx` | Exporta una vista `analytics_*` | `analytics.export` | — |
| GET | `/api/v1/exports/expenses?format=csv\|xlsx&from=&to=` | Exporta viáticos | `expenses.export` | — |
| GET | `/auth/confirm?token_hash=&type=&next=` | Verifica OTP (invite, recovery) y redirige a `next` del mismo origen | público | — |
| POST | `/auth/signout` | Cierra sesión y redirige a `/login` (303) | usuario | — |

### Critical endpoints — full detail

**1. `create_work_order` (server action `createWorkOrder` → RPC `public.create_work_order`)**
- Entrada (zod `createWorkOrderSchema`): `kind` ∈ preventive|corrective; `clientId`, `siteId` uuid; `priority`;
  `reason` (obligatorio y ≥ 5 caracteres si correctivo); `scheduledAt` ISO opcional (obligatorio si preventivo);
  `equipmentIds` uuid[] 1..20 sin duplicados; `templateByEquipment` record uuid→uuid; `assignments`
  `[{ userId, isLead }]` con como máximo un líder; `faultReportId` opcional.
- Éxito: `{ ok: true, data: { id, number } }`, `number` con forma `OT-AAAA-NNNNNN`.
- Errores: 422 entrada inválida; 403 sin `orders.create`/`corrective.create`; 409 `PRECONDITION_FAILED` si no
  hay procedimiento de seguridad usable (`MM004`); 409 `CONFLICT` si un equipo es de otra sede (`MM006`).
- Efectos: 1 fila en `work_orders`, N en `work_order_equipment`, snapshot de checklist y seguridad,
  asignaciones, 1 fila de auditoría por fila insertada.

**2. Transición de estado (server action `transitionOrder` → `update work_orders set status`)**
- Entrada: `orderId`, `to` (enum de estados), `cancelReason` (obligatorio si `to = cancelled`).
- Éxito: `{ ok: true, data: { status } }`.
- Errores: 404 si la orden no es visible; 409 `INVALID_TRANSITION` (`MM001`); 409 `PRECONDITION_FAILED`
  (`MM002`: seguridad crítica pendiente, pasos/fotos obligatorios pendientes, aprobación faltante); 403 (`MM012`).
- Efectos: fila en `work_order_status_history`; al pasar a `pending_acceptance` se genera el PDF borrador y se
  encolan correos `work_ready` a contactos con `receives_reports`.

**3. Recepción (server actions `submitRemoteReception` / `submitOnsiteReception`)**
- Entrada: `orderId`, `decision` ∈ accepted|accepted_with_notes|rejected, `comment` (obligatorio salvo
  `accepted`), `signaturePath` (subida previa a `signatures/{org}/{order}/…`), `requestNextPreventive` (solo
  remota), `signerName` (solo en sitio).
- Éxito: `{ ok: true, data: { status: "accepted" | "rejected" } }`.
- Errores: 404 orden de otro cliente; 403 sin `work.accept` (remota) o no líder (en sitio); 409 si la orden no
  está en `pending_acceptance`.
- Efectos: fila `work_receptions`; transición; si aceptada, PDF final versión siguiente en `work_order_reports`
  y correo con el informe final.

**4. Importación (`POST /api/v1/imports/[entity]`)**
- Entrada: multipart `file` (.xlsx o .csv, ≤ 5 MB, ≤ 2000 filas), `mode`.
- `mode=validate`: `{ ok: true, data: { valid: n, errors: [{ row, column, message }] } }` sin escribir nada.
- `mode=import`: si hay errores de validación responde 422 con el mismo reporte y escribe 0 filas; si no,
  llama `import_rows` una sola vez (transacción) y responde `{ ok: true, data: { inserted: n } }`.
- Errores: 401, 403 (`imports.run`), 422 (archivo no soportado, encabezados que no coinciden con la plantilla,
  filas inválidas), 409 (`23505` id duplicado; `23503` referencia no resuelta, p. ej. cliente inexistente).

**5. Cron diario (`GET /api/cron/daily`)**
- Sin `Authorization: Bearer <CRON_SECRET>` exacto → 401 `UNAUTHENTICATED`, sin efectos.
- Con él: llama `compute_preventive_suggestions(hoy CR)` y (desde el paso 57) `expire_quotes(hoy CR)` con el
  cliente admin, reintenta notificaciones `email` en `pending`/`failed` con `delivery_attempts < 3`, y
  responde `{ ok: true, data: { suggestions: n, expiredQuotes: m, emailsSent: k } }`. Dos ejecuciones el mismo
  día no duplican sugerencias.

---

## 6. Frontend Architecture

### Routes

| Route | Page | Data source | Auth |
|---|---|---|---|
| `/` | Redirección | — (`redirect('/login')`; con sesión → `/dashboard` o `/portal`) | público |
| `/login`, `/forgot-password`, `/reset-password`, `/accept-invite` | Acceso | server actions | público / sesión de invitación |
| `/dashboard` | Panel de jefatura/líder | consultas server a vistas `analytics_*` | interno |
| `/clients`, `/clients/[id]` | Clientes, sedes, contactos | server query | `clients.view` |
| `/equipment`, `/equipment/[id]`, `/equipment/[id]/history`, `/equipment/[id]/components` | Equipos, placa, historial, vida útil | server query | `equipment.view` |
| `/imports` | Importación Excel/CSV | handler `/api/v1/imports` | `imports.run` |
| `/catalog/equipment-types`, `/catalog/control-points`, `/catalog/templates[/id]`, `/catalog/safety[/id]`, `/catalog/components` | Catálogos y plantillas | server query | `templates.edit` |
| `/orders`, `/orders/new`, `/orders/[id]`, `/orders/[id]/costs` | Órdenes | server query | `orders.view_all` / asignado; costos: `costs.view` |
| `/calendar` | Calendario de órdenes | server query | `orders.view_all` |
| `/preventive` | Preventivos sugeridos | server query | `orders.create` |
| `/tech`, `/tech/orders/[id]`, `/tech/orders/[id]/sign`, `/tech/expenses` | App del técnico (wizard) | server query + react-query en el wizard | `orders.execute` |
| `/quotes`, `/quotes/new`, `/quotes/[id]`, `/parts`, `/billing` | Comercial | server query | `quotes.create` / `templates.edit` / `costs.view` |
| `/expenses/review` | Revisión de viáticos | server query | `expenses.approve` |
| `/complaints`, `/complaints/[id]` | Reclamos | server query | `complaints.manage` |
| `/settings/organization`, `/settings/users`, `/settings/roles` | Configuración | server query | `org.settings` / `preventive.settings`, `users.manage`, `roles.manage` |
| `/platform/organizations` | Alta de organizaciones | server query | `is_platform_admin` |
| `/portal`, `/portal/faults/new`, `/portal/quotes/[id]`, `/portal/receptions/[id]`, `/portal/orders/[id]/rate` | Portal del cliente | server query | usuario `client` con `portal.view` |

### Rendering strategy
- `cacheComponents: false` en `next.config.ts` (§19.6): toda página autenticada es dinámica (lee cookies) y se
  renderiza en el servidor por solicitud; no se usa `"use cache"` en v1. Razón: los datos dependen del usuario
  y de RLS; cachearlos arriesga mezclar organizaciones.
- `/login` y `/manifest.webmanifest` son estáticos.
- Route Handlers que generan PDF/XLSX declaran `export const runtime = "nodejs"` y `export const dynamic = "force-dynamic"`.
- `src/proxy.ts` (Next 16, runtime Node por defecto, sin exportar `runtime`) refresca la sesión de Supabase y
  redirige anónimos; **no** es el único control: cada layout protegido, server action y handler verifica
  sesión y permiso (las server actions son POST a la ruta de la página y el proxy no las cubre por sí solo).

### Component hierarchy
```
(app)/layout.tsx [server: requireInternal()]
├─ Sidebar [server] (≥ 1024 px) · BottomNav [client: pathname activo] (< 1024 px)
├─ Topbar [server] → OrgSwitcher [client] · NotificationBell [client: Realtime] · ThemeToggle [client]
└─ children

tech/orders/[id]/page.tsx [server: carga snapshot + resultados vía RLS]
└─ TechWizard [client: react-query + idb-keyval]
   ├─ SafetyChecklist [client] → server action recordSafetyResult · StopWorkDialog
   ├─ EquipmentChecklist (por equipo) → ChecklistStep [client: validación de rango en vivo]
   ├─ PhotoCapture [client: compress → URL firmada de subida → registerPhoto]
   ├─ ActivitiesStep / PartsStep / NotesStep
   └─ CloseStep → transitionOrder('completed') → SignaturePad / envío a recepción remota

(portal)/layout.tsx [server: requireClient()]
└─ portal/page.tsx [server: equipos del cliente, cotizaciones por aprobar, trabajos por recibir]
```

### State management
- Estado de servidor: Server Components leen con el cliente Supabase de sesión; tras una mutación la acción
  llama `revalidatePath` de la ruta afectada.
- `@tanstack/react-query` solo dentro de `TechWizard` (resultados por paso, reintentos, estado de envío).
- Formularios: react-hook-form + `zodResolver` con el mismo esquema que valida la acción.
- Borrador local: `idb-keyval` guarda respuestas no enviadas por orden (`draft:<orderId>`) y la cola de fotos
  fallidas (`photo-queue`); al recuperar conexión reintenta. No es modo offline: sin red no se cierra la orden.
- Nada de stores globales. La organización activa vive en la cookie `mmi_org` (validada contra las membresías).
- **Textos (i18n):** los textos compartidos (shell, navegación, auth, botones comunes, errores) viven en
  `messages/catalog.json` con forma `{ "es": {…}, "en": {…} }` y se leen con next-intl (`useTranslations` /
  `getTranslations`). Los textos propios de una funcionalidad viven **junto a ella**, en el mismo archivo de
  página o componente: `const copy = defineCopy({ es: {…}, en: {…} })` (helper de `src/i18n/locale.ts`, paso 2,
  cuyo tipo obliga a que `en` tenga exactamente las claves de `es`, así `pnpm typecheck` es el gate de paridad) y
  se eligen con `copy[await getLocale()]` (server) o `copy[useLocale()]` (client). Correos y PDF usan el
  `locale` del destinatario. Nunca texto visible escrito directo en JSX fuera de `copy` o del catálogo.

### Loading, empty, and error states
- Cada lista: `loading.tsx` con `Skeleton` de shadcn; estado vacío con eyebrow + titular corto con punto + texto
  muted + acción primaria si el usuario tiene permiso; error con `error.tsx` del segmento y botón "Reintentar".
- Formularios: errores de campo bajo el input (texto, no solo color) y `toast` de sonner para errores globales.
- Red: el wizard muestra un aviso persistente "Sin conexión. Sus respuestas se guardan en este dispositivo y se
  enviarán al recuperar la señal." cuando `navigator.onLine` es false o una petición falla por red.

---

## 7. Design System

Marca MDI aplicada a MMI. Fuente de verdad en código: `src/app/globals.css` (`@theme`) y
`src/lib/design/tokens.ts` (paso 4). La prueba `tests/unit/tokens-contrast.test.ts` calcula los contrastes
con la fórmula WCAG a partir de esos mismos hex.

### Colors
| Token | Light | Dark | Uso |
|---|---|---|---|
| `--primary` | `#0E2C4F` (Navy 900) | `#3DBFA0` (Teal 500) | botones primarios, títulos, sidebar (claro) |
| `--primary-fg` | `#FFFFFF` | `#0A1F36` | texto sobre primario |
| `--accent` | `#1F9E7E` (Teal 600) | `#3DBFA0` | estados activos, "INTELLIGENCE", bordes de foco, iconos (no texto pequeño) |
| `--cta` | `#157A60` (Teal 700) | `#3DBFA0` | botón CTA principal con texto blanco (Teal 600 no alcanza AA con texto normal) |
| `--link` | `#1A4576` (Navy 800) | `#3DBFA0` | enlaces, hover de primario |
| `--background` | `#FAFAF7` | `#0A1F36` (Navy 950) | página |
| `--surface` | `#FFFFFF` | `#10263F` | tarjetas, paneles, modales |
| `--border` | `#E5E3DE` | `#1A4576` | divisores, inputs |
| `--fg` | `#0E2C4F` | `#FAFAF7` | texto |
| `--fg-muted` | `#5C6478` | `#8691A3` | texto secundario, eyebrows |
| `--fg-subtle` | `#8691A3` | `#5C6478` | solo texto ≥ 18.66 px bold / placeholders decorativos (no alcanza 4.5:1 en claro) |
| `--destructive` | `#B5473A` | `#E07A6E` | peligro, fuera de rango, vencido |
| `--warning` | `#B7791F` | `#E0A74F` | iconos/bordes de advertencia (semáforo amarillo, GPS inexacto) |
| `--warning-fg` | `#8C5A14` | `#E0A74F` | texto de advertencia (derivado más oscuro para AA en claro) |
| `--success` | `#1F9E7E` | `#3DBFA0` | iconos de confirmación |
| `--success-fg` | `#157A60` | `#3DBFA0` | texto de confirmación |
| `--info` | `#1A4576` | `#8691A3` | información |
| Sidebar profundo | `#0E2C4F` | `#0A1F36` | fondo de sidebar; logo `simbolo-blanco.png` |

`#E07A6E`, `#E0A74F` y `#8C5A14` son extensiones funcionales derivadas (no de marca) porque los semánticos
del brief no alcanzan AA en esos fondos.

**Contraste (calculado con la fórmula WCAG 2.2 y verificado por la prueba del paso 4):** `#0E2C4F` sobre
`#FAFAF7` ≈ 13.5:1; `#FFFFFF` sobre `#157A60` ≈ 5.3:1 (por eso el CTA usa Teal 700); `#5C6478` sobre `#FAFAF7` ≈ 5.7:1.
Pares que **no** alcanzan 4.5:1 y por eso no se usan para texto normal: `#FFFFFF` sobre `#1F9E7E` (≈ 3.4:1),
`#8691A3` sobre `#FAFAF7` (≈ 3.0:1), `#B7791F` sobre `#FFFFFF` (≈ 3.6:1). La prueba exige ≥ 4.5 para pares de
texto y ≥ 3.0 para pares de componente (bordes de foco, iconos).

Gráficos (orden de series): `#0E2C4F` → `#1F9E7E` → `#1A4576` → `#3DBFA0` → `#157A60` → `#5C6478` → `#8691A3`.
Proporción 60 % neutros / 30 % navy / 10 % teal.

### Typography
| Rol | Familia | Tamaño / interlineado | Peso | Tracking |
|---|---|---|---|---|
| Display | Manrope | 40 px móvil / 64 px escritorio, 1.05 | 800 | −0.035em |
| Headline | Manrope | 24 px móvil / 32 px escritorio, 1.2 | 700 | −0.025em |
| Título de tarjeta | Manrope | 18 px / 1.4 | 700 | −0.01em |
| Eyebrow | Manrope | 12 px / 1.4, MAYÚSCULAS, color `--fg-muted` | 600 | 0.24em |
| Body | Manrope | 16 px / 1.6 | 400 | 0 |
| Botón | Manrope | 15 px / 1 | 600 | 0.01em |
| Datos técnicos | Manrope con `font-variant-numeric: tabular-nums` | 16 px | 500 | 0 |
| Mono (solo códigos) | `ui-monospace, SFMono-Regular, Menlo, monospace` | 14 px | 400 | 0 |

**Carga de fuente:** `next/font/local` con `src: "./fonts/Manrope.ttf"` (fuente variable 200–800, OFL en
`src/app/fonts/OFL.txt`), `weight: "200 800"`, `display: "swap"`, variable CSS `--font-manrope`, fallback
`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Autoalojada; sin CDN.

Wordmark: "MY MAINTENANCE" (800, `#0E2C4F`, tracking −0.01em) sobre "INTELLIGENCE" (600, `#1F9E7E` sobre claro /
`#3DBFA0` sobre oscuro, tracking 0.34em), texto vivo. Lockup horizontal en sidebar/topbar, vertical en
login. Logo `public/brand/simbolo.png` (claro) y `simbolo-blanco.png` (oscuro), tamaño mínimo 24 px, nunca
recoloreado ni deformado. Tagline en login: "Del mantenimiento a la decisión." / "From maintenance to decision."

### Spacing, radius, elevation
- Espaciado: base 4 px — 4, 8, 12, 16, 24, 32, 48, 64. Sin valores arbitrarios.
- Radio: `0.5rem` (8 px) botones, inputs y tarjetas; `9999px` avatares y badges.
- Sombras: nivel 0 = solo borde `1px solid var(--border)`; nivel 1 (popover/dropdown) `0 4px 12px rgba(14, 44, 79, 0.08)`; nivel 2 (modal) `0 12px 32px rgba(14, 44, 79, 0.12)`.
- Ancho máximo de contenido: 1200 px · Breakpoints Tailwind: `sm` 640, `md` 768, `lg` 1024 (cambia bottom-nav → sidebar), `xl` 1280.
- Objetivos táctiles ≥ 44 × 44 px en toda la app del técnico y la navegación móvil.

### Motion
150 ms `cubic-bezier(0.2, 0, 0, 1)` para hover/foco; 200 ms para abrir/cerrar sheets y diálogos; solo
`transform` y `opacity`. Con `prefers-reduced-motion: reduce`, duraciones a 0 ms (regla global en `globals.css`).

### Component style
Sobrio y técnico: mucho espacio en blanco, pocos elementos por pantalla, bordes finos `#E5E3DE` y casi sin
sombras. Patrón de sección: eyebrow → titular corto que termina en punto → texto de apoyo muted. Alto contraste
pensado para uso a pleno sol. Voz: español profesional costarricense, trato de **usted**, frases cortas, sin
emojis. Un componente nuevo encaja si usa solo tokens, Manrope y radio 0.5rem, y no introduce color fuera de la paleta.

---

## 8. Authentication & Authorization

### Provider and rationale
Supabase Auth (email + contraseña). Es el único proveedor de identidad (fila "Lean SaaS"): `auth.uid()` está
disponible dentro de cada política RLS, y por eso la autorización vive en la base de datos y cubre también las
llamadas directas con el JWT del usuario.

### Flows
- **Alta de organización:** el superadmin crea la organización en `/platform/organizations` (nombre, slug, datos
  fiscales, remitente de correo) e invita a su primer administrador. No hay registro público.
- **Invitación:** un usuario con `users.manage` invita por correo eligiendo roles (y `client_id` si son roles de
  cliente). El servidor genera un token aleatorio de 32 bytes (base64url), guarda su SHA-256 en `invitations` y
  llama `auth.admin.inviteUserByEmail(email, { redirectTo: <SITE_URL>/accept-invite?token=<token> })`. La plantilla
  de correo de invitación (`supabase/templates/invite.html`, paso 15) enlaza a
  `/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next={{ .RedirectTo }}`. `/auth/confirm` verifica el OTP
  (crea sesión) y redirige a `/accept-invite?token=…`, donde el usuario define su contraseña
  (`auth.updateUser`) y la página llama `rpc('accept_invitation', { p_token })`. Fallos: token usado, vencido o de
  otro correo → `MM007` → "Esta invitación ya no es válida. Pida una nueva a su administrador." Usuario ya existente
  en Auth: el servidor no llama `inviteUserByEmail`, envía por Resend un correo con el enlace directo a
  `/accept-invite?token=…` y el usuario entra con su contraseña actual.
- **Inicio de sesión:** `/login` → server action `signIn` (zod, rate limit desde el paso 68) →
  `signInWithPassword`. Éxito: usuario interno → `next` (si es ruta interna) o `/dashboard`; usuario cliente →
  `/portal`. Error: mensaje genérico "Correo o contraseña incorrectos." (no revela si el correo existe).
- **Recuperación:** `/forgot-password` siempre responde "Si el correo existe, le enviamos un enlace." y llama
  `resetPasswordForEmail(email, { redirectTo: <SITE_URL>/auth/confirm?next=/reset-password })`. `/auth/confirm`
  acepta tanto `code` (PKCE) como `token_hash` + `type=recovery`, crea la sesión y redirige a `/reset-password`;
  enlace inválido → `/forgot-password?error=link_invalid` (paso 14).
- **Expiración de sesión:** el proxy refresca el token; si el refresh falla, la siguiente navegación protegida
  redirige a `/login?next=<ruta>`.
- **Cierre de sesión:** `POST /auth/signout` → `signOut()` → 303 a `/login`.
- **Borrado de cuenta:** fuera de alcance de la UI en v1; un administrador desactiva la membresía
  (`status = 'suspended'`), lo que anula todos sus permisos en la siguiente consulta.
- **Consentimiento GPS (Ley 8968):** el primer ingreso de un usuario interno a `/tech` muestra el aviso de
  privacidad; aceptar escribe `profiles.gps_consent_at`. Sin consentimiento, las fotos se guardan con
  `gps_status = 'denied'` (y la política `required` las rechaza con el mensaje correspondiente).

### Route protection
| Superficie | Regla | Dónde se aplica |
|---|---|---|
| Todo excepto `/login`, `/forgot-password`, `/reset-password`, `/accept-invite`, `/auth/*`, `/api/health`, `/api/cron/*`, `/manifest.webmanifest`, `/sw.js`, `/brand/*`, estáticos | sesión válida; si no, 307 a `/login?next=` | `src/proxy.ts` (matcher) |
| `(app)/*` | usuario `internal` con membresía activa; cliente → `/portal` | `src/app/(app)/layout.tsx` → `requireInternal()` |
| `(portal)/*` | usuario `client` con `portal.view` | `src/app/(portal)/layout.tsx` → `requireClient()` |
| Cada página con permiso propio | `requirePermission(code)` → `notFound()` si falta | la página (server) |
| Cada server action | sesión + `has_permission` antes de escribir; RLS como segunda barrera | `src/server/**` |
| `/api/v1/*` | sesión + permiso; 401/403 en el envoltorio JSON | cada `route.ts` |
| `/api/cron/daily` | `Authorization: Bearer $CRON_SECRET` | `src/app/api/cron/daily/route.ts` |
| `/platform/*` | `is_platform_admin()` | página + política de `organizations` |

**Regla:** la autorización se verifica en el servidor en cada solicitud. Los guards del cliente son cosméticos;
un botón oculto no es un permiso.

### Roles and permissions
| Rol (system_key) | Puede | No puede |
|---|---|---|
| Administrador / Jefatura (`admin`) | Todo el catálogo interno, incluidos `costs.view`, `users.manage`, `roles.manage`, `safety.approve` | Ver datos de otra organización; cambiar su remitente de correo (solo el superadmin) |
| Líder de mantenimiento (`leader`) | Clientes, equipos, plantillas, órdenes (crear, asignar, ejecutar, ver todas), correctivos, cotizaciones, gestionar fallas, aprobar gastos, días de preventivos, informes | Ver costos (salvo que la jefatura le agregue `costs.view`), aprobar procedimientos de seguridad, gestionar usuarios/roles |
| Control de cuadrillas y cotizaciones (`control`) | Ver clientes/equipos/órdenes, asignar y programar, crear y enviar cotizaciones | Costos, gastos, plantillas, usuarios |
| Técnico (`technician`) | Sus órdenes asignadas (seguridad, checklist, fotos, repuestos, actividades, cierre), sus viáticos | Ver órdenes no asignadas, costos, reclamos, calificaciones, otros técnicos' viáticos |
| Jefe del cliente (`client_manager`) | Portal de su cliente, cotizaciones (ver/aprobar), reportar fallas, calificar, reclamar | Dar el recibido (salvo que se le agregue `work.accept`), ver costos, ver otros clientes |
| Responsable designado (`client_responsible`) | Portal de su cliente, dar el recibido, reportar fallas, calificar, reclamar | Aprobar cotizaciones, ver costos, ver otros clientes |

Los permisos de cada rol son editables por la jefatura (`roles.manage`) dentro de su alcance (un rol de cliente
solo acepta permisos `client`). `docs/ROLE_MATRIX.md` (paso 17) es la versión navegable de esta tabla.

### Sessions
JWT de Supabase Auth en cookies gestionadas por `@supabase/ssr` (`HttpOnly` lo decide la librería para el
refresh; `Secure` en producción, `SameSite=Lax`). Access token de 1 h (por defecto de Supabase), refresco
automático en el proxy. CSRF: las server actions de Next verifican el encabezado `Origin` contra el host; los
Route Handlers de escritura (`POST /api/v1/*`, `/auth/signout`) comparan el host de `Origin` con el encabezado
`Host` de la solicitud (mismo origen; así funciona igual en `:3000`, en `:3100` de las pruebas y en Vercel) y
responden 403 si no coincide o si falta `Origin`. En el servidor se usa `supabase.auth.getUser()` (valida el token contra Auth),
nunca `getSession()` para decisiones de autorización.

### Multi-tenancy / row-level isolation
Mecanismo: **RLS en cada tabla** con los patrones P1–P4 (§4.1) sobre funciones `stable security definer`
(`auth_org_ids`, `auth_orgs_with`, `auth_client_id`, `auth_assigned_order_ids`), FKs compuestas
`(organization_id, …)` que impiden referencias cruzadas, y Storage con el `organization_id` como primer segmento
de la ruta. La organización activa en la UI (`mmi_org`) solo filtra la vista; aunque se manipule la cookie, RLS
devuelve 0 filas fuera de las membresías. Se prueba en cada paso de datos con pgTAP (usuario de la org B, usuario
del cliente 2, técnico no asignado) y al final con la matriz completa del paso 67.

---

## 9. BUILD ORDER

**Esta es la sección para la que existe el blueprint.** Un builder que sigue la §9 exactamente y se
detiene cuando cada gate está en verde entrega el proyecto.

### The rules of a step

1. **Una sesión por paso.** Máximo **5 archivos** y **2–6 criterios de aceptación** por paso (al menos un
   camino feliz y un caso de falla). Si un paso parece necesitar más, es un defecto del blueprint: deténgase y repórtelo.
2. **Cada paso tiene los cuatro campos:** `Do`, `Done when`, `Verify`, `Checkpoint`. El Checkpoint es
   `git add -A && git commit -m "step N: <slug>"` seguido de `git tag step-NN-<slug>`.
3. **"Done when" es observable y decidible por una máquina**, en forma EARS: `WHEN <disparador> THE SYSTEM SHALL <respuesta observable>`.
4. **Prohibido "se ve bien"**, "funciona", "está implementado".
5. **`Verify` es shell literal** y su código de salida decide; el comentario solo documenta.
6. **Un paso no está terminado hasta que su Verify pasa** y los Verify de los pasos anteriores siguen pasando.
7. **Rollback:** si un paso sale mal, `git reset --hard <tag del paso anterior>` y reintentar; nunca depurar hacia adelante.
8. **Nunca saltar.** Si el paso N está bloqueado, deténgase y reporte; no empiece N+1.
9. **Ningún paso introduce un requisito que rompa el Verify de un paso anterior.** La validación de env es
   perezosa por grupo (`src/lib/env.ts`, paso 11): una variable solo se exige cuando se ejecuta el código del
   paso que la consume (columna "Required by step" de §10). Las reglas de lint/TS están completas desde el Bootstrap.
10. **No se afirma ningún número derivado.** Los gates afirman propiedades (`exit 0`, "toda tabla de §4 existe",
    "0 filas para el usuario de la org B"), no conteos.
11. **Todo Verify sale con 0 cuando el paso es correcto.** Un código esperado distinto de 0 se envuelve:
    `rc=0; cmd || rc=$?; test "$rc" -eq N`. No hay `!` ni `test $? -ne 0` en ningún gate. La variable es `rc`,
    nunca `status`, `path`, `pipestatus`, `argv`, `options` ni `commands`: zsh las reserva (`status` es de solo
    lectura) y el gate moriría con `read-only variable` en la shell por defecto de macOS.
12. **Cada verificación es posible en su medio:** RLS se prueba en Postgres (pgTAP), la UI con Playwright, la
    lógica pura con Vitest, los tipos con `tsc`.
13. **El punto de entrada se ejecuta en el paso que lo crea:** el paso 1 construye la app, la arranca con
    `next start` y comprueba status HTTP con `pnpm smoke` (`scripts/smoke.mjs`, §19.6).
14. **Ningún Verify depende de su propio Checkpoint:** ningún Verify consulta `git status`, `git ls-files` ni
    tags del propio paso. Las verificaciones de archivos rastreados viven en §20.1.
15. **No hay artefactos byte-exactos** (golden files): los gates comparan propiedades (encabezados de CSV,
    `%PDF-` al inicio, filas devueltas), ver §19.6.
16. **Cada gate falla por la razón que dice:** los códigos esperados se afirman exactamente.

**Antes de cada Verify:** ejecute `pnpm format` (Biome con `--write`) para que el formato del código nuevo
coincida con `biome.json`. **Pasos con base de datos** (desde el paso 9) requieren Docker o OrbStack:
`pnpm db:reset` y `pnpm db:test` comprueban Docker con un mensaje claro, arrancan Supabase local si no está
corriendo y escriben `.env.local` (scripts de §19.6). Las migraciones se crean con
`pnpm exec supabase migration new <nombre>`; tras cada migración, `pnpm db:types`.

### One step, one unit — the counting rule

> **Un paso de la §9 = una tarea de `tasks.json` = un bloque de tarea en un archivo de épica.**

Este blueprint tiene **72 pasos** en **9 épicas**. El rango de la plantilla (10–18 pasos) se excede a
propósito: el alcance aprobado por el dueño (9 hitos, multiempresa, portal, comercial, analítica) no cabe en
18 pasos de una sesión sin violar la regla de 5 archivos / 6 criterios; se priorizó el tamaño de paso
(la causa real de fallas en builds autónomos) sobre el conteo total. Cada épica tiene entre 5 y 9 pasos:

| Épica | Archivo | Pasos | Cantidad |
|---|---|---|---|
| 1 Base | `epics/01-base.md` | 1–8 | 8 |
| 2 Seguridad de datos | `epics/02-data-security.md` | 9–17 | 9 |
| 3 Clientes y equipos | `epics/03-clients-equipment.md` | 18–26 | 9 |
| 4 Catálogos y plantillas | `epics/04-catalogs-templates.md` | 27–32 | 6 |
| 5 Órdenes | `epics/05-work-orders.md` | 33–41 | 9 |
| 6 App del técnico | `epics/06-technician-app.md` | 42–50 | 9 |
| 7 Comercial | `epics/07-commercial.md` | 51–57 | 7 |
| 8 Ampliaciones | `epics/08-extensions.md` | 58–63 | 6 |
| 9 Analítica y puesta en marcha | `epics/09-analytics-launch.md` | 64–72 | 9 |

### Step map

| # | Step | Depends on | Touches | Gate |
|---|---|---|---|---|
| 1 | Health endpoint y smoke del build | — | `src/app/api/health/route.ts`, `src/app/page.tsx`, `tests/unit/health.test.ts` | `pnpm smoke /api/health=200 /=307` |
| 2 | i18n es/en sin prefijo | 1 | `src/i18n/request.ts`, `src/i18n/locale.ts`, `messages/catalog.json`, `next.config.ts`, `tests/unit/messages-parity.test.ts` | `pnpm test tests/unit/messages-parity.test.ts` |
| 3 | Layout raíz: Manrope, tema, i18n | 2 | `src/app/layout.tsx`, `src/components/providers/theme-provider.tsx`, `src/components/shell/theme-toggle.tsx`, `tests/unit/theme-toggle.test.tsx` | `pnpm test tests/unit/theme-toggle.test.tsx` |
| 4 | Tokens de diseño y contraste | 3 | `src/app/globals.css`, `src/lib/design/tokens.ts`, `tests/unit/tokens-contrast.test.ts` | `pnpm test tests/unit/tokens-contrast.test.ts` |
| 5 | Marca y pantalla de login (visual) | 4 | `src/components/brand/wordmark.tsx`, `src/components/brand/logo.tsx`, `src/app/(auth)/login/page.tsx`, `tests/unit/wordmark.test.tsx`, `tests/e2e/login-visual.spec.ts` | `pnpm test:e2e tests/e2e/login-visual.spec.ts` |
| 6 | App shell: sidebar y bottom-nav | 5 | `src/app/(app)/layout.tsx`, `src/components/shell/sidebar.tsx`, `src/components/shell/bottom-nav.tsx`, `src/app/(app)/dashboard/page.tsx`, `tests/e2e/shell.spec.ts` | `pnpm test:e2e tests/e2e/shell.spec.ts` |
| 7 | PWA: manifest y service worker | 6 | `src/app/manifest.ts`, `public/sw.js`, `src/components/pwa/sw-register.tsx`, `src/app/layout.tsx`, `tests/e2e/pwa.spec.ts` | `pnpm test:e2e tests/e2e/pwa.spec.ts` |
| 8 | CI y registro de decisiones | 7 | `.github/workflows/ci.yml`, `tests/unit/ci-config.test.ts`, `docs/DECISIONS.md` | `pnpm test tests/unit/ci-config.test.ts` |
| 9 | Fundación de datos y auditoría | 8 | migración `foundation`, `supabase/seed.sql`, `supabase/tests/database/01_foundation.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 10 | Permisos, roles y has_permission | 9 | migración `permissions_roles`, `supabase/seed.sql`, `supabase/tests/database/02_permissions.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 11 | Clientes Supabase, env y Result | 10 | `src/lib/env.ts`, `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/result.ts`, `tests/unit/env-result.test.ts` | `pnpm test tests/unit/env-result.test.ts` |
| 12 | Login, logout y contexto de sesión | 11 | `src/app/(auth)/login/page.tsx`, `src/app/(auth)/login/actions.ts`, `src/app/auth/signout/route.ts`, `src/lib/auth/session.ts`, `tests/e2e/auth-login.spec.ts` | `pnpm test:e2e tests/e2e/auth-login.spec.ts` |
| 13 | Proxy y guards de rutas | 12 | `src/proxy.ts`, `src/app/(app)/layout.tsx`, `src/lib/auth/guards.ts`, `tests/unit/guards.test.ts`, `tests/e2e/route-guard.spec.ts` | `pnpm test:e2e tests/e2e/route-guard.spec.ts` |
| 14 | Recuperación de contraseña | 13 | `src/app/(auth)/forgot-password/page.tsx`, `src/app/(auth)/actions.ts`, `src/app/(auth)/reset-password/page.tsx`, `src/app/auth/confirm/route.ts`, `tests/e2e/auth-recovery.spec.ts` | `pnpm test:e2e tests/e2e/auth-recovery.spec.ts` |
| 15 | Invitaciones: esquema y plantilla | 14 | migración `invitations`, `supabase/tests/database/03_invitations.test.sql`, `src/lib/supabase/database.types.ts`, `supabase/templates/invite.html`, `supabase/config.jsonc` | `pnpm db:test` |
| 16 | Flujo de invitación y usuarios | 15 | `src/lib/supabase/admin.ts`, `src/server/users/invite.ts`, `src/app/(auth)/accept-invite/page.tsx`, `src/app/(app)/settings/users/page.tsx`, `tests/e2e/invite.spec.ts` | `pnpm test:e2e tests/e2e/invite.spec.ts` |
| 17 | Gestión de roles y permisos | 16 | `src/app/(app)/settings/roles/page.tsx`, `src/server/roles/actions.ts`, `src/components/settings/role-permissions-form.tsx`, `tests/e2e/roles.spec.ts`, `docs/ROLE_MATRIX.md` | `pnpm test:e2e tests/e2e/roles.spec.ts` |
| 18 | Storage privado | 17 | migración `storage`, `supabase/tests/database/04_storage.test.sql`, `src/lib/storage/paths.ts`, `tests/unit/storage-paths.test.ts` | `pnpm db:test` |
| 19 | Alta de organizaciones y configuración | 18 | `src/app/(app)/platform/organizations/page.tsx`, `src/app/(app)/settings/organization/page.tsx`, `src/server/platform/actions.ts`, `src/lib/validation/organizations.ts`, `tests/e2e/platform-orgs.spec.ts` | `pnpm test:e2e tests/e2e/platform-orgs.spec.ts` |
| 20 | Clientes, sedes, contactos: esquema | 19 | migración `clients`, `supabase/seed.sql`, `supabase/tests/database/05_clients.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 21 | Clientes: lista, detalle, edición | 20 | `src/app/(app)/clients/page.tsx`, `src/app/(app)/clients/[id]/page.tsx`, `src/server/clients/actions.ts`, `src/lib/validation/clients.ts`, `tests/unit/clients-validation.test.ts` | `pnpm test tests/unit/clients-validation.test.ts` |
| 22 | Sedes y contactos en la UI | 21 | `src/components/clients/site-form.tsx`, `src/components/clients/contact-form.tsx`, `src/server/clients/sites-actions.ts`, `src/lib/validation/sites.ts`, `tests/e2e/clients.spec.ts` | `pnpm test:e2e tests/e2e/clients.spec.ts` |
| 23 | Equipos: esquema | 22 | migración `equipment`, `supabase/seed.sql`, `supabase/tests/database/06_equipment.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 24 | Equipos: UI y datos de placa | 23 | `src/app/(app)/equipment/page.tsx`, `src/app/(app)/equipment/[id]/page.tsx`, `src/server/equipment/actions.ts`, `src/lib/validation/equipment.ts`, `tests/e2e/equipment.spec.ts` | `pnpm test:e2e tests/e2e/equipment.spec.ts` |
| 25 | Importación: lectura y validación | 24 | `src/lib/import/parse.ts`, `src/lib/import/validate.ts`, `src/lib/import/templates.ts`, `tests/unit/import.test.ts`, `tests/fixtures/import/clients.csv` | `pnpm test tests/unit/import.test.ts` |
| 26 | Importación: ejecución transaccional | 25 | `supabase/tests/database/07_import.test.sql`, `src/app/api/v1/imports/[entity]/route.ts`, `src/app/(app)/imports/page.tsx`, `tests/e2e/imports.spec.ts` | `pnpm test:e2e tests/e2e/imports.spec.ts` |
| 27 | Catálogo: tipos y puntos de control | 26 | `src/app/(app)/catalog/equipment-types/page.tsx`, `src/app/(app)/catalog/control-points/page.tsx`, `src/server/catalog/actions.ts`, `src/lib/validation/catalog.ts`, `tests/unit/catalog-validation.test.ts` | `pnpm test tests/unit/catalog-validation.test.ts` |
| 28 | Plantillas de checklist: esquema | 27 | migración `templates`, `supabase/seed.sql`, `supabase/tests/database/08_templates.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 29 | Plantillas de checklist: UI | 28 | `src/app/(app)/catalog/templates/page.tsx`, `src/app/(app)/catalog/templates/[id]/page.tsx`, `src/server/templates/actions.ts`, `src/components/templates/step-editor.tsx`, `tests/e2e/templates.spec.ts` | `pnpm test:e2e tests/e2e/templates.spec.ts` |
| 30 | Procedimientos de seguridad: esquema | 29 | migración `safety`, `supabase/seed.sql`, `supabase/tests/database/09_safety.test.sql`, `src/lib/supabase/database.types.ts`, `docs/SAFETY_GOVERNANCE.md` | `pnpm db:test` |
| 31 | Procedimientos de seguridad: UI | 30 | `src/app/(app)/catalog/safety/page.tsx`, `src/app/(app)/catalog/safety/[id]/page.tsx`, `src/server/safety/actions.ts`, `src/components/safety/example-banner.tsx`, `tests/e2e/safety.spec.ts` | `pnpm test:e2e tests/e2e/safety.spec.ts` |
| 32 | Componentes: esquema y plantillas | 31 | migración `components`, `supabase/tests/database/10_components.test.sql`, `src/lib/supabase/database.types.ts`, `src/app/(app)/catalog/components/page.tsx`, `src/server/components/actions.ts` | `pnpm db:test` |
| 33 | Órdenes: esquema y consecutivo | 32 | migración `work_orders`, `supabase/tests/database/11_work_orders.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 34 | Creación de orden con snapshot | 33 | migración `order_snapshot`, `supabase/tests/database/12_order_snapshot.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 35 | Máquina de estados | 34 | migración `state_machine`, `supabase/tests/database/13_state_machine.test.sql`, `src/lib/supabase/database.types.ts`, `src/lib/orders/state-machine.ts`, `tests/unit/state-machine.test.ts` | `pnpm db:test` |
| 36 | Órdenes: lista y creación multi-equipo | 35 | `src/app/(app)/orders/page.tsx`, `src/app/(app)/orders/new/page.tsx`, `src/server/orders/actions.ts`, `src/lib/validation/orders.ts`, `tests/e2e/orders-create.spec.ts` | `pnpm test:e2e tests/e2e/orders-create.spec.ts` |
| 37 | Detalle, transiciones, historial y calendario | 36 | `src/app/(app)/orders/[id]/page.tsx`, `src/components/orders/transition-actions.tsx`, `src/app/(app)/equipment/[id]/history/page.tsx`, `src/app/(app)/calendar/page.tsx`, `tests/e2e/order-transitions.spec.ts` | `pnpm test:e2e tests/e2e/order-transitions.spec.ts` |
| 38 | Preventivos sugeridos y cron | 37 | migración `preventive_notifications`, `supabase/tests/database/14_preventive.test.sql`, `src/lib/supabase/database.types.ts`, `src/app/api/cron/daily/route.ts`, `tests/unit/cron-route.test.ts` | `pnpm test tests/unit/cron-route.test.ts` |
| 39 | Sugerencias y avisos in-app | 38 | `src/app/(app)/preventive/page.tsx`, `src/server/preventive/actions.ts`, `src/components/notifications/bell.tsx`, `src/app/(app)/layout.tsx`, `tests/e2e/preventive.spec.ts` | `pnpm test:e2e tests/e2e/preventive.spec.ts` |
| 40 | Reportes de falla y correo | 39 | migración `fault_reports`, `supabase/tests/database/15_fault_reports.test.sql`, `src/lib/supabase/database.types.ts`, `src/lib/email/send.ts`, `tests/unit/email-send.test.ts` | `pnpm db:test` |
| 41 | Portal del cliente y fallas | 40 | `src/app/(portal)/layout.tsx`, `src/app/(portal)/portal/page.tsx`, `src/app/(portal)/portal/faults/new/page.tsx`, `src/server/faults/actions.ts`, `tests/e2e/portal-fault.spec.ts` | `pnpm test:e2e tests/e2e/portal-fault.spec.ts` |
| 42 | Wizard del técnico y borrador local | 41 | `src/app/(app)/tech/page.tsx`, `src/app/(app)/tech/orders/[id]/page.tsx`, `src/components/tech/tech-wizard.tsx`, `src/lib/tech/draft.ts`, `tests/unit/draft.test.ts` | `pnpm test tests/unit/draft.test.ts` |
| 43 | Seguridad previa y detener trabajo | 42 | `src/components/tech/safety-checklist.tsx`, `src/components/tech/stop-work-dialog.tsx`, `src/server/tech/safety-actions.ts`, `src/components/tech/tech-wizard.tsx`, `tests/e2e/tech-safety.spec.ts` | `pnpm test:e2e tests/e2e/tech-safety.spec.ts` |
| 44 | Checklist y mediciones | 43 | `src/components/tech/checklist-step.tsx`, `src/lib/tech/range.ts`, `src/server/tech/results-actions.ts`, `tests/unit/range.test.ts`, `src/components/tech/tech-wizard.tsx` | `pnpm test tests/unit/range.test.ts` |
| 45 | Fotos: esquema, política GPS y compresión | 44 | migración `photos`, `supabase/tests/database/16_photos.test.sql`, `src/lib/supabase/database.types.ts`, `src/lib/images/compress.ts`, `tests/unit/compress.test.ts` | `pnpm db:test` |
| 46 | Captura de fotos con GPS | 45 | `src/lib/geo/position.ts`, `src/components/tech/photo-capture.tsx`, `src/server/tech/photo-actions.ts`, `src/components/tech/tech-wizard.tsx`, `tests/e2e/tech-photos.spec.ts` | `pnpm test:e2e tests/e2e/tech-photos.spec.ts` |
| 47 | Actividades, observaciones y cierre | 46 | `src/components/tech/activities-step.tsx`, `src/components/tech/close-step.tsx`, `src/server/tech/close-actions.ts`, `src/components/tech/tech-wizard.tsx`, `tests/e2e/tech-close.spec.ts` | `pnpm test:e2e tests/e2e/tech-close.spec.ts` |
| 48 | Recepciones: esquema y firma | 47 | migración `receptions`, `supabase/tests/database/17_receptions.test.sql`, `src/lib/supabase/database.types.ts`, `src/components/signature/signature-pad.tsx`, `tests/unit/signature-pad.test.tsx` | `pnpm db:test` |
| 49 | Informe PDF de mantenimiento | 48 | `src/lib/pdf/fonts.ts`, `src/lib/pdf/maintenance-report.tsx`, `src/lib/pdf/report-data.ts`, `src/app/api/v1/orders/[id]/report/route.ts`, `tests/unit/report-pdf.test.tsx` | `pnpm test tests/unit/report-pdf.test.tsx` |
| 50 | Recepción del cliente y correos | 49 | `src/app/(portal)/portal/receptions/[id]/page.tsx`, `src/app/(app)/tech/orders/[id]/sign/page.tsx`, `src/server/receptions/actions.ts`, `src/lib/email/templates/notice.tsx`, `tests/e2e/reception.spec.ts` | `pnpm test:e2e tests/e2e/reception.spec.ts` |
| 51 | Repuestos con costo separado | 50 | migración `parts`, `supabase/tests/database/18_parts.test.sql`, `src/lib/supabase/database.types.ts`, `src/app/(app)/parts/page.tsx`, `src/server/parts/actions.ts` | `pnpm db:test` |
| 52 | Repuestos usados en el wizard | 51 | `src/components/tech/parts-step.tsx`, `src/server/tech/parts-actions.ts`, `src/components/tech/tech-wizard.tsx`, `tests/e2e/tech-parts.spec.ts` | `pnpm test:e2e tests/e2e/tech-parts.spec.ts` |
| 53 | Cotizaciones: esquema y aprobación | 52 | migración `quotes`, `supabase/tests/database/19_quotes.test.sql`, `src/lib/supabase/database.types.ts`, `src/lib/money/tax.ts`, `tests/unit/tax.test.ts` | `pnpm db:test` |
| 54 | Cotizaciones: UI y autorización directa | 53 | `src/app/(app)/quotes/page.tsx`, `src/app/(app)/quotes/new/page.tsx`, `src/app/(app)/quotes/[id]/page.tsx`, `src/server/quotes/actions.ts`, `tests/e2e/quotes.spec.ts` | `pnpm test:e2e tests/e2e/quotes.spec.ts` |
| 55 | PDF de cotización y aprobación en el portal | 54 | `src/lib/pdf/quote.tsx`, `src/app/api/v1/quotes/[id]/pdf/route.ts`, `src/app/(portal)/portal/quotes/[id]/page.tsx`, `src/server/quotes/portal-actions.ts`, `tests/e2e/quote-approval.spec.ts` | `pnpm test:e2e tests/e2e/quote-approval.spec.ts` |
| 56 | Mano de obra, costos y facturación | 55 | migración `labor_costs`, `supabase/tests/database/20_costs.test.sql`, `src/lib/supabase/database.types.ts`, `src/app/(app)/orders/[id]/costs/page.tsx`, `src/server/costs/actions.ts` | `pnpm db:test` |
| 57 | Vencimiento de cotizaciones y reintento de correos | 56 | migración `quote_expiry`, `supabase/tests/database/21_quote_expiry.test.sql`, `src/app/api/cron/daily/route.ts`, `tests/unit/cron-route.test.ts`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 58 | Viáticos: esquema | 57 | migración `expenses`, `supabase/tests/database/22_expenses.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 59 | Viáticos del técnico | 58 | `src/app/(app)/tech/expenses/page.tsx`, `src/components/expenses/expense-form.tsx`, `src/server/expenses/actions.ts`, `src/lib/validation/expenses.ts`, `tests/unit/expenses-validation.test.ts` | `pnpm test tests/unit/expenses-validation.test.ts` |
| 60 | Revisión y exportación de viáticos; facturación | 59 | `src/app/(app)/expenses/review/page.tsx`, `src/server/expenses/review-actions.ts`, `src/app/api/v1/exports/expenses/route.ts`, `src/app/(app)/billing/page.tsx`, `tests/e2e/expenses.spec.ts` | `pnpm test:e2e tests/e2e/expenses.spec.ts` |
| 61 | Vida útil de componentes | 60 | `src/lib/lifespan/compute.ts`, `tests/unit/lifespan.test.ts`, `src/app/(app)/equipment/[id]/components/page.tsx`, `src/server/components/replace-actions.ts`, `tests/e2e/components.spec.ts` | `pnpm test tests/unit/lifespan.test.ts` |
| 62 | Calificaciones y reclamos: esquema | 61 | migración `quality`, `supabase/tests/database/23_quality.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 63 | Calificaciones y reclamos: UI | 62 | `src/app/(portal)/portal/orders/[id]/rate/page.tsx`, `src/app/(app)/complaints/page.tsx`, `src/app/(app)/complaints/[id]/page.tsx`, `src/server/quality/actions.ts`, `tests/e2e/quality.spec.ts` | `pnpm test:e2e tests/e2e/quality.spec.ts` |
| 64 | Vistas de analítica | 63 | migración `analytics`, `supabase/seed.sql`, `supabase/tests/database/24_analytics.test.sql`, `src/lib/supabase/database.types.ts` | `pnpm db:test` |
| 65 | Dashboards | 64 | `src/app/(app)/dashboard/page.tsx`, `src/components/charts/orders-by-status.tsx`, `src/components/charts/chart-palette.ts`, `src/server/analytics/queries.ts`, `tests/unit/chart-palette.test.ts` | `pnpm test tests/unit/chart-palette.test.ts` |
| 66 | Exportaciones CSV/XLSX | 65 | `src/app/api/v1/exports/[view]/route.ts`, `src/lib/export/serialize.ts`, `tests/unit/export-serialize.test.ts`, `tests/e2e/exports.spec.ts` | `pnpm test:e2e tests/e2e/exports.spec.ts` |
| 67 | Matriz RLS completa | 66 | `supabase/tests/database/90_rls_enabled.test.sql`, `supabase/tests/database/91_isolation_matrix.test.sql`, `supabase/tests/database/92_costs_matrix.test.sql` | `pnpm db:test` |
| 68 | Rate limiting | 67 | migración `rate_limits`, `supabase/tests/database/25_rate_limits.test.sql`, `src/lib/supabase/database.types.ts`, `src/lib/rate-limit.ts`, `src/app/(auth)/login/actions.ts` | `pnpm db:test` |
| 69 | Logging, errores y reporte | 68 | `src/lib/log.ts`, `src/app/error.tsx`, `src/app/global-error.tsx`, `src/instrumentation.ts`, `tests/unit/log.test.ts` | `pnpm test tests/unit/log.test.ts` |
| 70 | Cabeceras, Vercel y despliegue | 69 | `next.config.ts`, `vercel.json`, `tests/unit/vercel-config.test.ts`, `docs/DEPLOYMENT.md` | `pnpm smoke /api/health=200 /=307` |
| 71 | E2E de flujos integrales | 70 | `tests/e2e/full-preventive.spec.ts`, `tests/e2e/full-corrective.spec.ts`, `tests/e2e/isolation.spec.ts`, `tests/e2e/a11y.spec.ts` | `pnpm test:e2e` |
| 72 | Documentación final | 71 | `docs/PRD.md`, `docs/ACCEPTANCE.md`, `docs/DATA_DICTIONARY.md`, `tests/unit/docs.test.ts` | `pnpm test tests/unit/docs.test.ts` |

---

#### Step 1 — Health endpoint y smoke del build

**Do**
El Bootstrap (§10) ya dejó el scaffold de Next, las dependencias y `workspace/` en la raíz. Este paso crea el
primer punto de entrada y lo **ejecuta**. Crear/editar:
- `src/app/api/health/route.ts` — `GET` devuelve `NextResponse.json({ ok: true, service: "mmi" })` con 200; `export const dynamic = "force-dynamic"`; no toca la base.
- `src/app/page.tsx` — reemplaza la página del scaffold por un Server Component que llama `redirect("/login")`.
- `tests/unit/health.test.ts` — con el docblock `// @vitest-environment node`, importa `GET` desde `@/app/api/health/route` y afirma status y cuerpo.

`pnpm smoke` (`scripts/smoke.mjs`, §19.6) exige un build previo, arranca `next start --port 3100`, espera a que
`/api/health` responda 200, compara el status de cada `ruta=status` (sin seguir redirecciones) y apaga el
servidor. Sale 0 si todo coincide, 1 si algún status difiere y 2 por uso incorrecto o falta de build.

**Done when**
- [ ] WHEN `pnpm test tests/unit/health.test.ts` runs THE SYSTEM SHALL assert that `GET` from `src/app/api/health/route.ts` returns status 200 with body `{"ok":true,"service":"mmi"}`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.
- [ ] WHEN `pnpm smoke /api/health=200 /=307` runs after the build THE SYSTEM SHALL start the built app on port 3100 and exit 0 because `/api/health` answers 200 and `/` answers 307.
- [ ] WHEN `node scripts/smoke.mjs /no-existe=200` runs THE SYSTEM SHALL exit 1 because that path answers 404, proving the smoke check fails for a status mismatch and not for a usage error.

**Verify**
```bash
pnpm lint                                    # expect: exit 0
pnpm typecheck                               # expect: exit 0
pnpm test tests/unit/health.test.ts          # expect: exit 0, 0 failed
pnpm build                                   # expect: exit 0
pnpm smoke /api/health=200 /=307             # expect: exit 0 — el binario construido arranca y responde
rc=0; node scripts/smoke.mjs /no-existe=200 || rc=$?; test "$rc" -eq 1
                                             # expect: exit 0 — 1 = status distinto · 2 = uso incorrecto, y eso ahora falla
```

**Checkpoint**
```bash
git add -A && git commit -m "step 1: health-smoke"
git tag step-01-health-smoke
```

---

#### Step 2 — i18n es/en sin prefijo de idioma

**Do**
- `src/i18n/locale.ts` — `export const locales = ["es", "en"] as const`, `export type Locale`, `resolveLocale(value: string | undefined): Locale` (devuelve `"es"` salvo que el valor sea exactamente `"en"`), y `defineCopy<T>(copy: { es: T; en: T }): { es: T; en: T }` (helper de textos por funcionalidad; el tipo obliga a que `en` tenga las mismas claves que `es`).
- `src/i18n/request.ts` — `getRequestConfig` de `next-intl/server`: lee la cookie `NEXT_LOCALE` con `cookies()` de `next/headers`, `resolveLocale`, y devuelve `{ locale, messages: catalog[locale], timeZone: "America/Costa_Rica" }`.
- `messages/catalog.json` — `{ "es": {…}, "en": {…} }` con los textos compartidos que usan los pasos 3–17: `common` (appName "My Maintenance Intelligence", guardar, cancelar, reintentar, cargando, sinConexion), `theme` (toDark "Cambiar a modo oscuro", toLight "Cambiar a modo claro"), `shell` (skipToContent "Saltar al contenido", navPrincipal "Principal", navInferior "Navegación inferior", logout "Cerrar sesión"), `nav` (dashboard, clients, equipment, orders, calendar, tech, quotes, settings), `auth.login` (title "Ingresar.", email "Correo electrónico", password "Contraseña", submit "Ingresar", invalid "Correo o contraseña incorrectos.", forgot "¿Olvidó su contraseña?", tagline "Del mantenimiento a la decisión."), `auth.forgot`, `auth.reset`, `auth.invite`, `settings.users`, `settings.roles`, `errors` (un texto por cada `code` de §5). En inglés: la traducción equivalente (tagline "From maintenance to decision.").
- `next.config.ts` — envolver la configuración emitida con `createNextIntlPlugin("./src/i18n/request.ts")` de `next-intl/plugin`, conservando `cacheComponents: false` y `poweredByHeader: false`.
- `tests/unit/messages-parity.test.ts` — aplana `catalog.es` y `catalog.en` y compara los conjuntos de claves; ninguna cadena vacía; prueba `resolveLocale`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/messages-parity.test.ts` runs THE SYSTEM SHALL assert that `catalog.es` and `catalog.en` in `messages/catalog.json` have the same set of keys and no empty string values.
- [ ] WHEN `resolveLocale` receives `undefined`, `"fr"` or `"es"` THE SYSTEM SHALL return `"es"`, and for `"en"` it SHALL return `"en"`.
- [ ] WHEN `pnpm build` runs with the next-intl plugin in `next.config.ts` THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/messages-parity.test.ts      # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 2: i18n"
git tag step-02-i18n
```

---

#### Step 3 — Layout raíz: Manrope, tema e i18n

**Do**
- `src/app/layout.tsx` — `next/font/local` con `src: "./fonts/Manrope.ttf"`, `weight: "200 800"`, `display: "swap"`, `variable: "--font-manrope"`; `<html lang={locale} suppressHydrationWarning className={manrope.variable}>`; `NextIntlClientProvider` (locale y messages de `getLocale()`/`getMessages()`); `ThemeProvider`; `Toaster` de `@/components/ui/sonner` (instalado por shadcn en el Bootstrap); enlace "Saltar al contenido" (`#main`). Metadata: `title: "My Maintenance Intelligence"`.
- `src/components/providers/theme-provider.tsx` — `"use client"`; envuelve `ThemeProvider` de next-themes con `attribute="class"`, `defaultTheme="light"`, `enableSystem={false}`.
- `src/components/shell/theme-toggle.tsx` — `"use client"`; botón ≥ 44 px con `aria-label` de `theme.toDark`/`theme.toLight` que llama `setTheme`.
- `tests/unit/theme-toggle.test.tsx` — `vi.mock("next-themes")` devolviendo `{ theme: "light", setTheme }`; renderiza dentro de `NextIntlClientProvider` con `catalog.es`; hace clic y afirma `setTheme("dark")`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/theme-toggle.test.tsx` runs THE SYSTEM SHALL assert that clicking the button labelled "Cambiar a modo oscuro" calls `setTheme("dark")`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0 with `src/app/layout.tsx` loading `./fonts/Manrope.ttf` through `next/font/local` with `display: "swap"`.
- [ ] WHEN `pnpm smoke /api/health=200 /=307` runs after the build THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/theme-toggle.test.tsx        # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
grep -q 'Manrope.ttf' src/app/layout.tsx          # expect: exit 0
grep -q 'display: "swap"' src/app/layout.tsx      # expect: exit 0
pnpm smoke /api/health=200 /=307                  # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 3: root-layout"
git tag step-03-root-layout
```

---

#### Step 4 — Tokens de diseño y prueba de contraste

**Do**
- `src/lib/design/tokens.ts` — `export const tokens = { light: {…}, dark: {…} }` con exactamente los hex de la tabla de colores de §7 (claves: primary, primaryFg, accent, cta, link, background, surface, border, fg, fgMuted, fgSubtle, destructive, warning, warningFg, success, successFg, info), `chartSeries` (7 colores en el orden de §7), y `contrastRatio(hexA, hexB): number` (fórmula WCAG 2.2 de luminancia relativa).
- `src/app/globals.css` — editar el archivo que dejó shadcn: los `@import` que dejó shadcn (`tailwindcss`, `tw-animate-css`, `shadcn/tailwind.css`) seguidos, en la línea siguiente al último `@import`, de `@source not "../../blueprints";` (va después de todos los `@import`: si queda entre ellos, Biome falla con `noInvalidPositionAtImportRule`) (Tailwind v4 detecta fuentes recorriendo el repositorio y `blueprints/` está comprometido; la ruta es relativa a `src/app/`), variables CSS `:root` y `.dark` con los mismos hex que `tokens.ts` mapeadas a las variables que usa shadcn (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--muted-foreground`, `--border`, `--destructive`, `--radius: 0.5rem`, …), bloque `@theme inline` con `--font-sans: var(--font-manrope), system-ui, …`, regla global `@media (prefers-reduced-motion: reduce)` que anula animaciones y transiciones, y la utilidad `.tabular` (`font-variant-numeric: tabular-nums`).
- `tests/unit/tokens-contrast.test.ts` — para cada par de texto de §7 (fg/background, fgMuted/background, primaryFg/primary, `#FFFFFF`/cta, destructive/surface, warningFg/surface, successFg/background, en claro y oscuro) afirma `contrastRatio >= 4.5`; para pares de componente (accent/background, warning/surface) `>= 3`; y que cada hex de `tokens.light` aparece literalmente en `globals.css`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/tokens-contrast.test.ts` runs THE SYSTEM SHALL assert a contrast ratio of at least 4.5 for every text pair and at least 3 for every component pair listed in the test, in light and dark mode.
- [ ] WHEN the same test reads `src/app/globals.css` THE SYSTEM SHALL find every hex value of `tokens.light` in it.
- [ ] WHEN `contrastRatio("#FFFFFF", "#1F9E7E")` is computed THE SYSTEM SHALL return a value below 4.5, which is why the CTA token is `#157A60`.
- [ ] WHEN `src/app/globals.css` is read THE SYSTEM SHALL contain the line `@source not "../../blueprints";`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0 (biome.json ya tiene css.parser.tailwindDirectives)
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/tokens-contrast.test.ts      # expect: exit 0, 0 failed
grep -qxF '@source not "../../blueprints";' src/app/globals.css   # expect: exit 0
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 4: design-tokens"
git tag step-04-design-tokens
```

---

#### Step 5 — Marca y pantalla de login (visual)

**Do**
- `src/components/brand/logo.tsx` — `next/image` con `/brand/simbolo.png` (o `/brand/simbolo-blanco.png` con la prop `variant="light-on-dark"`), `alt="My Maintenance Intelligence"`, tamaño mínimo 24 px; nunca recolorea.
- `src/components/brand/wordmark.tsx` — texto vivo: "MY MAINTENANCE" (800, `--fg`, tracking −0.01em) sobre "INTELLIGENCE" (600, `--accent`, tracking 0.34em); props `orientation="horizontal" | "vertical"`.
- `src/app/(auth)/login/page.tsx` — lockup vertical (logo + wordmark), `h1` con `auth.login.title`, tagline, formulario con inputs etiquetados `auth.login.email` / `auth.login.password` y botón `auth.login.submit` (CTA `--cta`, alto ≥ 44 px). En este paso el formulario aún no tiene acción (se conecta en el paso 12).
- `tests/unit/wordmark.test.tsx` — renderiza `Wordmark` y afirma ambos textos.
- `tests/e2e/login-visual.spec.ts` — abre `/login` a 1440 px y a 375 px: un único `h1` "Ingresar.", imagen con alt "My Maintenance Intelligence", inputs accesibles por etiqueta, y `document.documentElement.scrollWidth <= clientWidth` (sin scroll horizontal).

**Done when**
- [ ] WHEN `pnpm test tests/unit/wordmark.test.tsx` runs THE SYSTEM SHALL find the texts "MY MAINTENANCE" and "INTELLIGENCE" in the rendered wordmark.
- [ ] WHEN `/login` is opened at 375 px and at 1440 px wide THE SYSTEM SHALL render exactly one `h1` with "Ingresar.", the logo image with alt "My Maintenance Intelligence", and no horizontal scroll.
- [ ] WHEN the login form is inspected THE SYSTEM SHALL expose inputs labelled "Correo electrónico" and "Contraseña" and a button "Ingresar" at least 44 px tall.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/wordmark.test.tsx            # expect: exit 0, 0 failed
pnpm test:e2e tests/e2e/login-visual.spec.ts      # expect: exit 0, 0 failed (webServer: build + next start :3100)
```

**Checkpoint**
```bash
git add -A && git commit -m "step 5: brand-login"
git tag step-05-brand-login
```

---

#### Step 6 — App shell: sidebar en escritorio, navegación inferior en móvil

**Do**
- `src/app/(app)/layout.tsx` — estructura: `Sidebar` (visible desde `lg`), topbar con wordmark horizontal y `ThemeToggle`, `<main id="main">`, `BottomNav` (visible bajo `lg`). En el paso 13 se le agrega el guard.
- `src/components/shell/sidebar.tsx` — `<nav aria-label="Principal">` con enlaces de `nav.*` (dashboard, clients, equipment, orders, calendar, tech, quotes, settings), fondo Navy 900, logo blanco.
- `src/components/shell/bottom-nav.tsx` — `"use client"`; `<nav aria-label="Navegación inferior">` fija abajo con 4 destinos (dashboard, orders, tech, settings), cada enlace ≥ 44 × 44 px, estado activo con `aria-current="page"`.
- `src/app/(app)/dashboard/page.tsx` — eyebrow "PANEL", titular "Resumen." y texto muted (contenido real en el paso 65).
- `tests/e2e/shell.spec.ts` — abre `/dashboard`; **si la URL termina en `/login` inicia sesión con `login(page, USERS.admin)` de `tests/e2e/helpers.ts` y vuelve a `/dashboard`** (así sigue pasando después del paso 13). A 1440 px: navegación "Principal" visible y "Navegación inferior" oculta; a 375 px: lo contrario, cada enlace inferior con `boundingBox().height >= 44`, y sin scroll horizontal en ambos anchos.

**Done when**
- [ ] WHEN `/dashboard` is opened at 1440 px THE SYSTEM SHALL show the navigation landmark "Principal" and hide "Navegación inferior".
- [ ] WHEN `/dashboard` is opened at 375 px THE SYSTEM SHALL show "Navegación inferior" with every link at least 44 px tall and hide "Principal".
- [ ] WHEN either width is rendered THE SYSTEM SHALL have `document.documentElement.scrollWidth` not greater than `clientWidth`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test:e2e tests/e2e/shell.spec.ts             # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 6: app-shell"
git tag step-06-app-shell
```

---

#### Step 7 — PWA: manifest y service worker mínimo

**Do**
- `src/app/manifest.ts` — `MetadataRoute.Manifest`: `name: "My Maintenance Intelligence"`, `short_name: "MMI"`, `start_url: "/"`, `display: "standalone"`, `background_color: "#FAFAF7"`, `theme_color: "#0E2C4F"`, `icons: [{ src: "/brand/simbolo.png", sizes: "any", type: "image/png" }]`.
- `public/sw.js` — service worker escrito a mano: `install` → `skipWaiting()`, `activate` → `clients.claim()`, `fetch` solo para navegaciones: red primero y, si falla, una respuesta HTML mínima "Sin conexión" (no cachea datos ni API; no promete modo offline).
- `src/components/pwa/sw-register.tsx` — `"use client"`; registra `/sw.js` en `useEffect` si `"serviceWorker" in navigator` y la app no está en `next dev`.
- `src/app/layout.tsx` — renderizar `<SwRegister />` y `metadata.manifest`/`themeColor` vía `viewport`.
- `tests/e2e/pwa.spec.ts` — `request.get("/manifest.webmanifest")` → 200, JSON con `name` y `display: "standalone"`; `request.get("/sw.js")` → 200 con `content-type` que contiene `javascript`; tras cargar `/login`, `navigator.serviceWorker.getRegistration()` resuelve a un registro.

**Done when**
- [ ] WHEN `GET /manifest.webmanifest` is requested THE SYSTEM SHALL respond 200 with JSON whose `name` is "My Maintenance Intelligence" and `display` is "standalone".
- [ ] WHEN `GET /sw.js` is requested THE SYSTEM SHALL respond 200 with a JavaScript content type.
- [ ] WHEN `/login` has loaded in the production build THE SYSTEM SHALL have a registered service worker.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test:e2e tests/e2e/pwa.spec.ts               # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 7: pwa"
git tag step-07-pwa
```

---

#### Step 8 — CI y registro de decisiones

**Do**
- `.github/workflows/ci.yml` — en `push` y `pull_request` a `main`. Tres jobs en `ubuntu-latest`, cada uno con `actions/checkout@v4`, `actions/setup-node@v4` con `node-version-file: .nvmrc`, `npm install -g --allow-scripts=pnpm pnpm@12.26.0` (sin `--allow-scripts=pnpm` el binario queda como stub sin shebang) y `pnpm install --frozen-lockfile`. **Versiones de las acciones: UNVERIFIED** — `actions/checkout@v4` y `actions/setup-node@v4` no figuran en el informe de versiones de esta sesión (sin fuente ni comprobación, anotado 2026-12-06); no las cambie durante el build —el workflow solo se valida como texto en este paso— y confirme la versión mayor vigente en `https://github.com/actions/checkout/releases` y `https://github.com/actions/setup-node/releases` en la lista de lanzamiento de §20.1. Jobs:
  `quality` (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`); `database` (`pnpm db:reset`, `pnpm db:test`); `e2e`, que depende de `database` (`pnpm exec playwright install --with-deps chromium`, `pnpm db:reset`, `pnpm test:e2e`). Docker está disponible en `ubuntu-latest`.
- `tests/unit/ci-config.test.ts` — lee `ci.yml` como texto y afirma que contiene cada uno de: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm db:test`, `pnpm test:e2e`, `node-version-file: .nvmrc`; y que `docs/DECISIONS.md` existe y contiene `| # | Decisión |`.
- `docs/DECISIONS.md` — la tabla de §20.3 de este blueprint (copiada), con el encabezado `| # | Decisión | Alternativa descartada | Por qué | Se revierte si |`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/ci-config.test.ts` runs THE SYSTEM SHALL assert that `.github/workflows/ci.yml` contains the commands `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm db:test` and `pnpm test:e2e` and the setting `node-version-file: .nvmrc`.
- [ ] WHEN the same test reads `docs/DECISIONS.md` THE SYSTEM SHALL find the header `| # | Decisión |`.
- [ ] WHEN `pnpm test` runs the whole unit suite THE SYSTEM SHALL exit 0 with 0 failed.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/ci-config.test.ts            # expect: exit 0, 0 failed
pnpm test                                         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 8: ci"
git tag step-08-ci
```

---

#### Step 9 — Fundación de datos: perfiles, organizaciones, membresías y auditoría

**Do**
Requiere Docker/OrbStack (ver §10). Crear la migración con `pnpm exec supabase migration new foundation` y
pegar el bloque **§4.1** completo. Archivos:
- la migración `foundation` (`supabase/migrations/*_foundation.sql`, nombre elegido por la CLI)
- `supabase/seed.sql` — esquema `tests` con `tests.create_user(p_id uuid, p_email text, p_full_name text default '')` (inserta en `auth.users` con `instance_id '00000000-0000-0000-0000-000000000000'`, `aud`/`role` `'authenticated'`, `encrypted_password = extensions.crypt('Mmi-Demo-2026!', extensions.gen_salt('bf'))`, `email_confirmed_at = now()`, `raw_app_meta_data '{"provider":"email","providers":["email"]}'`, y `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change` en `''`; luego `auth.identities` con `provider 'email'`, `provider_id = p_id::text` e `identity_data` con `sub` y `email`), `tests.authenticate_as(p_user uuid)` (`set_config('role','authenticated',true)` y `set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true)`) y `tests.clear_auth()` (`set_config('role','postgres',true)` y claims nulos). Todo con `security definer` solo donde inserta en `auth`.
- `supabase/tests/database/01_foundation.test.sql` — `begin; create extension if not exists pgtap with schema extensions; select plan(<n>);` … `select * from finish(); rollback;`. Casos: `has_table` de las 4 tablas; crear dos usuarios con `tests.create_user` crea sus perfiles; como `postgres` insertar org A y org B y la membresía del usuario 1 en A; `tests.authenticate_as(usuario 1)` → `select` de organizations devuelve solo A; usuario 2 (sin membresía) → 0 filas; `throws_ok` de un insert en organizations como usuario 1 con `'42501'`; `throws_ok` de `update profiles set is_platform_admin = true` propio con `'MM011'`; tras `reset role`, existe una fila en `audit_logs` con `table_name = 'organizations'` y `action = 'INSERT'`.
- `src/lib/supabase/database.types.ts` — generado con `pnpm db:types` (nunca editado a mano).

**Done when**
- [ ] WHEN `pnpm db:reset` runs THE SYSTEM SHALL apply the `foundation` migration and `supabase/seed.sql` and exit 0.
- [ ] WHEN a row is inserted into `auth.users` THE SYSTEM SHALL create exactly one `profiles` row with the same `id`, as asserted in `supabase/tests/database/01_foundation.test.sql`.
- [ ] WHEN a member of org A selects from `organizations` THE SYSTEM SHALL return only org A, and a user without memberships SHALL get 0 rows.
- [ ] WHEN a non-platform-admin inserts into `organizations` THE SYSTEM SHALL raise SQLSTATE `42501`, and WHEN a user sets their own `is_platform_admin` it SHALL raise `MM011`.
- [ ] WHEN an `organizations` row is inserted THE SYSTEM SHALL write one `audit_logs` row with `table_name = 'organizations'` and `action = 'INSERT'`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0 with every pgTAP assertion passing.

**Verify**
```bash
pnpm db:reset            # expect: exit 0 — comprueba Docker, arranca Supabase local si hace falta, escribe .env.local
pnpm db:test             # expect: exit 0, todos los tests pgTAP en ok
pnpm db:types            # expect: exit 0, regenera src/lib/supabase/database.types.ts
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 9: db-foundation"
git tag step-09-db-foundation
```

---

#### Step 10 — Permisos, roles de sistema y has_permission

**Do**
`pnpm exec supabase migration new permissions_roles` con el bloque **§4.2** completo. Archivos:
- la migración `permissions_roles`
- `supabase/seed.sql` — agregar al final: org A y org B con los UUID y slugs de §4 *Seed data* (org A con `allow_example_procedures = true`; el trigger crea sus roles), los usuarios internos de esa tabla con `tests.create_user`, `is_platform_admin = true` para `plataforma@mmi.test` (update directo como postgres), una membresía activa por usuario y su `user_roles` buscando el rol por `system_key`.
- `supabase/tests/database/02_permissions.test.sql` — casos: cada código del catálogo de §4.2 existe en `permissions` (lista literal en el test); los 6 `system_key` existen para org A; `has_permission` como admin A: `costs.view` en A = true, en B = false; como técnico 1: `costs.view` = false y `orders.execute` = true; técnico 1 insertando en `roles` y en `user_roles` → `throws_ok … '42501'`; desactivar un rol de sistema → `'MM010'`; asignar `portal.view` a un rol interno → `'MM006'`; líder A (solo `preventive.settings`): actualizar `tax_rate` → `'MM011'`, actualizar `preventive_lookahead_days` → `lives_ok`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN a row is inserted into `organizations` THE SYSTEM SHALL create the 6 system roles `admin`, `leader`, `control`, `technician`, `client_manager` and `client_responsible` with the permission sets of §4.2.
- [ ] WHEN `has_permission` is called as the seeded admin of org A THE SYSTEM SHALL return true for `costs.view` in org A and false in org B, and as the seeded technician it SHALL return false for `costs.view` and true for `orders.execute`.
- [ ] WHEN the seeded technician inserts into `roles` or `user_roles` THE SYSTEM SHALL raise SQLSTATE `42501`.
- [ ] WHEN a system role is deactivated THE SYSTEM SHALL raise `MM010`, and WHEN a `client` permission is attached to an internal role it SHALL raise `MM006`.
- [ ] WHEN the seeded leader updates `organizations.tax_rate` THE SYSTEM SHALL raise `MM011`, and updating `preventive_lookahead_days` SHALL succeed.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 10: permissions-roles"
git tag step-10-permissions-roles
```

---

#### Step 11 — Clientes Supabase, env perezosa y Result

**Do**
- `src/lib/env.ts` — el **único** archivo que lee `process.env`. zod por grupo, cada función parsea al ser llamada y lanza `EnvError` (con la lista de variables faltantes en el mensaje): `publicSupabaseEnv()` (`NEXT_PUBLIC_SUPABASE_URL` url, `NEXT_PUBLIC_SUPABASE_ANON_KEY` no vacía — referenciadas por nombre literal para que Next las incruste en el cliente), `readSupabasePublicEnv()` (igual pero devuelve `undefined` en vez de lanzar; la usa el proxy), `serviceEnv()` (`SUPABASE_SERVICE_ROLE_KEY`), `siteEnv()` (`NEXT_PUBLIC_SITE_URL` url), `emailEnv()` (`EMAIL_TRANSPORT` `log`|`resend` por defecto `log`; `RESEND_API_KEY` obligatoria solo si `resend`; `RESEND_DEFAULT_FROM`), `cronEnv()` (`CRON_SECRET` mínimo 16 caracteres), `logEnv()` (`LOG_LEVEL` `debug|info|warn|error`, por defecto `info`), `isProduction()` (devuelve `process.env.VERCEL_ENV === "production"`; `VERCEL_ENV` la fija Vercel automáticamente —§10— y en local no existe, así que vale `false`).
- `src/lib/supabase/server.ts` — `createSupabaseServerClient()` con `createServerClient<Database>` de `@supabase/ssr`, `await cookies()` y `getAll`/`setAll` (el `setAll` ignora el error de escritura en Server Components).
- `src/lib/supabase/client.ts` — `"use client"`; `getSupabaseBrowserClient()` singleton con `createBrowserClient<Database>`.
- `src/lib/result.ts` — `type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError }`, `ok()`, `fail(code, message, fields?)`, `ErrorCode` (los de §5), `httpStatus(code)` y `toResultError(err: { code?: string; message?: string })` con la tabla SQLSTATE → código de §5.
- `tests/unit/env-result.test.ts` — `// @vitest-environment node`; usa `vi.stubEnv`/`vi.unstubAllEnvs`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/env-result.test.ts` runs THE SYSTEM SHALL assert that `publicSupabaseEnv()` throws an `EnvError` naming `NEXT_PUBLIC_SUPABASE_URL` when that variable is absent, and that `readSupabasePublicEnv()` returns `undefined` in the same situation.
- [ ] WHEN `EMAIL_TRANSPORT=resend` and `RESEND_API_KEY` is absent THE SYSTEM SHALL make `emailEnv()` throw an `EnvError` naming `RESEND_API_KEY`, while with `EMAIL_TRANSPORT=log` it SHALL parse without it.
- [ ] WHEN `toResultError` receives SQLSTATE `MM001`, `42501`, `23505` or an unknown code THE SYSTEM SHALL return `INVALID_TRANSITION` with 409, `FORBIDDEN` with 403, `CONFLICT` with 409 and `INTERNAL` with 500 respectively.
- [ ] WHEN `src/` is searched for `process.env` THE SYSTEM SHALL find it only in `src/lib/env.ts`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/env-result.test.ts           # expect: exit 0, 0 failed
rc=0; files=$(grep -rl "process\.env" src) || rc=$?; test "$rc" -eq 0 && test "$files" = "src/lib/env.ts"
                                                  # expect: exit 0 — estricto sin pipefail: rc 0 y la única coincidencia es env.ts · rc 1 (sin coincidencias) o 2 (error de grep) o cualquier otro archivo → falla
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 11: supabase-lib"
git tag step-11-supabase-lib
```

---

#### Step 12 — Login, logout y contexto de sesión

**Do**
- `src/app/(auth)/login/page.tsx` — convertir en `"use client"` con `useActionState(signIn)`; muestra errores de campo y el error genérico `auth.login.invalid`; enlace a `/forgot-password`; campo oculto `next` desde `searchParams`.
- `src/app/(auth)/login/actions.ts` — `"use server"`; `signIn(prev, formData)`: zod (`email` email, `password` mínimo 8, `next` opcional que solo se acepta si empieza con `/` y no con `//`); `signInWithPassword`; error → `fail("UNAUTHENTICATED", "Correo o contraseña incorrectos.")`; éxito → lee `profiles.user_type` y hace `redirect(next ?? (client ? "/portal" : "/dashboard"))`.
- `src/app/auth/signout/route.ts` — `POST`: compara `Origin` con el host de la solicitud (403 si difiere), `signOut()`, `NextResponse.redirect(new URL("/login", request.url), 303)`.
- `src/lib/auth/session.ts` — `getSessionContext()` envuelto en `cache()` de React: `getUser()` (nunca `getSession()`), perfil, membresías activas, organización activa (cookie `mmi_org` si es una membresía válida; si no, la primera), y `permissions: Set<string>` de la organización activa (join `user_roles`→`role_permissions`); `can(code)`. Devuelve `null` sin usuario.
- `tests/e2e/auth-login.spec.ts` — usa `login()` y `USERS` de `tests/e2e/helpers.ts`.

**Done when**
- [ ] WHEN the seeded admin `admin@demo.mmi.test` submits valid credentials on `/login` THE SYSTEM SHALL redirect to `/dashboard`.
- [ ] WHEN a wrong password is submitted THE SYSTEM SHALL stay on `/login` and show "Correo o contraseña incorrectos." without revealing whether the email exists.
- [ ] WHEN the email field holds a value that is not an email address THE SYSTEM SHALL show a field error and stay on `/login`.
- [ ] WHEN `POST /auth/signout` is sent from the signed-in page THE SYSTEM SHALL respond 303 to `/login` and leave no cookie whose name starts with `sb-` in the browser context.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0 — base y usuarios sembrados frescos
pnpm test:e2e tests/e2e/auth-login.spec.ts        # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 12: login"
git tag step-12-login
```

---

#### Step 13 — Proxy y guards de rutas

**Do**
- `src/proxy.ts` — `export async function proxy(request: NextRequest)` (Next 16; sin exportar `runtime`). Rutas públicas: `/login`, `/forgot-password`, `/reset-password`, `/accept-invite`, `/auth/*`, `/api/health`, `/api/cron/*`. Si `readSupabasePublicEnv()` es `undefined`, trata la solicitud como anónima. Con Supabase: `createServerClient` sobre las cookies de request/response y `getUser()` (refresca la sesión). Anónimo en ruta protegida → `NextResponse.redirect(new URL("/login?next=" + encodeURIComponent(pathname), request.url), 307)`. `export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|sw.js|manifest.webmanifest|api/health|api/cron).*)"] }`. Exporta también `isPublicPath(pathname)`.
- `src/lib/auth/guards.ts` — función pura `decideAccess(ctx, rule)` (`rule`: `{ area: "internal" | "client"; permission?: string }`) que devuelve `"allow"`, `"not_found"` o `{ redirect: string }`; y `requireUser()`, `requireInternal(permission?)`, `requireClient(permission?)` que llaman `getSessionContext()` + `decideAccess` y ejecutan `redirect()`/`notFound()`.
- `src/app/(app)/layout.tsx` — llamar `await requireInternal()` antes de renderizar el shell y pasar el nombre del usuario a la topbar.
- `tests/unit/guards.test.ts` — `// @vitest-environment node`; casos de `decideAccess`; `isPublicPath`; y `proxy(new NextRequest("http://localhost/dashboard"))` con las variables de Supabase anuladas por `vi.stubEnv` → respuesta 307 con `location` que contiene `/login?next=%2Fdashboard`.
- `tests/e2e/route-guard.spec.ts`.

**Done when**
- [ ] WHEN an anonymous request hits `/dashboard` THE SYSTEM SHALL respond 307 with a `location` header containing `/login?next=%2Fdashboard`.
- [ ] WHEN the seeded technician logs in and opens `/dashboard` THE SYSTEM SHALL respond 200 and render the navigation landmark "Principal" or "Navegación inferior".
- [ ] WHEN `decideAccess` receives a client user for an internal area, an internal user lacking the required permission, or no user THE SYSTEM SHALL return `{ redirect: "/portal" }`, `"not_found"` and `{ redirect: "/login" }` respectively.
- [ ] WHEN the Supabase public variables are absent THE SYSTEM SHALL make `proxy` answer a request for `/dashboard` with 307 to `/login?next=%2Fdashboard` instead of throwing.
- [ ] WHEN `/api/health` is requested anonymously THE SYSTEM SHALL respond 200.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/guards.test.ts               # expect: exit 0, 0 failed
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/route-guard.spec.ts       # expect: exit 0, 0 failed
pnpm test:e2e tests/e2e/shell.spec.ts             # expect: exit 0 — el gate del paso 6 sigue verde con el guard
```

**Checkpoint**
```bash
git add -A && git commit -m "step 13: route-guard"
git tag step-13-route-guard
```

---

#### Step 14 — Recuperación de contraseña y confirmación de enlaces

**Do**
- `src/app/(auth)/actions.ts` — `"use server"`; `requestPasswordReset(prev, formData)`: zod email; `resetPasswordForEmail(email, { redirectTo: siteEnv().NEXT_PUBLIC_SITE_URL + "/auth/confirm?next=/reset-password" })`; **siempre** devuelve `ok` con el mismo mensaje. `updatePassword(formData)` (acción de formulario simple, sin estado): zod `password` mínimo 8 y `confirm` igual; si falla → `redirect("/reset-password?error=mismatch")` o `?error=short`; `auth.updateUser({ password })`; éxito → `redirect("/dashboard")`.
- `src/app/(auth)/forgot-password/page.tsx` — `"use client"`; formulario; mensaje "Si el correo existe, le enviamos un enlace."; si `searchParams.error === "link_invalid"` muestra "El enlace no es válido o venció. Solicite uno nuevo."
- `src/app/(auth)/reset-password/page.tsx` — server: sin usuario en sesión muestra el mensaje de enlace inválido con enlace a `/forgot-password`; con sesión, `<form action={updatePassword}>` (Server Component, sin `useActionState`) que muestra el error leído de `searchParams.error`: `short` → "La contraseña debe tener al menos 8 caracteres.", `mismatch` → "Las contraseñas no coinciden."
- `src/app/auth/confirm/route.ts` — `GET`: con `code` → `exchangeCodeForSession(code)`; con `token_hash` y `type` (`invite` | `recovery` | `email`) → `verifyOtp({ token_hash, type })`; éxito → redirige a `next` solo si empieza con `/` y no con `//` (si no, `/dashboard`); fallo → `/forgot-password?error=link_invalid`.
- `tests/e2e/auth-recovery.spec.ts`.

**Done when**
- [ ] WHEN `/forgot-password` is submitted with a registered email and with an unregistered email THE SYSTEM SHALL show the same message "Si el correo existe, le enviamos un enlace." in both cases.
- [ ] WHEN `/auth/confirm` receives an invalid `token_hash` THE SYSTEM SHALL redirect to `/forgot-password?error=link_invalid` and show "El enlace no es válido o venció. Solicite uno nuevo."
- [ ] WHEN `/reset-password` is opened without a session THE SYSTEM SHALL show the invalid-link message and a link to `/forgot-password`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/auth-recovery.spec.ts     # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 14: password-recovery"
git tag step-14-password-recovery
```

---

#### Step 15 — Invitaciones: esquema y plantilla de correo

**Do**
`pnpm exec supabase migration new invitations` con el bloque **§4.3** completo (tabla, política
`invitations_rw`, `accept_invitation`). Archivos:
- la migración `invitations`
- `supabase/tests/database/03_invitations.test.sql` — como `postgres` inserta una invitación para `nuevo@demo.mmi.test` en org A con el rol `technician` y `token_hash = encode(extensions.digest('tok-ok', 'sha256'), 'hex')`, otra vencida (`expires_at = now() - interval '1 day'`, token `tok-old`), y crea el usuario `nuevo@demo.mmi.test` con `tests.create_user`. Casos: como ese usuario `accept_invitation('tok-ok')` devuelve el id de org A y crea membresía activa y `user_roles`; repetir → `throws_ok … 'MM007'`; `accept_invitation('tok-old')` → `'MM007'`; el usuario `tecnico2@demo.mmi.test` con `tok-ok` de otra invitación pendiente para otro correo → `'MM007'`; técnico 1 `select` de `invitations` → 0 filas; admin A `select` → ve las de org A; admin B → 0 filas de org A.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `supabase/templates/invite.html` — HTML en español, sin recursos externos: titular "Le invitaron a My Maintenance Intelligence.", botón con `href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next={{ .RedirectTo }}"`, y texto "Si no esperaba esta invitación, ignore este correo."
- `supabase/config.jsonc` — editar el archivo que generó `supabase init` (§10; la CLI 3.5.0 genera **JSON con comentarios**, no TOML; está excluido de Biome, así que se edita a mano y nadie lo reformatea). En el objeto de primer nivel `"auth"`: `"site_url": "http://127.0.0.1:3000"` y `"additional_redirect_urls": ["http://127.0.0.1:3000/**", "http://127.0.0.1:3100/**"]` (reemplazan los valores generados); dentro de `"auth"` → `"email"` → `"template"` (cree los objetos que falten) agregar `"invite": { "subject": "Invitación a My Maintenance Intelligence", "content_path": "./supabase/templates/invite.html" }` y borrar el ejemplo comentado de `content_path` que trae el archivo generado; y en `"auth"` → `"rate_limit"` cambiar `"sign_in_sign_ups": 30` por `"sign_in_sign_ups": 1000`, escrito exactamente así (solo local: la suite E2E inicia sesión muchas veces desde la misma IP y el valor por defecto de 30 cada 5 minutos la cortaría; staging y producción conservan el límite del proyecto, §20.1).

**Done when**
- [ ] WHEN the invited user calls `accept_invitation` with a valid token THE SYSTEM SHALL return the organization id and create an active membership and the invited `user_roles` rows.
- [ ] WHEN `accept_invitation` receives a used, expired or other-email token THE SYSTEM SHALL raise SQLSTATE `MM007`.
- [ ] WHEN the seeded technician or the admin of org B selects from `invitations` THE SYSTEM SHALL return 0 rows of org A, while the admin of org A SHALL see them.
- [ ] WHEN `supabase/templates/invite.html` is read THE SYSTEM SHALL contain `token_hash={{ .TokenHash }}&type=invite`, and `supabase/config.jsonc` SHALL contain `"subject": "Invitación a My Maintenance Intelligence"` and `"sign_in_sign_ups": 1000`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                                   # expect: exit 0 (reinicia con la config nueva)
pnpm db:test                                                    # expect: exit 0
pnpm db:types                                                   # expect: exit 0
grep -qF 'token_hash={{ .TokenHash }}&type=invite' supabase/templates/invite.html   # expect: exit 0
grep -qF '"subject": "Invitación a My Maintenance Intelligence"' supabase/config.jsonc   # expect: exit 0 — el archivo generado no trae este texto (su content_path de ejemplo sí, comentado, por eso no se busca)
grep -qF '"sign_in_sign_ups": 1000' supabase/config.jsonc       # expect: exit 0 — el generado trae 30
pnpm typecheck                                                  # expect: exit 0
pnpm lint                                                       # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 15: invitations-schema"
git tag step-15-invitations-schema
```

---

#### Step 16 — Flujo de invitación y pantalla de usuarios

**Do**
- `src/lib/supabase/admin.ts` — `createSupabaseAdminClient()` con `createClient<Database>(publicSupabaseEnv().NEXT_PUBLIC_SUPABASE_URL, serviceEnv().SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })`. Comentario de cabecera: "Solo en el servidor. Nunca importar desde un componente cliente." (la regla `.claude/rules/server.md` lo refuerza).
- `src/server/users/invite.ts` — `"use server"`; `inviteUser(prev, formData)`: zod (`email` email en minúsculas, `roleIds` uuid[] ≥ 1, `clientId` uuid opcional); exige `can("users.manage")`; genera el token con `randomBytes(32).toString("base64url")` de `node:crypto`, inserta la invitación con el cliente de sesión (RLS `invitations_rw`) guardando `createHash("sha256").update(token).digest("hex")`; si el correo no existe en Auth llama `admin.auth.admin.inviteUserByEmail(email, { redirectTo: siteEnv().NEXT_PUBLIC_SITE_URL + "/accept-invite?token=" + token })`; si ya existe devuelve `ok` y deja el aviso por correo para el paso 40. También `setMembershipStatus(membershipId, status)`.
- `src/app/(auth)/accept-invite/page.tsx` — sin sesión → `redirect("/login?next=" + encodeURIComponent("/accept-invite?token=" + token))`. Con sesión: formulario con `password` opcional (mínimo 8 si se escribe) y botón "Aceptar invitación"; acción local `"use server"` en el mismo archivo: si hay contraseña `auth.updateUser({ password })`, luego `rpc("accept_invitation", { p_token })`; `MM007` → muestra "Esta invitación ya no es válida. Pida una nueva a su administrador."; éxito → `/dashboard` (interno) o `/portal` (cliente).
- `src/app/(app)/settings/users/page.tsx` — `requireInternal("users.manage")`; tabla de miembros (nombre, correo, roles, estado) y formulario de invitación con checkboxes de roles.
- `tests/e2e/invite.spec.ts` — (1) admin A abre `/settings/users`, invita `invitado.e2e@demo.mmi.test` con el rol Técnico, ve "Invitación enviada." y `supabaseAdmin().from("invitations").select()` encuentra la fila con ese correo; (2) con `supabaseAdmin()` crea el usuario `existente.e2e@demo.mmi.test` (`auth.admin.createUser` con `DEMO_PASSWORD`, `email_confirm: true`) e inserta su invitación con el hash de un token conocido; inicia sesión con él, abre `/accept-invite?token=<token>`, acepta y llega a `/dashboard`; volver a abrir el mismo enlace y aceptar muestra el mensaje de invitación inválida; (3) técnico 1 abre `/settings/users` y recibe la página 404.

**Done when**
- [ ] WHEN the seeded admin submits the invite form on `/settings/users` with a new email and the Técnico role THE SYSTEM SHALL show "Invitación enviada." and store one `invitations` row whose `token_hash` is a 64-character hex string.
- [ ] WHEN a signed-in invited user opens `/accept-invite?token=<token>` and accepts THE SYSTEM SHALL create the membership and redirect to `/dashboard`.
- [ ] WHEN the same token is accepted a second time THE SYSTEM SHALL show "Esta invitación ya no es válida. Pida una nueva a su administrador."
- [ ] WHEN the seeded technician opens `/settings/users` THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/invite.spec.ts            # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 16: invite-flow"
git tag step-16-invite-flow
```

---

#### Step 17 — Gestión de roles y permisos

**Do**
- `src/app/(app)/settings/roles/page.tsx` — `requireInternal("roles.manage")`; lista de roles de la organización activa con su alcance; los de sistema con la etiqueta "Rol del sistema"; formulario "Nuevo rol" (nombre, alcance interno/cliente).
- `src/server/roles/actions.ts` — `"use server"`; `createRole`, `setRolePermissions(roleId, codes[])` (inserta/desactiva filas de `role_permissions` con el cliente de sesión), `deactivateRole`. Errores con `toResultError` (un rol de sistema desactivado → `CONFLICT`, permiso de otro alcance → `CONFLICT`).
- `src/components/settings/role-permissions-form.tsx` — `"use client"`; checkboxes agrupados por prefijo del código (`clients`, `orders`, …) filtrados por el alcance del rol; botón "Guardar permisos".
- `docs/ROLE_MATRIX.md` — tabla Markdown con una fila por cada uno de los 34 códigos de §4.2 y una columna por `system_key` (✓ / vacío), copiada de la semilla `seed_system_roles`, más una sección "Cómo se cambia" (pantalla `/settings/roles`, alcance, auditoría).
- `tests/e2e/roles.spec.ts` — admin A crea el rol interno "Supervisor e2e", marca `clients.view`, guarda y al recargar la casilla sigue marcada; el formulario de un rol de cliente no ofrece `costs.view`; técnico 1 abre `/settings/roles` → 404.

**Done when**
- [ ] WHEN the seeded admin creates the role "Supervisor e2e" with `clients.view` and reloads `/settings/roles` THE SYSTEM SHALL show that permission checked for that role.
- [ ] WHEN the permission form of a client-scope role is rendered THE SYSTEM SHALL not offer any internal permission such as `costs.view`.
- [ ] WHEN the seeded technician opens `/settings/roles` THE SYSTEM SHALL render the not-found page.
- [ ] WHEN `docs/ROLE_MATRIX.md` is read THE SYSTEM SHALL contain the six system keys `admin`, `leader`, `control`, `technician`, `client_manager` and `client_responsible`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
missing=0; for k in admin leader control technician client_manager client_responsible; do grep -q "$k" docs/ROLE_MATRIX.md || missing=1; done; test "$missing" -eq 0
                                                  # expect: exit 0 — cualquier clave ausente deja missing=1 y test sale 1
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/roles.spec.ts             # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 17: roles-ui"
git tag step-17-roles-ui
```

---

#### Step 18 — Storage privado por organización

**Do**
`pnpm exec supabase migration new storage` con el bloque **§4.9**. Archivos:
- la migración `storage`
- `supabase/tests/database/04_storage.test.sql` — casos: los 7 buckets de §4.9 existen y todos con `public = false` (`select count(*) from storage.buckets where public` = 0 y `bag_has` de los ids); como admin A `insert into storage.objects (bucket_id, name, owner) values ('org-assets', '<orgA>/logo.png', <adminA>)` → `lives_ok`; como admin B la misma ruta de org A → `throws_ok … '42501'`; técnico 1 en `imports/<orgA>/x.csv` → `'42501'`; anónimo (`set local role anon`) `select` de `storage.objects` → 0 filas.
- `src/lib/storage/paths.ts` — funciones puras que construyen rutas con el `organization_id` como primer segmento: `orgAssetPath(org, file)`, `orderPhotoPath(org, order, id, ext)`, `signaturePath(org, order, id)`, `receiptPath(org, order, id, ext)`, `reportPath(org, client, order, version, locale)`, `quotePdfPath(org, client, quote)`, `importPath(org, user, id, ext)`; rechazan segmentos vacíos o con `/` o `..` lanzando `Error("invalid path segment")`.
- `tests/unit/storage-paths.test.ts`.

**Done when**
- [ ] WHEN `pnpm db:reset` runs THE SYSTEM SHALL create the buckets `order-photos`, `signatures`, `expense-receipts`, `reports`, `quotes`, `org-assets` and `imports`, none of them public.
- [ ] WHEN the admin of org A uploads to `org-assets/<orgA>/…` THE SYSTEM SHALL accept it, and WHEN the admin of org B writes to the same prefix THE SYSTEM SHALL raise SQLSTATE `42501`.
- [ ] WHEN `orderPhotoPath` receives an order id containing `/` or `..` THE SYSTEM SHALL throw "invalid path segment".
- [ ] WHEN `pnpm test tests/unit/storage-paths.test.ts` runs THE SYSTEM SHALL assert that every builder returns a path whose first segment is the organization id.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm test tests/unit/storage-paths.test.ts        # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 18: storage"
git tag step-18-storage
```

---

#### Step 19 — Alta de organizaciones y configuración de la organización

**Do**
- `src/lib/validation/organizations.ts` — zod: `createOrganizationSchema` (`name`, `slug` con la regex de §4.1, `legalName`, `taxId`, `adminEmail` email) y `organizationSettingsSchema` (`taxRate` 0–100, `gpsPolicy`, `preventiveLookaheadDays` 0–365, `lifespanWarnPct` < `lifespanCriticalPct`, `complaintTargetHours` > 0, `notifyManagementOnFaultReport`, `allowExampleProcedures`).
- `src/server/platform/actions.ts` — `"use server"`; `createOrganization`: exige `profile.is_platform_admin`; inserta la organización con el cliente de sesión (política `organizations_insert`; los triggers crean los roles), luego invita al primer administrador con el rol `admin` reutilizando la lógica de `src/server/users/invite.ts` con el cliente admin. `updateOrganizationSettings`: cliente de sesión (el trigger `guard_org_update` hace cumplir columnas; `MM011` → `CONFLICT` "No tiene permiso para cambiar ese dato."). `updateEmailSender` solo superadmin.
- `src/app/(app)/platform/organizations/page.tsx` — si `!profile.is_platform_admin` → `notFound()`; lista de organizaciones y formulario de alta. El superadmin es `user_type = 'internal'` sin membresía: `requireInternal()` sin permiso (el del layout, paso 13) solo exige `user_type = 'internal'`, así que el layout lo deja pasar; cualquier página que exige un permiso le responde 404 porque no tiene permisos en ninguna organización.
- `src/app/(app)/settings/organization/page.tsx` — con `org.settings` muestra todos los campos de `organizationSettingsSchema`; con solo `preventive.settings` muestra únicamente "Días de anticipación de preventivos"; sin ninguno → `notFound()`.
- `tests/e2e/platform-orgs.spec.ts` — superadmin crea "Empresa E2E" (`empresa-e2e`, admin `admin@empresa-e2e.mmi.test`) y la ve en la lista; admin A abre `/platform/organizations` → 404; líder A abre `/settings/organization`, ve solo el campo de días, lo cambia a 45 y al recargar muestra 45; admin A cambia la política GPS a "Obligatoria" y al recargar la ve seleccionada. **Aislamiento:** `test.beforeAll` lee con `supabaseAdmin()` `gps_policy` y `preventive_lookahead_days` de `ORG_A`; `test.afterAll` los restaura (`gps_policy = 'optional'` y los días leídos), para que ningún spec posterior (p. ej. `tech-photos.spec.ts`, que sube una foto imprecisa) herede la política "Obligatoria".

**Done when**
- [ ] WHEN the platform admin creates the organization "Empresa E2E" with slug `empresa-e2e` THE SYSTEM SHALL list it on `/platform/organizations` and the organization SHALL have its 6 system roles.
- [ ] WHEN the seeded admin of org A opens `/platform/organizations` THE SYSTEM SHALL render the not-found page.
- [ ] WHEN the seeded leader opens `/settings/organization` THE SYSTEM SHALL show only the preventive look-ahead field, and saving 45 SHALL persist after reload.
- [ ] WHEN the seeded admin sets the GPS policy to required THE SYSTEM SHALL persist it after reload.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/platform-orgs.spec.ts     # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 19: platform-orgs"
git tag step-19-platform-orgs
```

---

#### Step 20 — Clientes, sedes y contactos: esquema

**Do**
`pnpm exec supabase migration new clients` con el bloque **§4.4** más las políticas de la fila
`clients`/`client_sites`/`client_contacts` de la *Matriz de políticas RLS* (P1 `clients.view` para leer,
P1 `clients.edit` para escribir, P3 para que el usuario del cliente lea su cliente y sus sedes). Archivos:
- la migración `clients`
- `supabase/seed.sql` — agregar los clientes, sedes y usuarios de cliente del punto 3 de §4 *Seed data* (usuarios con `tests.create_user`, luego `update profiles set user_type = 'client', client_id = …` como postgres, membresía en org A y `user_roles` con `client_manager`/`client_responsible`).
- `supabase/tests/database/05_clients.test.sql` — casos: admin A ve los 2 clientes de org A y 0 de org B; admin B ve solo el suyo; `cliente.jefe` ve solo "Hospital Central" y su sede; `cliente2.jefe` no ve "Hospital Central"; técnico 1 → 0 clientes; insertar un cliente en org A como admin B → `'42501'`; una sede de org A apuntando a un cliente de org B → `throws_ok` con `'23503'`; dos contactos primarios activos para un cliente → `'23505'`; `receives_reports = true` sin correo → `'23514'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN the seeded admin of org A selects from `clients` THE SYSTEM SHALL return only the clients of org A.
- [ ] WHEN `cliente.jefe@demo.mmi.test` selects from `clients` and `client_sites` THE SYSTEM SHALL return only "Hospital Central" and its site, and the seeded technician SHALL get 0 clients.
- [ ] WHEN the admin of org B inserts a client into org A THE SYSTEM SHALL raise SQLSTATE `42501`.
- [ ] WHEN a site of org A references a client of org B THE SYSTEM SHALL raise `23503`, and a second active primary contact for one client SHALL raise `23505`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 20: clients-schema"
git tag step-20-clients-schema
```

---

#### Step 21 — Clientes: lista, detalle y edición

**Do**
- `src/lib/validation/clients.ts` — `clientSchema`: `tradeName` no vacío; `idType` ∈ fisica|juridica|dimex|nite; `idNumber` según tipo (física: 9 dígitos; jurídica: 10 dígitos; DIMEX: 11 o 12 dígitos; NITE: 10 dígitos — solo dígitos, sin guiones, el formulario los quita antes de validar); `billingEmail` email opcional; `phone` opcional de 8 dígitos; `preferredLocale` es|en. Mensajes en español ("Cédula física: 9 dígitos.").
- `src/server/clients/actions.ts` — `"use server"`; `createClient`, `updateClient`, `deactivateClient` (pone `is_active = false`); exigen `clients.edit`; `23505` → `CONFLICT` "Ya existe un cliente con esa identificación."; `revalidatePath("/clients")`.
- `src/app/(app)/clients/page.tsx` — `requireInternal("clients.view")`; tabla paginada (`?page=`, 25 por página) con búsqueda por nombre o identificación; estado vacío; botón "Nuevo cliente" solo con `clients.edit`.
- `src/app/(app)/clients/[id]/page.tsx` — datos del cliente y formulario de edición; secciones "Sedes" y "Contactos" (listas; los formularios llegan en el paso 22); cliente de otra organización → `notFound()`.
- `tests/unit/clients-validation.test.ts`.

**Done when**
- [ ] WHEN `clientSchema` parses a física id with 9 digits, a jurídica id with 10 digits and a DIMEX id with 12 digits THE SYSTEM SHALL accept them.
- [ ] WHEN `clientSchema` parses a física id with 8 digits or a jurídica id containing letters THE SYSTEM SHALL reject it with an error on `idNumber`.
- [ ] WHEN `clientSchema` parses an empty `tradeName` or an invalid `billingEmail` THE SYSTEM SHALL reject it with an error on that field.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/clients-validation.test.ts   # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 21: clients-ui"
git tag step-21-clients-ui
```

---

#### Step 22 — Sedes y contactos en la UI

**Do**
- `src/lib/validation/sites.ts` — `siteSchema` (`name`, `province` ∈ los 7 valores de `cr_province`, `canton`, `district` no vacíos, `address` opcional, `latitude` −90..90 y `longitude` −180..180 opcionales, ambos o ninguno) y `contactSchema` (`name`, `position`, `email`, `phone`, `isPrimary`, `receivesReports` que exige `email`, `locale`, `siteId` opcional).
- `src/server/clients/sites-actions.ts` — `"use server"`; `createSite`, `updateSite`, `createContact`, `updateContact`; exigen `clients.edit`; `23505` en contacto primario → `CONFLICT` "Ese cliente ya tiene un contacto principal."
- `src/components/clients/site-form.tsx` — `"use client"`; react-hook-form + `zodResolver(siteSchema)`; provincia en `Select` con etiquetas ("San José", "Alajuela", …).
- `src/components/clients/contact-form.tsx` — `"use client"`; igual con `contactSchema`; checkbox "Recibe informes" muestra el error "Indique un correo para enviar informes." si falta el correo.
- `tests/e2e/clients.spec.ts` — líder A abre `/clients`, crea "Clínica E2E" (jurídica `3101123456`), abre su detalle, agrega la sede "Sede Central E2E" (San José, Carmen) y un contacto principal con correo; ambos aparecen en el detalle; un segundo contacto marcado como principal muestra "Ese cliente ya tiene un contacto principal."; marcar "Recibe informes" sin correo muestra "Indique un correo para enviar informes."; `cliente.jefe` abre `/clients` y termina en `/portal` (redirección del guard).

**Done when**
- [ ] WHEN the seeded leader creates a client, a site and a primary contact from the UI THE SYSTEM SHALL show the site and the contact on the client detail page.
- [ ] WHEN a second primary contact is submitted for the same client THE SYSTEM SHALL show "Ese cliente ya tiene un contacto principal."
- [ ] WHEN "Recibe informes" is checked without an email THE SYSTEM SHALL show "Indique un correo para enviar informes." and not submit.
- [ ] WHEN `cliente.jefe@demo.mmi.test` opens `/clients` THE SYSTEM SHALL redirect to `/portal`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/clients.spec.ts           # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 22: sites-contacts"
git tag step-22-sites-contacts
```

---

#### Step 23 — Equipos: esquema (incluye `import_rows`)

**Do**
`pnpm exec supabase migration new equipment` con los bloques **§4.5** y **§4.6** completos y las
políticas de las filas `equipment`/`equipment_attributes` y `equipment_types`/`control_points`/
`equipment_type_control_points` de la matriz (la política de técnico sobre equipos llega en el paso 33).
Archivos:
- la migración `equipment`
- `supabase/seed.sql` — agregar los puntos de control y los equipos del punto 4 de §4 *Seed data* (con `equipment_type_control_points` para el transformador y atributos de placa en el equipo 1).
- `supabase/tests/database/06_equipment.test.sql` — casos: org A tiene los 5 tipos sembrados (`transformer`, `ups`, `generator`, `air_conditioner`, `chiller`) y una organización nueva insertada en el test también los recibe; admin A ve los 4 equipos de org A y ningún equipo de org B; `cliente.jefe` ve solo los equipos de la sede 1; `cliente2.jefe` ve solo el equipo de la sede 2; técnico 1 → 0 equipos; un equipo de org A con sede de org B → `'23503'`; `internal_code` duplicado en la misma org → `'23505'`; un punto de control con `min_value >= max_value` → `'23514'`; `import_rows` como técnico 1 → `'MM012'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN a new organization is inserted THE SYSTEM SHALL create the 5 equipment types `transformer`, `ups`, `generator`, `air_conditioner` and `chiller` for it.
- [ ] WHEN `cliente.jefe@demo.mmi.test` selects from `equipment` THE SYSTEM SHALL return only equipment of site 1, and the seeded technician SHALL get 0 rows.
- [ ] WHEN equipment of org A references a site of org B THE SYSTEM SHALL raise `23503`, and a duplicate `internal_code` in one organization SHALL raise `23505`.
- [ ] WHEN the seeded technician calls `import_rows` THE SYSTEM SHALL raise `MM012`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 23: equipment-schema"
git tag step-23-equipment-schema
```

---

#### Step 24 — Equipos: UI y datos de placa

**Do**
- `src/lib/validation/equipment.ts` — `equipmentSchema` (`clientId`, `siteId`, `equipmentTypeId` uuid; `internalCode` no vacío; `brand`, `model`, `serialNumber`, `locationDetail` opcionales; `installedOn`, `lastMaintenanceOn` fechas `YYYY-MM-DD` no futuras; `preventiveFrequencyDays` entero > 0 opcional; `status`) y `attributesSchema` (`record<controlPointId, string>`).
- `src/server/equipment/actions.ts` — `"use server"`; `createEquipment`, `updateEquipment`, `saveAttributes` (upsert en `equipment_attributes` por `(equipment_id, control_point_id)`); exigen `equipment.edit`; `23505` → `CONFLICT` "Ya existe un equipo con ese código interno."
- `src/app/(app)/equipment/page.tsx` — `requireInternal("equipment.view")`; filtros por cliente, sede, tipo y estado (por `searchParams`); tabla paginada con código, tipo, cliente, sede, último mantenimiento y estado (badge con texto, no solo color).
- `src/app/(app)/equipment/[id]/page.tsx` — ficha: datos generales, "Datos de placa" (los puntos `is_nameplate` del tipo con su valor, editables con `equipment.edit`), enlaces a historial (paso 37) y componentes (paso 61).
- `tests/e2e/equipment.spec.ts` — líder A crea el equipo "TR-E2E-01" (Hospital Central, sede 1, Transformador), lo ve en la lista filtrada por cliente, abre su ficha, guarda un dato de placa y al recargar lo ve; repetir el código muestra "Ya existe un equipo con ese código interno."; técnico 1 abre `/equipment` → 404.

**Done when**
- [ ] WHEN the seeded leader creates the equipment "TR-E2E-01" THE SYSTEM SHALL list it on `/equipment` when filtered by its client.
- [ ] WHEN a nameplate value is saved on the equipment page THE SYSTEM SHALL show it after reload.
- [ ] WHEN an equipment with an existing internal code is submitted THE SYSTEM SHALL show "Ya existe un equipo con ese código interno."
- [ ] WHEN the seeded technician opens `/equipment` THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/equipment.spec.ts         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 24: equipment-ui"
git tag step-24-equipment-ui
```

---

#### Step 25 — Importación: lectura, plantillas y validación fila por fila

**Do**
- `src/lib/import/templates.ts` — `importColumns: Record<"clients" | "sites" | "contacts" | "equipment", string[]>` con exactamente las claves que lee `import_rows` en §4.6 (clientes: `trade_name, legal_name, id_type, id_number, economic_activity_code, phone, billing_email, preferred_locale`; sedes: `client_id_number, name, province, canton, district, address, latitude, longitude`; contactos: `client_id_number, name, position, email, phone, is_primary, receives_reports, locale`; equipos: `client_id_number, site_name, equipment_type_code, internal_code, location_detail, brand, model, serial_number, installed_on, last_maintenance_on, preventive_frequency_days`); `templateCsv(entity)` (encabezado + una fila de ejemplo) y `templateXlsx(entity)` con `write-excel-file` (devuelve `Buffer`).
- `src/lib/import/parse.ts` — `parseImportFile(file: { name: string; bytes: Uint8Array })`: `.csv` con papaparse (`header: true`, `skipEmptyLines: true`, BOM eliminado); `.xlsx` con `read-excel-file/node` (primera hoja; la primera fila son los encabezados); cualquier otra extensión → `{ ok: false, error: "UNSUPPORTED_FILE" }`; más de 2000 filas → `"TOO_MANY_ROWS"`. Devuelve `{ headers, rows: Record<string, string>[] }`.
- `src/lib/import/validate.ts` — `validateRows(entity, headers, rows)`: encabezados distintos de `importColumns[entity]` → un error con `row: 0`; cada fila con zod (reutiliza `clientSchema`, `siteSchema`, `contactSchema`, `equipmentSchema` adaptados a las claves snake_case) → `errors: [{ row, column, message }]` donde `row` es el número de fila del archivo (encabezado = 1, primera fila de datos = 2); identificaciones duplicadas dentro del archivo → error en la segunda aparición.
- `tests/fixtures/import/clients.csv` — encabezado de clientes y cuatro filas: dos válidas, una con `id_number` de 8 dígitos para `fisica`, y una que repite la identificación de la primera.
- `tests/unit/import.test.ts` — `// @vitest-environment node`; lee el fixture con `readFileSync`; también genera un `.xlsx` en memoria con `templateXlsx("clients")` y lo vuelve a leer con `parseImportFile`.

**Done when**
- [ ] WHEN `tests/fixtures/import/clients.csv` is parsed and validated THE SYSTEM SHALL report an error on row 4, column `id_number`, and an error on row 5 for the duplicated identification, and no error on rows 2 and 3.
- [ ] WHEN a file named `datos.pdf` is parsed THE SYSTEM SHALL return `UNSUPPORTED_FILE`.
- [ ] WHEN the headers differ from `importColumns.clients` THE SYSTEM SHALL return one error with `row` 0 and no row errors.
- [ ] WHEN the buffer returned by `templateXlsx("clients")` is parsed THE SYSTEM SHALL return headers equal to `importColumns.clients`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/import.test.ts               # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 25: import-parse"
git tag step-25-import-parse
```

---

#### Step 26 — Importación transaccional (validar y ejecutar)

**Do**
- `supabase/tests/database/07_import.test.sql` — casos sobre `import_rows` (creada en el paso 23): admin A importa 2 clientes válidos → devuelve 2 y existen; un lote de 2 sedes donde una referencia un `client_id_number` inexistente → `throws_ok … '23503'` y 0 sedes nuevas (`is` de un `count(*)` antes y después); un lote de clientes con identificación repetida dentro del lote → `'23505'` y 0 clientes nuevos; admin B importando en org A → `'MM012'`.
- `src/app/api/v1/imports/[entity]/route.ts` — `export const runtime = "nodejs"`; `GET ?template=xlsx|csv` (sesión + `imports.run`) devuelve la plantilla con `Content-Disposition: attachment; filename="plantilla-<entity>.<ext>"`; `entity` fuera de clients|sites|contacts|equipment → 404. `POST` multipart: valida sesión (401), `imports.run` en la organización activa (403), `Origin` (403), tamaño ≤ 5 MB (422), `parseImportFile` + `validateRows`; `mode=validate` responde el reporte; `mode=import` con errores → 422 con el reporte; sin errores → `rpc("import_rows", { p_org, p_entity, p_rows })` una sola vez; errores Postgres con `toResultError`.
- `src/app/(app)/imports/page.tsx` — `requireInternal("imports.run")`; selector de entidad, enlaces "Descargar plantilla (.xlsx)" y "(.csv)", input de archivo, botones "Validar" e "Importar"; tabla de errores (fila, columna, mensaje) y resumen "Se importaron N filas."
- `tests/e2e/imports.spec.ts` — admin A descarga la plantilla de clientes (respuesta 200 con `content-disposition` que contiene `plantilla-clients`); sube `tests/fixtures/import/clients.csv` con "Validar" y ve la fila 4 en la tabla de errores; "Importar" el mismo archivo responde con errores y la lista de clientes no cambia; sube un CSV válido generado en el test (`setInputFiles` con `buffer`) e "Importar" muestra "Se importaron 2 filas."; técnico 1 → `POST /api/v1/imports/clients` con `request` responde 403.

**Done when**
- [ ] WHEN a batch containing an unresolved site reference is imported THE SYSTEM SHALL raise `23503` and insert 0 rows, as asserted in `supabase/tests/database/07_import.test.sql`.
- [ ] WHEN `tests/fixtures/import/clients.csv` is uploaded with "Validar" THE SYSTEM SHALL list row 4 in the error table and write nothing.
- [ ] WHEN a valid 2-row CSV is uploaded with "Importar" THE SYSTEM SHALL show "Se importaron 2 filas."
- [ ] WHEN the seeded technician posts to `/api/v1/imports/clients` THE SYSTEM SHALL respond 403.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm test:e2e tests/e2e/imports.spec.ts           # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 26: import-run"
git tag step-26-import-run
```

---

#### Step 27 — Catálogo: tipos de equipo y puntos de control

**Do**
- `src/lib/validation/catalog.ts` — `equipmentTypeSchema` (`name`, `code` `^[a-z_]+$`), `controlPointSchema` (`name`; `dataType` ∈ number|boolean|text|option|photo; `unit` opcional; `minValue`/`maxValue` solo si `number`, con `minValue < maxValue` cuando ambos existen; `options` string[] ≥ 1 obligatorio si `option`), `typeControlPointSchema` (`equipmentTypeId`, `controlPointId`, `isNameplate`).
- `src/server/catalog/actions.ts` — `"use server"`; crear/editar/desactivar tipos y puntos de control y asociarlos a un tipo; exigen `templates.edit`.
- `src/app/(app)/catalog/equipment-types/page.tsx` — `requireInternal("templates.edit")`; lista de tipos con sus puntos asociados (placa o medición) y formularios.
- `src/app/(app)/catalog/control-points/page.tsx` — lista y formulario de puntos de control; el formulario muestra mínimo/máximo solo para "Número" y opciones solo para "Opción".
- `tests/unit/catalog-validation.test.ts`.

**Done when**
- [ ] WHEN `controlPointSchema` parses a number point with `minValue` 10 and `maxValue` 5 THE SYSTEM SHALL reject it with an error on `maxValue`.
- [ ] WHEN `controlPointSchema` parses an option point without options THE SYSTEM SHALL reject it with an error on `options`.
- [ ] WHEN `equipmentTypeSchema` parses the code `Transformador 2` THE SYSTEM SHALL reject it, and the code `tablero_electrico` SHALL be accepted.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/catalog-validation.test.ts   # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 27: catalog-ui"
git tag step-27-catalog-ui
```

---

#### Step 28 — Plantillas de checklist versionadas: esquema

**Do**
`pnpm exec supabase migration new templates` con la parte de **§4.7** de `maintenance_templates` y
`maintenance_template_steps`, implementando como SQL real los triggers `private.guard_template_steps` y
`private.guard_template_status` y la función `public.publish_template` descritos en sus comentarios, más las
políticas de la matriz (P2 lectura, P1 `templates.edit` escritura). Archivos:
- la migración `templates`
- `supabase/seed.sql` — agregar una plantilla `active` "Transformador – preventivo" (versión 1) para el tipo `transformer` de org A con un paso por cada punto de control sembrado en el paso 23 (el de resistencia de aislamiento con `requires_photo = true`).
- `supabase/tests/database/08_templates.test.sql` — casos: editar un paso de la plantilla activa → `'MM010'`; `publish_template(activa)` devuelve el id de una copia `draft` con `version = 2` y los mismos pasos; publicar esa copia la deja `active` y la versión 1 queda `retired` (y el índice único de una activa por familia se respeta); `update … set status = 'draft'` sobre la retirada → `'MM010'`; técnico 1 puede `select` las plantillas de org A (P2) pero `insert` → `'42501'`; admin B → 0 plantillas de org A.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN a step of an active template is updated THE SYSTEM SHALL raise SQLSTATE `MM010`.
- [ ] WHEN `publish_template` is called on an active template THE SYSTEM SHALL return a new draft with `version` 2 and a copy of its steps, leaving the active version unchanged.
- [ ] WHEN that draft is published THE SYSTEM SHALL make it active and set the previous version to `retired`.
- [ ] WHEN the seeded technician inserts a template THE SYSTEM SHALL raise `42501`, and the admin of org B SHALL see 0 templates of org A.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 28: templates-schema"
git tag step-28-templates-schema
```

---

#### Step 29 — Plantillas de checklist: UI

**Do**
- `src/server/templates/actions.ts` — `"use server"`; `createTemplate(equipmentTypeId, name)`, `saveSteps(templateId, steps[])` (reemplaza los pasos de un borrador: desactiva/inserta en orden), `publishTemplate(templateId)` → `rpc("publish_template")`; exigen `templates.edit`; `MM010` → `CONFLICT` "Esta versión ya está publicada. Cree un borrador para editarla."
- `src/components/templates/step-editor.tsx` — `"use client"`; lista ordenable con botones "Subir"/"Bajar" (accesibles por teclado, sin arrastrar), por paso: punto de control, instrucción, "Obligatorio", "Requiere foto"; deshabilitado si la versión no es `draft`.
- `src/app/(app)/catalog/templates/page.tsx` — `requireInternal("templates.edit")`; familias de plantillas agrupadas por tipo de equipo con su versión activa y borrador si existe.
- `src/app/(app)/catalog/templates/[id]/page.tsx` — editor de la versión; badge "Activa" / "Borrador" / "Retirada"; botón "Publicar" en borradores y "Crear borrador" en la activa.
- `tests/e2e/templates.spec.ts` — **no toca la plantilla sembrada** (las órdenes de otros specs la copian): `test.beforeAll` crea con `supabaseAdmin()` en `ORG_A` un tipo de equipo propio (`code` y `name` = `"E2E-" + crypto.randomUUID()`) y una plantilla "Plantilla E2E" de ese tipo en `draft` con un paso (el `control_point_id` del primer paso de la plantilla sembrada), y luego la pasa a `active`; líder A abre esa plantilla (activa): el editor está deshabilitado; "Crear borrador" abre la versión 2; agrega un paso, guarda, "Publicar"; la lista muestra la versión 2 como activa; técnico 1 abre `/catalog/templates` → 404.

**Done when**
- [ ] WHEN the seeded leader opens the active template THE SYSTEM SHALL render the step editor disabled.
- [ ] WHEN the leader creates a draft, adds a step and publishes it THE SYSTEM SHALL list version 2 as the active version on `/catalog/templates`.
- [ ] WHEN the seeded technician opens `/catalog/templates` THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/templates.spec.ts         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 29: templates-ui"
git tag step-29-templates-ui
```

---

#### Step 30 — Procedimientos de seguridad versionados: esquema y gobernanza

**Do**
`pnpm exec supabase migration new safety` con la parte de **§4.7** de `safety_procedure_*`, implementando
`private.guard_safety_steps`, `public.approve_safety_version` y `public.usable_safety_version`, y las
políticas de la matriz. Archivos:
- la migración `safety`
- `supabase/seed.sql` — agregar en org A el procedimiento "EJEMPLO – NO APROBADO · Transformador" (`maintenance_kind 'any'`, tipo `transformer`) con una versión `is_example = true` aprobada por el admin A (`approved_by`, `approved_at` directos como postgres), riesgos `{electrical_energy, residual_energy}` y pasos: evaluación de riesgos, LOTO (crítico, evidencia foto), verificación de ausencia de tensión (crítico), EPP. En org B el mismo procedimiento de ejemplo aprobado (org B tiene `allow_example_procedures = false`).
- `supabase/tests/database/09_safety.test.sql` — casos: `usable_safety_version(orgA, transformer, 'preventive')` devuelve la versión de ejemplo; `usable_safety_version(orgB, …)` devuelve null; líder A llamando `approve_safety_version` → `'MM012'`; admin A aprueba una versión nueva `draft` → queda `approved` y la anterior `retired`; editar un paso de una versión aprobada → `'MM010'`; una versión `approved` sin `approved_by` → `'23514'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `docs/SAFETY_GOVERNANCE.md` — en español: quién redacta (`templates.edit`), quién aprueba (`safety.approve`, persona competente designada por la empresa), versionado inmutable, procedimientos de ejemplo (marcados "EJEMPLO – NO APROBADO", inutilizables si `allow_example_procedures = false`), pasos críticos bloqueantes, "Detener trabajo" y escalamiento, trabajo energizado con autorizador calificado, y el descargo: "El software no certifica la seguridad; la empresa es responsable de sus procedimientos." Secciones con los encabezados `## Roles`, `## Versionado`, `## Procedimientos de ejemplo`, `## Pasos críticos`, `## Detener trabajo`, `## Responsabilidad`.

**Done when**
- [ ] WHEN `usable_safety_version` is called for org A with `allow_example_procedures = true` THE SYSTEM SHALL return the approved example version, and for org B it SHALL return null.
- [ ] WHEN the seeded leader calls `approve_safety_version` THE SYSTEM SHALL raise `MM012`.
- [ ] WHEN the seeded admin approves a new draft version THE SYSTEM SHALL set it to `approved` and set the previously approved version of that template to `retired`.
- [ ] WHEN a step of an approved version is updated THE SYSTEM SHALL raise `MM010`.
- [ ] WHEN `docs/SAFETY_GOVERNANCE.md` is read THE SYSTEM SHALL contain the headings `## Roles`, `## Versionado`, `## Procedimientos de ejemplo`, `## Pasos críticos`, `## Detener trabajo` and `## Responsabilidad`.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
missing=0; for h in '## Roles' '## Versionado' '## Procedimientos de ejemplo' '## Pasos críticos' '## Detener trabajo' '## Responsabilidad'; do grep -qxF "$h" docs/SAFETY_GOVERNANCE.md || missing=1; done; test "$missing" -eq 0
                         # expect: exit 0 — cualquier encabezado ausente deja missing=1
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 30: safety-schema"
git tag step-30-safety-schema
```

---

#### Step 31 — Procedimientos de seguridad: UI

**Do**
- `src/server/safety/actions.ts` — `"use server"`; `createProcedure`, `createVersion(templateId)` (nueva `draft` copiando pasos de la última), `saveSafetySteps(versionId, steps[])`, `approveVersion(versionId)` → `rpc("approve_safety_version")`; `MM012` → `FORBIDDEN` "Solo una persona con permiso de aprobación puede aprobar procedimientos."
- `src/components/safety/example-banner.tsx` — banner con borde `--warning` e icono, texto (`--warning-fg`) "EJEMPLO – NO APROBADO. Este procedimiento es una referencia; la empresa debe revisarlo y aprobar su propia versión." y, si la organización no permite ejemplos, "No se puede usar en órdenes."
- `src/app/(app)/catalog/safety/page.tsx` — `requireInternal("templates.edit")`; procedimientos con su versión aprobada, el banner en los de ejemplo.
- `src/app/(app)/catalog/safety/[id]/page.tsx` — pasos por versión (tipo, instrucción, crítico, evidencia, tipo de respuesta), riesgos declarados; botón "Aprobar versión" visible solo con `safety.approve`.
- `tests/e2e/safety.spec.ts` — líder A ve el procedimiento de ejemplo sembrado con el texto "EJEMPLO – NO APROBADO" (solo lectura); **no aprueba versiones del procedimiento sembrado** (aprobar retira la versión vigente y cambiaría los pasos de seguridad que copian las órdenes de otros specs): `test.beforeAll` crea con `supabaseAdmin()` en `ORG_A` un tipo de equipo propio (`code` y `name` = `"E2E-" + crypto.randomUUID()`, sin equipos) y un procedimiento "Procedimiento E2E" de ese tipo; líder A abre ese procedimiento, no ve el botón "Aprobar versión", crea una versión nueva y guarda un paso; admin A abre esa versión, la aprueba y la página muestra "Aprobada" con su nombre.

**Done when**
- [ ] WHEN the seeded example procedure is rendered THE SYSTEM SHALL show the banner text "EJEMPLO – NO APROBADO".
- [ ] WHEN the seeded leader opens a draft version THE SYSTEM SHALL not render the "Aprobar versión" button.
- [ ] WHEN the seeded admin approves that version THE SYSTEM SHALL show the status "Aprobada" and the approver's name.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/safety.spec.ts            # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 31: safety-ui"
git tag step-31-safety-ui
```

---

#### Step 32 — Componentes: esquema y plantillas de componentes

**Do**
`pnpm exec supabase migration new components` con la parte de **§4.7** de `component_templates`,
`equipment_components` y `component_replacements`, implementando `public.replace_component`, y las
políticas de la matriz. Archivos:
- la migración `components` — incluye al final la semilla de plantillas de componentes del transformador para las organizaciones existentes que tengan el tipo `transformer` ("Aceite dieléctrico" 10 años, "Bushings" 25 años) — se inserta desde la migración porque son datos de catálogo, no de prueba.
- `supabase/tests/database/10_components.test.sql` — casos: admin A crea un componente en el equipo 1 y `replace_component` inserta un `component_replacements`, sube `cycle` a 2 y pone `life_reference_date`; `cliente.jefe` ve componentes del equipo 1 (P3) y `cliente2.jefe` no; técnico 1 → 0 filas y `replace_component` → `'MM012'`; `expected_life_years = 0` → `'23514'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/app/(app)/catalog/components/page.tsx` — `requireInternal("templates.edit")`; plantillas de componentes por tipo con vida útil por defecto; formulario.
- `src/server/components/actions.ts` — `"use server"`; `createComponentTemplate`, `updateComponentTemplate`, `addEquipmentComponent` (exigen `templates.edit` o `equipment.edit` respectivamente).

**Done when**
- [ ] WHEN `replace_component` is called by the seeded admin THE SYSTEM SHALL insert one `component_replacements` row, increment `cycle` and set `life_reference_date` to the replacement date.
- [ ] WHEN `cliente.jefe@demo.mmi.test` selects the components of equipment 1 THE SYSTEM SHALL return them, and `cliente2.jefe@demo.mmi.test` SHALL get 0 rows.
- [ ] WHEN the seeded technician calls `replace_component` THE SYSTEM SHALL raise `MM012`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0 and `pnpm build` SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
pnpm build               # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 32: components-schema"
git tag step-32-components-schema
```

---

#### Step 33 — Órdenes: esquema, consecutivo y asignaciones

**Do**
`pnpm exec supabase migration new work_orders` con la parte de **§4.8** desde `order_kind` hasta
`auth_assigned_order_ids()` (enums, `org_counters`, `private.next_number`, `work_orders`,
`work_order_equipment` con el trigger `private.check_same_site` escrito en SQL, `work_order_assignments`,
`auth_assigned_order_ids`), las políticas de esas tablas según la matriz y la política pendiente de técnico
sobre equipos: `create policy equipment_select_assigned on public.equipment for select to authenticated
using (id in (select woe.equipment_id from public.work_order_equipment woe where woe.work_order_id in
(select public.auth_assigned_order_ids())))`. Archivos:
- la migración `work_orders`
- `supabase/tests/database/11_work_orders.test.sql` — como `postgres` inserta dos órdenes en org A (una con técnico 1 como líder asignado, otra sin asignar) y una en org B, usando `private.next_number` para el número. Casos: dos llamadas seguidas a `private.next_number(orgA, 'work_order', 'OT')` devuelven valores consecutivos con forma `OT-<año>-<6 dígitos>` (`matches`); técnico 1 ve solo la orden asignada y los equipos de esa orden; técnico 2 → 0 órdenes y 0 equipos; líder A ve ambas de org A; admin B → 0 de org A; `cliente.jefe` ve las órdenes de su cliente; un `work_order_equipment` con un equipo de otra sede → `'MM006'`; un segundo líder activo en la misma orden → `'23505'`; técnico 1 `insert` directo en `work_orders` → `'42501'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN `private.next_number` is called twice for the same organization and kind THE SYSTEM SHALL return consecutive numbers matching `OT-<year>-<6 digits>`.
- [ ] WHEN the assigned technician selects `work_orders` and `equipment` THE SYSTEM SHALL return only the assigned order and its equipment, and an unassigned technician SHALL get 0 rows of both.
- [ ] WHEN equipment from another site is attached to an order THE SYSTEM SHALL raise `MM006`, and a second active lead SHALL raise `23505`.
- [ ] WHEN a technician inserts directly into `work_orders` THE SYSTEM SHALL raise `42501`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 33: orders-schema"
git tag step-33-orders-schema
```

---

#### Step 34 — Creación de orden con snapshot de checklist y seguridad

**Do**
`pnpm exec supabase migration new order_snapshot` con `work_order_checklist_steps`,
`work_order_safety_steps`, el trigger `private.guard_snapshot` y `public.create_work_order` escritos en SQL
según los comentarios de **§4.8** (los 7 pasos numerados). Plantilla por equipo opcional: un equipo sin entrada
en `template_ids` no recibe pasos de checklist. Archivos:
- la migración `order_snapshot`
- `supabase/tests/database/12_order_snapshot.test.sql` — como líder A: `create_work_order` preventiva para `TR-001` y `TR-002` con la plantilla activa sembrada y técnico 1 líder → devuelve un id; la orden queda `scheduled`, con 2 filas en `work_order_equipment`, pasos de checklist por equipo iguales en cantidad a los pasos de la plantilla (comparados con un `count(*)` de `maintenance_template_steps`, no con un número escrito) y pasos de seguridad iguales a los de la versión usable; luego el test edita la plantilla (crea y publica versión 2 con un paso extra) y comprueba que los pasos de la orden **no** cambian; `update` de un paso del snapshot → `'MM010'`; como admin B una orden correctiva para `TR-B-001` → `'MM004'` (org B no permite ejemplos); como control A (sin `orders.create`) → `'MM012'`; equipos de dos sedes distintas → `'MM006'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN the seeded leader calls `create_work_order` for two equipment with the active template THE SYSTEM SHALL create a `scheduled` order with one checklist snapshot per equipment and the safety steps of the usable version.
- [ ] WHEN the template is changed after the order exists THE SYSTEM SHALL leave the order's checklist snapshot unchanged, and updating a snapshot row SHALL raise `MM010`.
- [ ] WHEN the admin of org B creates an order and no usable safety procedure exists THE SYSTEM SHALL raise `MM004`.
- [ ] WHEN a user without `orders.create` creates a preventive order THE SYSTEM SHALL raise `MM012`, and equipment from two sites SHALL raise `MM006`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 34: order-snapshot"
git tag step-34-order-snapshot
```

---

#### Step 35 — Máquina de estados de la orden

**Do**
`pnpm exec supabase migration new state_machine` con `work_order_status_history`, `work_order_results`
(con el trigger `private.compute_out_of_range` en SQL: `is_out_of_range = value_number < cp_min or
value_number > cp_max` leyendo el paso del snapshot), `work_order_safety_results`, `work_order_activities`,
`work_order_stops`, `private.order_transitions`, `private.validate_transition` y su trigger, exactamente como
en **§4.8**, más las políticas de esas tablas según la matriz. Archivos:
- la migración `state_machine`
- `supabase/tests/database/13_state_machine.test.sql` — sobre una orden creada con `create_work_order` en el test: técnico 1 `scheduled → in_progress` con pasos críticos sin responder → `'MM002'`; responder todos los pasos de seguridad y repetir → `lives_ok` y `started_at` no nulo; `in_progress → completed` con pasos obligatorios sin resultado → `'MM002'`; `scheduled → accepted` → `'MM001'`; técnico 2 (no asignado) cambiando el estado → la fila no es visible (0 filas afectadas, `is` sobre `row_count` vía un `with … returning`); cancelar sin `cancel_reason` → `'23514'`; un resultado `value_number = 500` en el paso de resistencia de aislamiento (mínimo 1000) queda con `is_out_of_range = true`; cada transición exitosa deja una fila en `work_order_status_history`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/lib/orders/state-machine.ts` — `orderTransitions: ReadonlyArray<{ from: OrderStatus; to: OrderStatus; permission: string }>` con las mismas filas que `private.order_transitions`, `allowedTransitions(from, can)`, `statusLabel: Record<OrderStatus, { es: string; en: string }>` ("Diagnóstico", "Esperando aprobación", "Aprobada", "Programada", "En progreso", "Detenida", "Finalizada", "Pendiente de recepción", "Recibida", "Rechazada", "Cancelada").
- `tests/unit/state-machine.test.ts` — `// @vitest-environment node`; localiza la migración con `readdirSync("supabase/migrations").find((f) => f.endsWith("_state_machine.sql"))`, extrae las tuplas `('from', 'to', 'perm')` del bloque `insert into private.order_transitions` con una expresión regular y afirma que el conjunto es igual al de `orderTransitions`; prueba `allowedTransitions`.

**Done when**
- [ ] WHEN the assigned technician starts an order with unanswered critical safety steps THE SYSTEM SHALL raise `MM002`, and after answering them the transition to `in_progress` SHALL succeed and set `started_at`.
- [ ] WHEN an order is completed with required checklist steps lacking a result THE SYSTEM SHALL raise `MM002`, and the transition `scheduled → accepted` SHALL raise `MM001`.
- [ ] WHEN a result below `cp_min` is recorded THE SYSTEM SHALL store `is_out_of_range = true`.
- [ ] WHEN `pnpm test tests/unit/state-machine.test.ts` runs THE SYSTEM SHALL assert that `orderTransitions` equals the rows inserted into `private.order_transitions` by the `state_machine` migration.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/state-machine.test.ts        # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 35: state-machine"
git tag step-35-state-machine
```

---

#### Step 36 — Órdenes: lista y creación multi-equipo

**Do**
- `src/lib/validation/orders.ts` — `createWorkOrderSchema` exactamente como el endpoint crítico 1 de §5 (incluido "como máximo un líder" y `scheduledAt` obligatorio en preventivas) y `transitionSchema` (`orderId`, `to`, `cancelReason` obligatorio si `to = "cancelled"`).
- `src/server/orders/actions.ts` — `"use server"`; `createWorkOrder` → `rpc("create_work_order", { p })` y devuelve `{ id, number }`; `transitionOrder` → `update work_orders set status, cancel_reason`; errores con `toResultError` y mensajes: `MM004` "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo.", `MM002` según el texto de la excepción ("Complete los pasos críticos de seguridad.", "Faltan pasos obligatorios del checklist.", "Falta la aprobación del cliente o la autorización."), `MM001` "Ese cambio de estado no está permitido."
- `src/app/(app)/orders/page.tsx` — `requireInternal("orders.view_all")`; filtros por estado, tipo, cliente y rango de fechas; tabla con número, tipo, cliente/sede, programada, líder y estado (`statusLabel`).
- `src/app/(app)/orders/new/page.tsx` — Server Component guiado por `searchParams` (sin JavaScript de cliente): `?client=` muestra las sedes de ese cliente, `?client=&site=` muestra los equipos activos de esa sede (checkboxes, máximo 20) con la plantilla activa de su tipo preseleccionada; técnicos con checkbox "En la cuadrilla" y un grupo de radio "Líder" (un solo líder por construcción); tipo, prioridad, fecha programada y motivo. `<form action>` llama una acción local que arma el objeto de `createWorkOrderSchema` y delega en `createWorkOrder`. `?equipment=<id>` preselecciona cliente, sede y equipo (lo usa el paso 39); `?kind=corrective&fault=<id>` preselecciona el tipo correctivo y envía `faultReportId` (lo usa el paso 65 desde los reportes de falla).
- `tests/e2e/orders-create.spec.ts` — líder A crea una preventiva para `TR-001` y `TR-002` con técnico 1 líder y técnico 2 → redirige a `/orders/<id>` y el número cumple `/^OT-\d{4}-\d{6}$/`; enviar sin equipos muestra "Seleccione al menos un equipo."; admin B crea una correctiva para `TR-B-001` y ve "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo."; técnico 1 abre `/orders` → 404.

**Done when**
- [ ] WHEN the seeded leader creates a preventive order for two equipment with one lead technician THE SYSTEM SHALL redirect to the order page showing a number matching `OT-AAAA-NNNNNN`.
- [ ] WHEN the form is submitted without any equipment selected THE SYSTEM SHALL show "Seleccione al menos un equipo." and create no order.
- [ ] WHEN the admin of org B creates an order without a usable safety procedure THE SYSTEM SHALL show "No hay un procedimiento de seguridad aprobado y utilizable para este tipo de equipo."
- [ ] WHEN the seeded technician opens `/orders` THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/orders-create.spec.ts     # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 36: orders-create"
git tag step-36-orders-create
```

---

#### Step 37 — Detalle de orden, transiciones, historial del equipo y calendario

**Do**
- `src/app/(app)/orders/[id]/page.tsx` — cabecera (número, tipo, estado, prioridad, cliente/sede, fechas, líder y cuadrilla), equipos con su checklist (resultados si existen, fuera de rango en `--destructive` con texto "Fuera de rango"), seguridad, línea de tiempo desde `work_order_status_history`; orden invisible → `notFound()`.
- `src/components/orders/transition-actions.tsx` — `"use client"`; botones solo para `allowedTransitions(status, can)`; "Cancelar orden" abre un diálogo con motivo obligatorio; errores en `toast`.
- `src/app/(app)/equipment/[id]/history/page.tsx` — `requireInternal("equipment.view")`; órdenes del equipo (más recientes primero) con fecha, tipo, estado, mediciones fuera de rango y enlace al informe cuando exista (paso 49).
- `src/app/(app)/calendar/page.tsx` — `requireInternal("orders.view_all")`; vista mensual (`?month=AAAA-MM`, por defecto el mes actual en America/Costa_Rica, `date-fns`) con las órdenes por `scheduled_at`; en móvil, lista por día.
- `tests/e2e/order-transitions.spec.ts` — crea la orden con `createPreventiveOrder()` de `tests/e2e/helpers.ts`; líder A abre `/orders/<id>`, pulsa "Iniciar" y ve "Complete los pasos críticos de seguridad."; "Cancelar orden" sin motivo muestra "Indique el motivo de la cancelación."; con motivo, el estado pasa a "Cancelada" y la línea de tiempo muestra "Programada → Cancelada"; `/equipment/eeeeeeee-0000-4000-8000-000000000001/history` lista ese número; `/calendar?month=<mes de la orden>` muestra ese número.

**Done when**
- [ ] WHEN the seeded leader tries to start an order with pending critical safety steps THE SYSTEM SHALL show "Complete los pasos críticos de seguridad." and keep the status "Programada".
- [ ] WHEN the order is cancelled without a reason THE SYSTEM SHALL show "Indique el motivo de la cancelación.", and with a reason it SHALL show the status "Cancelada" and the timeline entry "Programada → Cancelada".
- [ ] WHEN the history page of equipment `TR-001` is opened THE SYSTEM SHALL list the order number.
- [ ] WHEN `/calendar` is opened for the order's month THE SYSTEM SHALL show the order number.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/order-transitions.spec.ts # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 37: order-detail"
git tag step-37-order-detail
```

---

#### Step 38 — Preventivos sugeridos y cron diario

**Do**
`pnpm exec supabase migration new preventive_notifications` con la parte de **§4.10** de
`preventive_suggestions`, `notifications` y `public.compute_preventive_suggestions` (en SQL, según su
comentario), más las políticas de la matriz. Archivos:
- la migración `preventive_notifications`
- `supabase/tests/database/14_preventive.test.sql` — como `postgres`: pone `last_maintenance_on = current_date - 200` en `TR-001`; `compute_preventive_suggestions(current_date)` crea una sugerencia `open` para `TR-001` y ninguna para `TR-002`; una segunda llamada devuelve 0; el líder A tiene una notificación `preventive_due`; con una orden preventiva abierta para `TR-003` vencido no se sugiere `TR-003`; `authenticated` llamando la función → `'42501'`; técnico 1 → 0 sugerencias; cada usuario ve solo sus notificaciones.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/app/api/cron/daily/route.ts` — `export const runtime = "nodejs"`, `dynamic = "force-dynamic"`; `GET`: compara `request.headers.get("authorization")` con `` `Bearer ${cronEnv().CRON_SECRET}` `` usando `timingSafeEqual` (longitudes distintas → 401); sin coincidencia → 401 `UNAUTHENTICATED`; con ella: `today` = fecha actual en America/Costa_Rica (`Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" })`), `createSupabaseAdminClient().rpc("compute_preventive_suggestions", { p_today: today })` y responde `{ ok: true, data: { suggestions, expiredQuotes: 0, emailsSent: 0 } }` (el paso 57 completa los otros dos).
- `tests/unit/cron-route.test.ts` — `// @vitest-environment node`; `vi.mock("@/lib/supabase/admin")` con un `rpc` espía que resuelve `{ data: 3, error: null }`; `vi.stubEnv("CRON_SECRET", "x".repeat(32))`; casos sin cabecera, con secreto incorrecto y correcto.

**Done when**
- [ ] WHEN `compute_preventive_suggestions` runs with `TR-001` due THE SYSTEM SHALL create one open suggestion for it and one `preventive_due` notification for each leader, and a second run the same day SHALL return 0.
- [ ] WHEN an authenticated user calls `compute_preventive_suggestions` THE SYSTEM SHALL raise `42501`.
- [ ] WHEN `GET /api/cron/daily` has no `Authorization` header or a wrong secret THE SYSTEM SHALL respond 401 without calling `rpc`.
- [ ] WHEN it has the correct bearer secret THE SYSTEM SHALL call `rpc("compute_preventive_suggestions")` with today's Costa Rica date and respond 200 with `data.suggestions` equal to the RPC result.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/cron-route.test.ts           # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 38: preventive-cron"
git tag step-38-preventive-cron
```

---

#### Step 39 — Sugerencias de preventivo y avisos in-app

**Do**
- `src/server/preventive/actions.ts` — `"use server"`; `dismissSuggestion(id)` (status `dismissed`), `markNotificationRead(id)` (`read_at = now()`), `markAllRead()`; exigen sesión y, para sugerencias, `orders.create`.
- `src/app/(app)/preventive/page.tsx` — `requireInternal("orders.create")`; sugerencias `open` ordenadas por `due_on` con equipo, cliente/sede, fecha de vencimiento y origen ("Calculado" / "Solicitado por el cliente"); acciones "Crear orden" (enlace a `/orders/new?equipment=<id>`) y "Descartar".
- `src/components/notifications/bell.tsx` — `"use client"`; carga las no leídas del usuario, se suscribe a `postgres_changes` (`INSERT` en `public.notifications`, filtro `user_id=eq.<uid>`) con el cliente del navegador; botón con `aria-label` "Notificaciones" y el conteo como texto visible; panel con la lista y "Marcar todo como leído".
- `src/app/(app)/layout.tsx` — montar `<NotificationBell userId={…} />` en la topbar, junto a `ThemeToggle`.
- `tests/e2e/preventive.spec.ts` — **crea su propio equipo** (no usa `TR-001`, que otros specs dejan con órdenes preventivas abiertas y §4.10 omite): lee con `supabaseAdmin()` la fila de `EQUIPMENT.TR001` (`TR-001`) y sobre ella inserta un equipo nuevo con los mismos `organization_id`, `client_id`, `site_id` y `equipment_type_id`, `internal_code = "PV-" + crypto.randomUUID()`, `preventive_frequency_days = 90` y `last_maintenance_on` 200 días atrás; llama `request.get("/api/cron/daily", { headers: { Authorization: "Bearer " + process.env.CRON_SECRET } })` y espera 200; líder A abre `/preventive` y ve ese `internal_code`; la campana muestra un conteo; "Marcar todo como leído" lo deja sin conteo; "Descartar" quita ese equipo tras recargar; técnico 1 abre `/preventive` → 404.

**Done when**
- [ ] WHEN the daily cron has run with a due equipment created by the spec THE SYSTEM SHALL list that equipment's `internal_code` on `/preventive` for the seeded leader.
- [ ] WHEN the leader dismisses that suggestion THE SYSTEM SHALL remove it from the list after reload.
- [ ] WHEN the leader has unread notifications THE SYSTEM SHALL show the bell labelled "Notificaciones" with a visible count, and "Marcar todo como leído" SHALL clear the count.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/preventive.spec.ts        # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 39: preventive-ui"
git tag step-39-preventive-ui
```

---

#### Step 40 — Reportes de falla y envío de correo

**Do**
`pnpm exec supabase migration new fault_reports` con la parte de **§4.10** de `fault_reports`, el trigger
`private.notify_fault_report` y el trigger `private.convert_fault_report` en SQL, más sus políticas. Archivos:
- la migración `fault_reports`
- `supabase/tests/database/15_fault_reports.test.sql` — casos: `cliente.jefe` inserta un reporte para la sede 1 → `lives_ok` y existe una notificación `channel = 'email'`, `delivery_status = 'pending'`, `type = 'fault_report'` para el líder A; con `notify_management_on_fault_report = true` también para el admin A, y con `false` (otro insert) no; `cliente.jefe` reportando la sede 2 (de otro cliente) → `'42501'`; descripción de 5 caracteres → `'23514'`; `cliente2.jefe` → 0 reportes del cliente 1; técnico 1 → 0 reportes; líder A los ve; una orden correctiva creada con `create_work_order` y ese `fault_report_id` deja el reporte en `converted` con `converted_work_order_id` igual al id de la orden.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/lib/email/send.ts` — `sendEmail({ to, subject, html, text, from?, replyTo? })`: con `emailEnv().EMAIL_TRANSPORT === "log"` escribe una línea JSON `{ "event": "email.log", to, subject }` con `console.info` y devuelve `{ ok: true, id: "log" }`; con `"resend"` usa `new Resend(RESEND_API_KEY).emails.send(...)` y devuelve `{ ok: true, id }` o `{ ok: false, error }`. `from` por defecto: `"<email_from_name> <email_from_address>"` de la organización si existe, si no `RESEND_DEFAULT_FROM`. `deliverPendingNotifications(admin, limit = 50)`: lee notificaciones `email` en `pending`/`failed` con `delivery_attempts < 3`; si `payload` trae `subject`, `html` y `text` (los guardan las acciones que crean el aviso con su plantilla) los usa tal cual, y si no arma un asunto y texto genéricos por `type` y `locale` del destinatario (es el caso de `fault_report`, creado por trigger); envía, y actualiza `delivery_status` (`sent`/`failed`) e incrementa `delivery_attempts`; devuelve cuántas envió.
- `tests/unit/email-send.test.ts` — `// @vitest-environment node`; `vi.mock("resend")`; con `EMAIL_TRANSPORT=log` no se instancia `Resend` y devuelve `id: "log"`; con `resend` y clave llama `emails.send` con `to` y `subject`; un error de Resend devuelve `ok: false`; `deliverPendingNotifications` con un cliente admin simulado marca `sent` y `failed` según el resultado.

**Done when**
- [ ] WHEN a client user with `fault_reports.create` inserts a fault report for their own site THE SYSTEM SHALL create one pending email notification of type `fault_report` for each leader of the organization.
- [ ] WHEN a client user reports a site of another client THE SYSTEM SHALL raise `42501`, and a description shorter than 10 characters SHALL raise `23514`.
- [ ] WHEN a corrective order is created with a `fault_report_id` THE SYSTEM SHALL set that report to `converted` with `converted_work_order_id` equal to the new order id.
- [ ] WHEN `sendEmail` runs with `EMAIL_TRANSPORT=log` THE SYSTEM SHALL not instantiate Resend and SHALL return `{ ok: true, id: "log" }`.
- [ ] WHEN `deliverPendingNotifications` sends one notification successfully and one fails THE SYSTEM SHALL mark them `sent` and `failed` and increment `delivery_attempts` on both.
- [ ] WHEN `pnpm db:test` and `pnpm test tests/unit/email-send.test.ts` run THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/email-send.test.ts           # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 40: fault-reports"
git tag step-40-fault-reports
```

---

#### Step 41 — Portal del cliente y reporte de fallas

**Do**
- `src/app/(portal)/layout.tsx` — `await requireClient("portal.view")`; topbar con logo, nombre del cliente, `ThemeToggle` y "Cerrar sesión"; navegación simple (Inicio, Reportar falla); `<main id="main">`.
- `src/app/(portal)/portal/page.tsx` — eyebrow con el nombre del cliente, titular "Sus equipos."; equipos del cliente por sede con estado y último mantenimiento; secciones "Cotizaciones por aprobar" (paso 55) y "Trabajos por recibir" (paso 50) que muestran su estado vacío hasta que existan datos.
- `src/app/(portal)/portal/faults/new/page.tsx` — formulario: sede (del cliente), equipo opcional (de esa sede), descripción (mínimo 10), urgencia, hasta 3 fotos (`accept="image/*"`, ≤ 5 MB c/u).
- `src/server/faults/actions.ts` — `"use server"`; `createFaultReport`: zod; exige `fault_reports.create`; inserta con el cliente de sesión (RLS P3); sube las fotos con el cliente admin a `order-photos/{org}/{fault_report_id}/{uuid}.jpg` y guarda las rutas en `photo_paths`; después llama `deliverPendingNotifications` (paso 40) con el cliente admin; mensaje "Reporte enviado. Le avisaremos cuando se programe la atención."
- `tests/e2e/portal-fault.spec.ts` — `cliente.jefe` inicia sesión y llega a `/portal`, que muestra `TR-001`; reporta una falla con descripción "Ruido" y ve "Describa la falla con al menos 10 caracteres."; con descripción válida ve "Reporte enviado."; `supabaseAdmin()` encuentra una notificación `fault_report` del líder A con `delivery_status = 'sent'` (transporte `log`); `cliente.jefe` abriendo `/dashboard` termina en `/portal`; técnico 1 abriendo `/portal` termina en `/dashboard`.

**Done when**
- [ ] WHEN `cliente.jefe@demo.mmi.test` logs in THE SYSTEM SHALL land on `/portal` and list equipment `TR-001` of their client.
- [ ] WHEN a fault description shorter than 10 characters is submitted THE SYSTEM SHALL show "Describa la falla con al menos 10 caracteres."
- [ ] WHEN a valid fault report is submitted THE SYSTEM SHALL show "Reporte enviado." and the leader's `fault_report` notification SHALL end with `delivery_status = 'sent'`.
- [ ] WHEN a client user opens `/dashboard` THE SYSTEM SHALL redirect to `/portal`, and WHEN an internal user opens `/portal` it SHALL redirect to `/dashboard`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/portal-fault.spec.ts      # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 41: portal-faults"
git tag step-41-portal-faults
```

---

#### Step 42 — Wizard del técnico y borrador local

**Do**
- `src/app/(app)/tech/page.tsx` — `requireInternal("orders.execute")`; si `profile.gps_consent_at` es nulo muestra primero el aviso de privacidad (Ley 8968: qué se guarda — ubicación y hora de cada foto —, para qué, quién lo ve) con "Acepto" (acción local `"use server"` que escribe `gps_consent_at = now()`) y "Ahora no"; luego "Mis órdenes": asignadas en `scheduled`, `in_progress`, `stopped` o `rejected`, hoy primero, tarjetas grandes (≥ 44 px) con número, cliente/sede, equipos y estado.
- `src/app/(app)/tech/orders/[id]/page.tsx` — carga la orden, equipos, snapshot de checklist y seguridad y resultados existentes con el cliente de sesión (no asignada → `notFound()`), y renderiza `TechWizard`.
- `src/components/tech/tech-wizard.tsx` — `"use client"`; `QueryClientProvider` propio; pasos "Seguridad", "Checklist", "Fotos", "Actividades", "Cierre" con barra de progreso y botones Anterior/Siguiente; aviso persistente de §6 cuando `navigator.onLine` es false; al montar recupera el borrador con `loadDraft(orderId)` y muestra "Se recuperaron respuestas guardadas en este dispositivo." si había. Los pasos se completan en 43–47 (aquí cada uno muestra su título y el contenido existente en solo lectura).
- `src/lib/tech/draft.ts` — con `idb-keyval`: `saveDraft(orderId, patch)` (fusiona), `loadDraft(orderId)`, `clearDraft(orderId)` bajo la clave `draft:<orderId>`; `enqueuePhoto(item)`, `listQueuedPhotos()`, `removeQueuedPhoto(id)` bajo `photo-queue`.
- `tests/unit/draft.test.ts` — `vi.mock("idb-keyval")` con un `Map` en memoria (`get`, `set`, `del`, `update`).

**Done when**
- [ ] WHEN `saveDraft` is called twice for one order with different fields THE SYSTEM SHALL make `loadDraft` return both fields merged.
- [ ] WHEN `clearDraft` is called THE SYSTEM SHALL make `loadDraft` return `undefined` for that order and keep other orders' drafts.
- [ ] WHEN two photos are enqueued and one is removed THE SYSTEM SHALL make `listQueuedPhotos` return only the other one.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/draft.test.ts                # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 42: tech-wizard"
git tag step-42-tech-wizard
```

---

#### Step 43 — Seguridad previa y "Detener trabajo"

**Do**
- `src/server/tech/safety-actions.ts` — `"use server"`; `requestEvidenceUpload(orderId, safetyStepId)`: verifica que el usuario esté asignado (consulta con el cliente de sesión) y devuelve `createSignedUploadUrl` del cliente admin para `order-photos/{org}/{order}/safety/{stepId}-{uuid}.jpg`; `recordSafetyResult(orderId, safetyStepId, response, evidencePath?)`: exige `evidencePath` si el paso tiene `requires_evidence` ("Adjunte la evidencia de este paso."), inserta en `work_order_safety_results`; `startWork(orderId)` → `transitionOrder(… "in_progress")`; `stopWork(orderId, reason, unsafeCondition)` inserta `work_order_stops`, transiciona a `stopped` y crea una notificación `in_app` para el líder de la orden y los usuarios con rol `leader`; `resumeWork(orderId)` pone `resumed_at` y vuelve a `in_progress`.
- `src/components/tech/safety-checklist.tsx` — `"use client"`; cada paso con su tipo, instrucción, marca "Crítico" (texto + icono), control según `response_type` y, si requiere evidencia, botón "Tomar evidencia" (input de cámara → `uploadToSignedUrl`); "Iniciar trabajo" deshabilitado con el texto "Complete los pasos críticos de seguridad." mientras falte un crítico.
- `src/components/tech/tech-wizard.tsx` — el paso "Seguridad" deja de mostrar el resumen de solo lectura y renderiza `<SafetyChecklist />` y `<StopWorkDialog />`.
- `src/components/tech/stop-work-dialog.tsx` — `"use client"`; botón "Detener trabajo" siempre visible en `in_progress` (variante destructiva), diálogo con motivo obligatorio y condición insegura; en `stopped`, botón "Reanudar trabajo".
- `tests/e2e/tech-safety.spec.ts` — crea la orden con `createPreventiveOrder()`; técnico 1 abre `/tech/orders/<id>`: "Iniciar trabajo" está deshabilitado y se lee "Complete los pasos críticos de seguridad."; responde los pasos (en LOTO adjunta `public/brand/simbolo.png` como evidencia); "Iniciar trabajo" → estado "En progreso"; "Detener trabajo" sin motivo muestra "Indique el motivo."; con motivo → "Detenida"; "Reanudar trabajo" → "En progreso"; técnico 2 abre la misma URL → 404.

Cada paso del wizard que se construye después (43, 44, 46, 47, 52) edita `tech-wizard.tsx` para montar su
componente en lugar del resumen de solo lectura que dejó el paso 42; esa edición cuenta en sus 5 archivos.

**Done when**
- [ ] WHEN the assigned technician opens an order with unanswered critical safety steps THE SYSTEM SHALL render "Iniciar trabajo" disabled with the text "Complete los pasos críticos de seguridad."
- [ ] WHEN a step that requires evidence is answered without evidence THE SYSTEM SHALL show "Adjunte la evidencia de este paso." and store no result.
- [ ] WHEN every safety step is answered and "Iniciar trabajo" is pressed THE SYSTEM SHALL show the status "En progreso".
- [ ] WHEN "Detener trabajo" is confirmed with a reason THE SYSTEM SHALL show the status "Detenida", and "Reanudar trabajo" SHALL return it to "En progreso".
- [ ] WHEN a technician not assigned to the order opens its page THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/tech-safety.spec.ts       # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 43: tech-safety"
git tag step-43-tech-safety
```

---

#### Step 44 — Checklist y mediciones con validación de rango

**Do**
- `src/lib/tech/range.ts` — `evaluateRange(raw: string, min: number | null, max: number | null): "ok" | "low" | "high" | "invalid" | "empty"` (acepta coma o punto decimal) y `rangeMessage(result, min, max, unit, locale)` ("Fuera de rango: mínimo 1000 MΩ." / "Fuera de rango: máximo 90 °C.").
- `src/components/tech/checklist-step.tsx` — `"use client"`; un equipo a la vez con selector de equipo; por paso: instrucción, control según `cp_data_type` (número con teclado decimal `inputMode="decimal"`, sí/no, texto, opción), unidad, mensaje de rango en vivo (texto `--destructive` + icono), "Requiere foto" como recordatorio; guarda en `saveDraft` al escribir y envía con `recordResult` al salir del campo; marca el equipo "Completado" cuando todos los obligatorios tienen resultado.
- `src/server/tech/results-actions.ts` — `"use server"`; `recordResult(orderId, stepId, value, comment?)`: zod según tipo; `upsert` en `work_order_results` por `step_id` (el trigger calcula `is_out_of_range`); devuelve `{ isOutOfRange }`; orden no `in_progress` → la política lo rechaza → `FORBIDDEN` "La orden no está en progreso."
- `tests/unit/range.test.ts` — `evaluateRange` en todos sus resultados y `rangeMessage` en `es` y `en`.
- `src/components/tech/tech-wizard.tsx` — el paso "Checklist" renderiza `<ChecklistStep />` por equipo.

La prueba de interfaz de las mediciones (valor fuera de rango visible, persistido tras recargar) forma parte
de `tests/e2e/tech-close.spec.ts` en el paso 47, que ejercita el wizard completo.

**Done when**
- [ ] WHEN `evaluateRange("500", 1000, null)` and `evaluateRange("95,5", null, 90)` are evaluated THE SYSTEM SHALL return `"low"` and `"high"`, and `evaluateRange("abc", 0, 1)` SHALL return `"invalid"`.
- [ ] WHEN `evaluateRange("", 0, 1)` and `evaluateRange("1500", 1000, null)` are evaluated THE SYSTEM SHALL return `"empty"` and `"ok"`.
- [ ] WHEN `rangeMessage("low", 1000, null, "MΩ", "es")` is called THE SYSTEM SHALL return "Fuera de rango: mínimo 1000 MΩ."
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/range.test.ts                # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 44: tech-checklist"
git tag step-44-tech-checklist
```

---

#### Step 45 — Fotos: esquema, política GPS y compresión

**Do**
`pnpm exec supabase migration new photos` con la parte de **§4.11** de `work_order_photos`, el trigger
`private.enforce_gps_policy`, las políticas de Storage del bucket `order-photos` y el reemplazo de
`private.validate_transition()` (la versión de §4.8 más la verificación de `requires_photo`). Archivos:
- la migración `photos`
- `supabase/tests/database/16_photos.test.sql` — casos: técnico 1 registra una foto `gps_status = 'ok'` con coordenadas y `accuracy_m = 20` → `lives_ok`; con `gps_policy = 'required'` en org A, una foto `denied` → `'MM005'`; con `optional` → `lives_ok`; `storage_path` que no empieza con `{org}/{order}/` → `'23514'`; técnico 2 → `'42501'`; completar una orden con el paso `requires_photo` sin foto → `'MM002'` y con la foto → `lives_ok`; `cliente.jefe` ve las fotos de su orden y `cliente2.jefe` no.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/lib/images/compress.ts` — `fitWithin(width, height, max = 1600)` (pura: mantiene proporción, nunca agranda) y `compressImage(file: Blob, { max = 1600, quality = 0.8 })`: `createImageBitmap` → `<canvas>` (o `OffscreenCanvas` si existe) → `toBlob("image/jpeg", quality)`; sin `createImageBitmap` lanza `Error("IMAGE_UNSUPPORTED")`. Sin librerías.
- `tests/unit/compress.test.ts` — `fitWithin(4000, 3000)` → `{ width: 1600, height: 1200 }`; `fitWithin(3000, 4000)` → `{ width: 1200, height: 1600 }`; `fitWithin(800, 600)` sin cambios; `compressImage` sin `createImageBitmap` rechaza con `IMAGE_UNSUPPORTED`.

**Done when**
- [ ] WHEN the organization's GPS policy is required and a photo with `gps_status = 'denied'` is inserted THE SYSTEM SHALL raise `MM005`, and with the optional policy it SHALL be accepted.
- [ ] WHEN an order with a `requires_photo` step and no photo for it is completed THE SYSTEM SHALL raise `MM002`.
- [ ] WHEN a technician not assigned to the order inserts a photo THE SYSTEM SHALL raise `42501`.
- [ ] WHEN `fitWithin(4000, 3000)` is called THE SYSTEM SHALL return width 1600 and height 1200, and `compressImage` without `createImageBitmap` SHALL reject with `IMAGE_UNSUPPORTED`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/compress.test.ts             # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 45: photos-schema"
git tag step-45-photos-schema
```

---

#### Step 46 — Captura de fotos con GPS

**Do**
- `src/lib/geo/position.ts` — `getPosition(timeoutMs = 10000): Promise<{ status: "ok" | "denied" | "unavailable" | "inaccurate"; latitude?: number; longitude?: number; accuracyM?: number }>` con `navigator.geolocation.getCurrentPosition` (`enableHighAccuracy: true`); precisión > 100 m → `inaccurate` (conserva las coordenadas); `PERMISSION_DENIED` → `denied`; otro error, timeout o sin API → `unavailable`.
- `src/server/tech/photo-actions.ts` — `"use server"`; `requestPhotoUpload(orderId)` (verifica asignación; URL firmada de subida del cliente admin para `orderPhotoPath(org, order, uuid, "jpg")`); `registerPhoto({ orderId, workOrderEquipmentId?, stepId?, storagePath, moment, description?, position })` inserta en `work_order_photos` con el cliente de sesión; `MM005` → `PRECONDITION_FAILED` "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo."; `photoUrls(orderId)` devuelve URLs firmadas de 5 minutos.
- `src/components/tech/photo-capture.tsx` — `"use client"`; `<input type="file" accept="image/*" capture="environment">`, momento (Antes/Durante/Después), descripción, asociación opcional a un paso; flujo `getPosition` → `compressImage` → `requestPhotoUpload` → `uploadToSignedUrl` → `registerPhoto`; si la subida falla por red, `enqueuePhoto` y reintento al volver `online`; galería con la marca de GPS ("GPS ok", "Sin GPS", "GPS impreciso").
- `src/components/tech/tech-wizard.tsx` — el paso "Fotos" renderiza `<PhotoCapture />`, y al montar el wizard reintenta la cola `photo-queue`.
- `tests/e2e/tech-photos.spec.ts` — contexto con `geolocation: { latitude: 9.9281, longitude: -84.0907, accuracy: 20 }` y permiso `geolocation`; con `startedOrder()` de `tests/e2e/helpers.ts` (crea la orden, responde la seguridad y la deja `in_progress` como técnico 1), técnico 1 sube `public/brand/simbolo.png` como "Antes" y la galería muestra la foto con "GPS ok"; en un contexto con `accuracy: 150` la nueva foto muestra "GPS impreciso"; con `supabaseAdmin()` pone `gps_policy = 'required'` en org A y, en un contexto sin permiso de geolocalización, la subida muestra "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo." **Aislamiento:** `test.beforeAll` pone `gps_policy = 'optional'` en `ORG_A` con `supabaseAdmin()` (no depende de lo que dejó otro spec) y `test.afterAll` la vuelve a `'optional'`, para que la política "Obligatoria" de la última prueba no llegue a `tech-close.spec.ts` ni a los flujos integrales.

**Done when**
- [ ] WHEN the assigned technician uploads a photo with geolocation granted at 20 m accuracy THE SYSTEM SHALL show it in the gallery with the label "GPS ok".
- [ ] WHEN the browser reports an accuracy of 150 m THE SYSTEM SHALL label the new photo "GPS impreciso".
- [ ] WHEN the GPS policy is required and geolocation is not granted THE SYSTEM SHALL show "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo." and store no photo row.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm build                                        # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/tech-photos.spec.ts       # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 46: photo-capture"
git tag step-46-photo-capture
```

---

#### Step 47 — Actividades, observaciones y cierre técnico

**Do**
- `src/components/tech/activities-step.tsx` — `"use client"`; lista de actividades realizadas (agregar/quitar) y "Observaciones generales" (`general_notes`); guarda en el borrador y envía con las acciones de abajo.
- `src/components/tech/close-step.tsx` — `"use client"`; resumen de lo pendiente (pasos obligatorios sin resultado, pasos con foto requerida sin foto, fotos en cola) leído del estado del wizard; botón "Finalizar trabajo" deshabilitado con "Faltan pasos obligatorios." mientras haya pendientes; tras finalizar, enlace "Ir a recepción" a `/tech/orders/<id>/sign` (paso 50) y `clearDraft(orderId)`.
- `src/server/tech/close-actions.ts` — `"use server"`; `addActivity`, `removeActivity` (desactiva), `saveGeneralNotes`, `completeOrder(orderId)` → `transitionOrder(… "completed")` (el trigger repite las verificaciones: `MM002` se traduce al mismo texto).
- `src/components/tech/tech-wizard.tsx` — los pasos "Actividades" y "Cierre" renderizan `<ActivitiesStep />` y `<CloseStep />`.
- `tests/e2e/tech-close.spec.ts` — con `startedOrder()`; técnico 1 abre el paso "Checklist", escribe `500` en "Resistencia de aislamiento" y ve "Fuera de rango: mínimo 1000 MΩ."; sale del campo, recarga y el valor `500` sigue con la marca "Fuera de rango"; abre "Cierre" y ve "Faltan pasos obligatorios."; con `fillRequiredResults(orderId)` de `tests/e2e/helpers.ts` (resultados y filas de foto como técnico 1) recarga; agrega la actividad "Limpieza de bornes" y observaciones; "Finalizar trabajo" → estado "Finalizada" y aparece "Ir a recepción".

**Done when**
- [ ] WHEN the technician enters 500 for the insulation resistance step THE SYSTEM SHALL show "Fuera de rango: mínimo 1000 MΩ.", and after leaving the field and reloading it SHALL still show 500 with the "Fuera de rango" mark.
- [ ] WHEN required checklist results or required photos are missing THE SYSTEM SHALL render "Finalizar trabajo" disabled with "Faltan pasos obligatorios."
- [ ] WHEN all required items exist and "Finalizar trabajo" is pressed THE SYSTEM SHALL show the status "Finalizada" and the link "Ir a recepción".
- [ ] WHEN an activity is added and the page reloaded THE SYSTEM SHALL list "Limpieza de bornes" among the order's activities.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/tech-close.spec.ts        # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 47: tech-close"
git tag step-47-tech-close
```

---

#### Step 48 — Recepciones: esquema y componente de firma

**Do**
`pnpm exec supabase migration new receptions` con la parte de **§4.11** de `work_receptions`,
`public.record_reception`, `public.record_onsite_reception`, `work_order_reports` (con `guard_snapshot`) y las
políticas de Storage del bucket `signatures` (lectura con `orders.view_all`, asignación o P3; escritura solo
con URL firmada del servidor). Archivos:
- la migración `receptions`
- `supabase/tests/database/17_receptions.test.sql` — sobre una orden llevada a `pending_acceptance` en el test (como `postgres` con `mmi.system_transition`): `cliente.resp` (con `work.accept`) `record_reception(…, 'accepted', null, …)` → orden `accepted` y una recepción `remote`; en otra orden, `accepted_with_notes` sin comentario → `'23514'`; `cliente.jefe` (sin `work.accept`) → `'MM012'`; `cliente2.jefe` → `'MM012'`; una orden en `in_progress` → `'MM002'`; con `p_request_next = true` se crea una `preventive_suggestions` `client_request` por equipo; técnico 1 líder `record_onsite_reception` con nombre y firma → `accepted` y `channel = 'onsite'`; técnico 2 (no líder) → `'MM012'`; `update` de `work_order_reports` → `'MM010'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/components/signature/signature-pad.tsx` — `"use client"`; envuelve `signature_pad` sobre un `<canvas>` que se redimensiona con `devicePixelRatio`; botones "Borrar" y "Confirmar firma" (deshabilitado mientras `isEmpty()`); `onConfirm(dataUrl: string)` con PNG; texto bajo el área: "La firma se guarda como imagen; no es una firma digital certificada."
- `tests/unit/signature-pad.test.tsx` — `vi.mock("signature_pad")` con una clase falsa (`isEmpty`, `clear`, `toDataURL`, `addEventListener`, `off`).

**Done when**
- [ ] WHEN a client user with `work.accept` records an accepted reception for an order in `pending_acceptance` THE SYSTEM SHALL set the order to `accepted` and store one remote reception.
- [ ] WHEN a client user without `work.accept`, or of another client, records a reception THE SYSTEM SHALL raise `MM012`, and an order not in `pending_acceptance` SHALL raise `MM002`.
- [ ] WHEN the lead technician records an on-site reception with a signer name and signature THE SYSTEM SHALL set the order to `accepted` with `channel = 'onsite'`, and a non-lead technician SHALL get `MM012`.
- [ ] WHEN the signature pad is empty THE SYSTEM SHALL render "Confirmar firma" disabled, and after drawing, pressing it SHALL call `onConfirm` with a `data:image/png` URL.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/signature-pad.test.tsx       # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 48: receptions-schema"
git tag step-48-receptions-schema
```

---

#### Step 49 — Informe PDF de mantenimiento

**Do**
- `src/lib/pdf/fonts.ts` — `registerPdfFonts()` idempotente: `Font.register({ family: "Manrope", fonts: [{ src: path.join(process.cwd(), "src/app/fonts/Manrope.ttf"), fontWeight: 400 }, { src: …mismo archivo…, fontWeight: 700 }] })` y `Font.registerHyphenationCallback((w) => [w])`. **Regla de respaldo determinista:** si `renderToBuffer` lanza un error de fuente con el TTF variable, `registerPdfFonts` no registra Manrope y `pdfFontFamily` vale `"Helvetica"` (fuente incorporada); ese respaldo se documenta con un comentario en el propio `fonts.ts` (este paso no toca `docs/DECISIONS.md`).
- `src/lib/pdf/report-data.ts` — tipo `ReportData` (organización con logo, número, tipo, fechas, cliente/sede, equipos con mediciones y marcas fuera de rango, resumen de seguridad, actividades, repuestos —sin costos—, observaciones, fotos como URLs firmadas, recepción y firma si existe), `keepSignedPhotos(paths, sign)` exportada y pura (`sign(path)` devuelve `Promise<string | null>`; las rutas cuyo `sign` lanza o devuelve `null` se omiten y el resto conserva su orden), `loadReportData(supabase, orderId)` — **`loadReportData` omite las fotos cuya URL firmada falla (fila de `work_order_photos` sin objeto en Storage) y el PDF se genera sin ellas**, usando `keepSignedPhotos` — y `generateAndStoreReport(orderId, kind: "draft" | "final")`: arma los datos con el cliente de sesión, `renderToBuffer(<MaintenanceReport …/>)`, sube con el cliente admin a `reportPath(org, client, order, version, locale)` (versión = máxima + 1), inserta `work_order_reports` y actualiza `work_orders.report_pdf_path`.
- `src/lib/pdf/maintenance-report.tsx` — documento `@react-pdf/renderer` A4 con encabezado (logo, organización, "Informe de mantenimiento", número), secciones en el orden de `ReportData`, "Fuera de rango" en `#B5473A`, marca de agua "BORRADOR" en `kind = "draft"`, pie con página `n / total`; textos según `locale` (es/en) con `defineCopy`.
- `src/app/api/v1/orders/[id]/report/route.ts` — `runtime = "nodejs"`, `dynamic = "force-dynamic"`; `POST` (asignado u `orders.view_all`; `Origin`) genera `draft` y responde `{ ok: true, data: { version } }`; `GET` (`reports.view_all`, asignado o P3) redirige 302 a una URL firmada de 5 minutos del último PDF; sin informe → 404.
- `tests/unit/report-pdf.test.tsx` — `// @vitest-environment node`; renderiza `MaintenanceReport` con un `ReportData` de ejemplo escrito en el test (sin fotos remotas) mediante `renderToBuffer` y afirma que el buffer empieza con `%PDF-` y mide más de 1000 bytes, en `es` y en `en`; además llama `keepSignedPhotos(["a.jpg", "b.jpg"], sign)` con un `sign` que lanza para `"a.jpg"` y resuelve `"https://example.test/b.jpg"` para `"b.jpg"`, afirma que devuelve `["https://example.test/b.jpg"]`, y renderiza `MaintenanceReport` con `photos: []` afirmando `%PDF-`.

**Done when**
- [ ] WHEN `MaintenanceReport` is rendered with the sample data in `es` and in `en` THE SYSTEM SHALL produce buffers that start with `%PDF-` and are larger than 1000 bytes.
- [ ] WHEN `keepSignedPhotos` receives two photo paths and signing fails for one of them THE SYSTEM SHALL return only the signed URL of the other, and `MaintenanceReport` rendered with no photos SHALL still produce a buffer that starts with `%PDF-`.
- [ ] WHEN `pnpm build` runs with `src/app/api/v1/orders/[id]/report/route.ts` THE SYSTEM SHALL exit 0.
- [ ] WHEN `src/lib/pdf/report-data.ts` is read THE SYSTEM SHALL not contain the column names `unit_cost`, `hourly_cost` or `labor_cost`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/report-pdf.test.tsx          # expect: exit 0, 0 failed
rc=0; grep -nE 'unit_cost|hourly_cost|labor_cost' src/lib/pdf/report-data.ts || rc=$?; test "$rc" -eq 1
                                                  # expect: exit 0 — 1 = sin coincidencias · 2 = error de grep, y eso falla
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 49: report-pdf"
git tag step-49-report-pdf
```

---

#### Step 50 — Recepción del cliente (remota y en sitio) y correos

**Do**
- `src/server/receptions/actions.ts` — `"use server"`; `requestReception(orderId)`: transición `completed → pending_acceptance` (`orders.execute`), `generateAndStoreReport(orderId, "draft")`, inserta notificaciones `email` `work_ready` para los usuarios del cliente con `work.accept` y para los contactos con `receives_reports` que tengan cuenta, con `payload = { subject, html, text }` producido por `renderNotice`, más notificaciones `in_app` para los mismos usuarios, y llama `deliverPendingNotifications`; `submitRemoteReception` y `submitOnsiteReception` según el endpoint crítico 3 de §5: suben la firma (data URL → PNG) con el cliente admin a `signaturePath(org, order, uuid)`, llaman `record_reception` / `record_onsite_reception`, y si la orden quedó `accepted` generan el informe `final`. Mensaje "Recepción registrada."
- `src/lib/email/templates/notice.tsx` — plantilla genérica de aviso con `@react-email/components` (logo por URL absoluta de `NEXT_PUBLIC_SITE_URL`, titular, cuerpo, botón, pie con el nombre de la organización), y `renderNotice({ title, body, ctaLabel, ctaUrl, organizationName })` que usa `render` de `@react-email/render` y devuelve `{ subject: title, html, text }`. Para `work_ready`: título "El trabajo <número> está listo para su recepción." / "Work order <number> is ready for your acceptance." y botón a `/portal/receptions/<id>`. La reutiliza el paso 54 para las cotizaciones.
- `src/app/(portal)/portal/receptions/[id]/page.tsx` — `requireClient("work.accept")`; resumen de la orden, enlace "Ver informe (borrador)" a `GET /api/v1/orders/<id>/report`, decisión (Aceptado / Aceptado con observaciones / Rechazado), comentario (obligatorio salvo "Aceptado": "Escriba sus observaciones."), `SignaturePad`, casilla "Solicitar el próximo mantenimiento preventivo". Orden de otro cliente → `notFound()`.
- `src/app/(app)/tech/orders/[id]/sign/page.tsx` — para el líder asignado: en `completed`, botón "Solicitar recepción"; en `pending_acceptance`, formulario de firma en sitio (nombre de quien recibe, decisión, comentario, `SignaturePad`) y el texto "También puede esperar la recepción remota del cliente."
- `tests/e2e/reception.spec.ts` — prueba 1 (remota): `completedOrder()` de `tests/e2e/helpers.ts`; técnico 1 abre `/tech/orders/<id>/sign`, "Solicitar recepción" → "Pendiente de recepción"; con la sesión del técnico 1 (`page.request`, que comparte sus cookies): `page.request.get("/api/v1/orders/<id>/report", { maxRedirects: 0 })` → 302; `page.request.get("/api/v1/orders/<id>/report")` (sigue la redirección a la URL firmada) → cuerpo que empieza con `%PDF-`; `page.request.post("/api/v1/orders/<id>/report", { headers: { Origin: "http://127.0.0.1:3100" } })` → 200 con `data.version >= 1`; `cliente.resp` ve la orden en "Trabajos por recibir" de `/portal`, abre la recepción, elige "Aceptado con observaciones" sin comentario → "Escriba sus observaciones."; con comentario y una firma dibujada con el mouse → "Recepción registrada."; `supabaseAdmin()` encuentra un `work_order_reports` `final` de esa orden; `cliente.jefe` abriendo la misma recepción → 404. Prueba 2 (en sitio): otra `completedOrder()`; técnico 1 solicita recepción, firma en sitio con el nombre "Ana Rojas" y "Aceptado" → estado "Recibida".

**Done when**
- [ ] WHEN the lead technician presses "Solicitar recepción" on a completed order THE SYSTEM SHALL show the status "Pendiente de recepción" and store a draft report.
- [ ] WHEN the lead technician then requests `GET /api/v1/orders/<id>/report` THE SYSTEM SHALL answer 302 to a signed URL whose body starts with `%PDF-`, and `POST /api/v1/orders/<id>/report` SHALL answer 200 with `data.version` of at least 1.
- [ ] WHEN `cliente.resp@demo.mmi.test` submits "Aceptado con observaciones" without a comment THE SYSTEM SHALL show "Escriba sus observaciones."
- [ ] WHEN the client responsible submits a decision with a comment and a drawn signature THE SYSTEM SHALL show "Recepción registrada." and store a `final` report for the order.
- [ ] WHEN `cliente.jefe@demo.mmi.test`, who lacks `work.accept`, opens the reception page THE SYSTEM SHALL render the not-found page.
- [ ] WHEN the lead technician records an on-site reception signed by "Ana Rojas" THE SYSTEM SHALL show the status "Recibida".

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/reception.spec.ts         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 50: reception-flow"
git tag step-50-reception-flow
```

---

#### Step 51 — Repuestos con costo separado

**Do**
`pnpm exec supabase migration new parts` con la parte de **§4.12** de `parts`, `part_costs`,
`work_order_parts`, `work_order_part_costs` y el trigger `private.snapshot_part_cost` (BEFORE y AFTER INSERT)
en SQL, más las políticas de la matriz. Archivos:
- la migración `parts`
- `supabase/tests/database/18_parts.test.sql` — como admin A crea el repuesto `FUS-10A` (precio 2500) y su costo (1200). Casos: líder A ve `parts` pero 0 filas de `part_costs` (no tiene `costs.view` ni `parts.view_cost`); admin A ve el costo; técnico 1, en una orden suya `in_progress`, inserta 2 unidades → `unit_price_at_time` igual al `sale_price` vigente y existe su `work_order_part_costs` con el `unit_cost` vigente; luego el admin cambia el precio y el costo, y la fila de la orden conserva los valores anteriores; técnico 1 → 0 filas de `work_order_part_costs`; técnico 2 insertando en esa orden → `'42501'`; `cliente.jefe` → 0 repuestos.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/app/(app)/parts/page.tsx` — `requireInternal("templates.edit")`; tabla código, nombre, unidad, precio de venta, moneda; columna "Costo unitario" solo si `can("costs.view") || can("parts.view_cost")`; formulario de alta/edición (el campo costo solo con esos permisos).
- `src/server/parts/actions.ts` — `"use server"`; `savePart` (inserta/actualiza `parts`; si viene `unitCost` y el usuario puede, upsert en `part_costs`), `deactivatePart`.

**Done when**
- [ ] WHEN the seeded leader selects from `part_costs` THE SYSTEM SHALL return 0 rows, while the seeded admin SHALL see the cost.
- [ ] WHEN the assigned technician adds a part to an in-progress order THE SYSTEM SHALL copy the current sale price into `unit_price_at_time` and the current cost into `work_order_part_costs`.
- [ ] WHEN the part's price and cost change afterwards THE SYSTEM SHALL keep the values stored on the order unchanged.
- [ ] WHEN the technician selects from `work_order_part_costs` THE SYSTEM SHALL return 0 rows, and an unassigned technician inserting into that order SHALL raise `42501`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0 and `pnpm build` SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
pnpm build               # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 51: parts"
git tag step-51-parts
```

---

#### Step 52 — Repuestos usados en el wizard

**Do**
- `src/server/tech/parts-actions.ts` — `"use server"`; `listParts(orderId)` (catálogo activo, sin costo), `addOrderPart(orderId, partId, quantity)` (zod: cantidad > 0 con hasta 2 decimales), `removeOrderPart(id)` (pone `is_active = false`); orden no `in_progress` → `FORBIDDEN` "La orden no está en progreso."
- `src/components/tech/parts-step.tsx` — `"use client"`; búsqueda por código o nombre, cantidad con teclado decimal, lista de repuestos usados (nombre × cantidad, unidad) con "Quitar"; nunca muestra costos ni precios.
- `src/components/tech/tech-wizard.tsx` — agrega el paso "Repuestos" entre "Actividades" y "Cierre", que renderiza `<PartsStep />`.
- `tests/e2e/tech-parts.spec.ts` — con `supabaseAdmin()` crea el repuesto `FUS-10A` "Fusible 10A" (precio 2500, costo 1200); con `startedOrder()`, técnico 1 abre "Repuestos", agrega 2 y ve "Fusible 10A × 2"; el texto de la página no contiene "1200" ni "2500"; "Quitar" lo saca de la lista tras recargar.

**Done when**
- [ ] WHEN the assigned technician adds 2 units of "Fusible 10A" THE SYSTEM SHALL list "Fusible 10A × 2" in the parts step after reload.
- [ ] WHEN the parts step is rendered THE SYSTEM SHALL not show the part's cost 1200 or sale price 2500.
- [ ] WHEN a used part is removed THE SYSTEM SHALL drop it from the list after reload.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/tech-parts.spec.ts        # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 52: tech-parts"
git tag step-52-tech-parts
```

---

#### Step 53 — Cotizaciones: esquema, impuestos y aprobación

**Do**
`pnpm exec supabase migration new quotes` con la parte de **§4.12** de `quotes`, `quote_items`,
`quote_approvals`, `work_authorizations`, las FKs de `work_orders`, el trigger `private.recalc_quote_totals`,
el número con `private.next_number(org, 'quote', 'COT')` en un trigger BEFORE INSERT, `public.decide_quote`,
`public.authorize_work` y el reemplazo de `private.validate_transition()` (con la verificación de cotización
aprobada), más las políticas de la matriz. Archivos:
- la migración `quotes`
- `supabase/tests/database/19_quotes.test.sql` — como líder A crea una cotización para el cliente 1 con `tax_rate` 13 de org A: ítems 2 × 1000 gravado y 1 × 500 exento → `subtotal`, `tax` y `total` iguales a los calculados en el propio test con la fórmula de §4.12; número con forma `COT-<año>-<6 dígitos>`; `cliente.jefe` no la ve en `draft` y sí al pasar a `sent`; `cliente.jefe` `decide_quote(…, 'approved', null)` → `approved` y, si está enlazada a una orden en `awaiting_approval`, la orden pasa a `approved` con `quote_id`; `cliente.resp` (sin `quotes.approve`) → `'MM012'`; una cotización con `valid_until` de ayer → `'MM009'`; editar ítems de una cotización enviada → `'MM010'`; `authorize_work` con `p_energized = true` sin autorizador → `'23514'`; con datos completos la orden pasa a `approved` con `authorization_id`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/lib/money/tax.ts` — `computeQuoteTotals(items: { quantity: number; unitPrice: number; isTaxExempt: boolean }[], taxRate: number)` con el mismo redondeo que el trigger (a 2 decimales, por suma); `formatMoney(amount, currency, locale)` con `Intl.NumberFormat` (`es-CR`, CRC con símbolo "₡").
- `tests/unit/tax.test.ts` — el mismo caso del test pgTAP (2 × 1000 gravado + 1 × 500 exento al 13 %) y un caso con decimales que exige redondeo; `formatMoney(1500, "CRC", "es")` contiene "₡".

**Done when**
- [ ] WHEN quote items 2 × 1000 taxable and 1 × 500 exempt are stored with a 13 % tax rate THE SYSTEM SHALL set `subtotal`, `tax` and `total` equal to the values computed in the test from the §4.12 formula, and `computeQuoteTotals` SHALL return the same three values.
- [ ] WHEN `cliente.jefe@demo.mmi.test` approves a sent quote linked to an order awaiting approval THE SYSTEM SHALL set the quote to `approved` and the order to `approved` with its `quote_id`.
- [ ] WHEN a client user without `quotes.approve` decides a quote THE SYSTEM SHALL raise `MM012`, and an expired quote SHALL raise `MM009`.
- [ ] WHEN `authorize_work` records energized work without a qualified authorizer THE SYSTEM SHALL raise `23514`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/tax.test.ts                  # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 53: quotes-schema"
git tag step-53-quotes-schema
```

---

#### Step 54 — Cotizaciones: UI interna y autorización directa

**Do**
- `src/server/quotes/actions.ts` — `"use server"`; `createQuote` (cliente, orden/equipo opcional, descripción, moneda, `validUntil` por defecto hoy + 15 días en America/Costa_Rica), `saveQuoteItems(quoteId, items[])`, `sendQuote(quoteId)` (exige `quotes.send`; `status = 'sent'`, `sent_at`; inserta notificaciones `in_app` y `email` `quote_pending` para los usuarios del cliente con `quotes.approve`, con `payload` de `renderNotice` — "Tiene una cotización nueva por aprobar: <número>." y botón a `/portal/quotes/<id>` — y llama `deliverPendingNotifications`), `authorizeWork(orderId, data)` → `rpc("authorize_work")` y transición a `approved`.
- `src/app/(app)/quotes/page.tsx` — `requireInternal("quotes.create")`; tabla número, cliente, orden, total (`formatMoney`), válida hasta, estado ("Borrador", "Enviada", "Aprobada", "Rechazada", "Vencida").
- `src/app/(app)/quotes/new/page.tsx` — formulario de cotización; con `?order=<id>` de una orden en "Esperando aprobación" ofrece además "Registrar autorización directa" (quién autoriza, fecha y hora, texto aceptado, evidencia opcional, "Trabajo energizado" que exige "Autorizador calificado").
- `src/app/(app)/quotes/[id]/page.tsx` — ítems editables en borrador (tipo, repuesto opcional, descripción, cantidad, precio, exento), totales calculados en vivo con `computeQuoteTotals` y luego los de la base; botón "Enviar al cliente" con `quotes.send`.
- `tests/e2e/quotes.spec.ts` — con `createCorrectiveOrder()` de `tests/e2e/helpers.ts` (orden correctiva en "Esperando aprobación"); líder A abre `/quotes/new?order=<id>`, crea la cotización, agrega 2 × 1000 gravado y 1 × 500 exento, y los totales mostrados coinciden con `computeQuoteTotals` importado en el test con ruta relativa (`../../src/lib/money/tax`, nunca `@/`: ver la *Resolution convention matrix* de §19.6); "Enviar al cliente" → estado "Enviada"; con otra `createCorrectiveOrder()`, "Registrar autorización directa" marcando "Trabajo energizado" sin autorizador muestra "Indique el autorizador calificado."; completo → `/orders/<id>` muestra "Aprobada".

**Done when**
- [ ] WHEN the seeded leader adds the items 2 × 1000 taxable and 1 × 500 exempt THE SYSTEM SHALL display the subtotal, tax and total returned by `computeQuoteTotals` for those items.
- [ ] WHEN "Enviar al cliente" is pressed THE SYSTEM SHALL show the status "Enviada" and create a `quote_pending` notification for each client user with `quotes.approve`.
- [ ] WHEN a direct authorization marked as energized work has no qualified authorizer THE SYSTEM SHALL show "Indique el autorizador calificado."
- [ ] WHEN a complete direct authorization is registered THE SYSTEM SHALL show the order status "Aprobada".

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/quotes.spec.ts            # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 54: quotes-ui"
git tag step-54-quotes-ui
```

---

#### Step 55 — PDF de cotización y aprobación en el portal

**Do**
- `src/lib/pdf/quote.tsx` — documento A4 con `registerPdfFonts()`/`pdfFontFamily` (paso 49): encabezado de la organización, número, cliente, descripción, tabla de ítems, subtotal, IVA, total, vigencia y la leyenda "Documento no fiscal. La factura electrónica se emite por el sistema de facturación de la empresa."
- `src/app/api/v1/quotes/[id]/pdf/route.ts` — `runtime = "nodejs"`, `dynamic = "force-dynamic"`; `GET`: lee la cotización con el cliente de sesión (RLS: `quotes.create` o P3 con `portal.quotes`; invisible → 404); si `pdf_path` es nulo, renderiza, sube con el cliente admin a `quotePdfPath(org, client, quote)` y guarda `pdf_path`; redirige 302 a una URL firmada de 5 minutos.
- `src/server/quotes/portal-actions.ts` — `"use server"`; `decideQuote(quoteId, decision, comment)`: zod (comentario obligatorio al rechazar: "Indique el motivo del rechazo."), `rpc("decide_quote")`; `MM009` → "Esta cotización venció. Solicite una nueva."; notifica `in_app` al creador de la cotización.
- `src/app/(portal)/portal/quotes/[id]/page.tsx` — `requireClient("portal.quotes")`; detalle, "Descargar PDF" (enlace a la ruta), y con `quotes.approve` los botones "Aprobar" y "Rechazar" con comentario; estado final visible.
- `tests/e2e/quote-approval.spec.ts` — con `sentQuote()` de `tests/e2e/helpers.ts` (cotización enviada al cliente 1 enlazada a una orden correctiva en "Esperando aprobación"); `cliente.jefe` la ve en "Cotizaciones por aprobar" de `/portal`; `request.get("/api/v1/quotes/<id>/pdf")` con su sesión sigue la redirección y recibe un cuerpo que empieza con `%PDF-`; "Rechazar" sin comentario muestra "Indique el motivo del rechazo."; "Aprobar" muestra "Aprobada" y la orden queda "Aprobada" (verificado con `supabaseAdmin()`); `cliente2.jefe` abre la cotización → 404; `cliente.resp` (sin `quotes.approve`) no ve los botones.

**Done when**
- [ ] WHEN `cliente.jefe@demo.mmi.test` requests the quote PDF THE SYSTEM SHALL redirect to a signed URL whose body starts with `%PDF-`.
- [ ] WHEN the quote is rejected without a comment THE SYSTEM SHALL show "Indique el motivo del rechazo."
- [ ] WHEN `cliente.jefe@demo.mmi.test` approves the quote THE SYSTEM SHALL show "Aprobada" and set the linked order to `approved`.
- [ ] WHEN `cliente2.jefe@demo.mmi.test` opens the quote THE SYSTEM SHALL render the not-found page, and `cliente.resp@demo.mmi.test` SHALL not see the approve and reject buttons.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/quote-approval.spec.ts    # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 55: quote-approval"
git tag step-55-quote-approval
```

---

#### Step 56 — Mano de obra, costos internos y registro de facturación

**Do**
`pnpm exec supabase migration new labor_costs` con la parte de **§4.12** de `user_cost_rates`,
`work_order_labor`, `work_order_labor_costs` (trigger `private.snapshot_labor_cost`), la vista
`order_cost_summary` y `billing_records`, más las políticas de la matriz. Archivos:
- la migración `labor_costs`
- `supabase/tests/database/20_costs.test.sql` — admin A fija la tarifa de técnico 1; líder A registra 3 horas de técnico 1 en una orden → existe `work_order_labor_costs` con la tarifa vigente; el admin cambia la tarifa y el registro conserva la anterior; admin A lee `order_cost_summary` y `labor_cost` es igual a horas × tarifa anterior calculado en el test; líder A, control A, técnico 1 y `cliente.jefe` leen 0 filas de `order_cost_summary`, `user_cost_rates` y `billing_records`; `audit_logs` de `user_cost_rates` invisibles para quien no tiene `costs.view`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/app/(app)/orders/[id]/costs/page.tsx` — `requireInternal("costs.view")`; precio de repuestos, costo de repuestos, costo de mano de obra, margen (precio − costos) con `formatMoney`; horas por técnico con formulario "Registrar horas" (`orders.assign`); tarifas por técnico editables.
- `src/server/costs/actions.ts` — `"use server"`; `setCostRate(userId, hourlyCost, currency)`, `addLabor(orderId, userId, hours)`, `addBillingRecord(orderId, amount, currency, externalInvoiceRef, billedOn)` (zod; referencia obligatoria; "Registro no fiscal").

**Done when**
- [ ] WHEN labor hours are recorded THE SYSTEM SHALL snapshot the technician's current hourly cost, and a later rate change SHALL not alter the stored snapshot.
- [ ] WHEN the seeded admin reads `order_cost_summary` THE SYSTEM SHALL return `labor_cost` equal to hours times the snapshotted rate.
- [ ] WHEN the seeded leader, control user, technician or a client user reads `order_cost_summary`, `user_cost_rates` or `billing_records` THE SYSTEM SHALL return 0 rows.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0 and `pnpm build` SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
pnpm build               # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 56: labor-costs"
git tag step-56-labor-costs
```

---

#### Step 57 — Vencimiento de cotizaciones y reintento de correos

**Do**
`pnpm exec supabase migration new quote_expiry` con `public.expire_quotes` (§4.12, comentario "paso 57"),
`revoke execute … from authenticated` y `grant … to service_role`. Archivos:
- la migración `quote_expiry`
- `supabase/tests/database/21_quote_expiry.test.sql` — una cotización `sent` con `valid_until = current_date - 1` y otra con `current_date` → `expire_quotes(current_date)` vence solo la primera y devuelve 1 (una fila creada por el test); segunda llamada → 0; una `draft` vencida no cambia; `authenticated` → `'42501'`.
- `src/app/api/cron/daily/route.ts` — además de las sugerencias llama `rpc("expire_quotes", { p_today })` y `deliverPendingNotifications(admin)` (paso 40), y responde `{ ok: true, data: { suggestions, expiredQuotes, emailsSent } }`.
- `tests/unit/cron-route.test.ts` — agrega `vi.mock("@/lib/email/send")` con `deliverPendingNotifications` que resuelve 2; con el secreto correcto afirma que `rpc` se llamó con `compute_preventive_suggestions` y con `expire_quotes`, y que la respuesta trae `expiredQuotes` y `emailsSent` iguales a lo devuelto por los mocks.
- `src/lib/supabase/database.types.ts` — `pnpm db:types` (la migración agrega `expire_quotes`, que el cron llama con `rpc` tipado).

La página `/billing` se construye en el paso 60 (este paso ya toca 5 archivos).

**Done when**
- [ ] WHEN `expire_quotes` runs THE SYSTEM SHALL set to `expired` only the sent quotes whose `valid_until` is before the given date, and a second run SHALL return 0.
- [ ] WHEN an authenticated user calls `expire_quotes` THE SYSTEM SHALL raise `42501`.
- [ ] WHEN `GET /api/cron/daily` runs with the correct secret THE SYSTEM SHALL call `compute_preventive_suggestions` and `expire_quotes` and return `suggestions`, `expiredQuotes` and `emailsSent` from their results.
- [ ] WHEN `pnpm db:test`, `pnpm test tests/unit/cron-route.test.ts` and `pnpm build` run THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm test tests/unit/cron-route.test.ts           # expect: exit 0, 0 failed
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 57: quote-expiry"
git tag step-57-quote-expiry
```

---

#### Step 58 — Viáticos: esquema

**Do**
`pnpm exec supabase migration new expenses` con el bloque **§4.13** (categorías con trigger de siembra y
relleno, `expenses`, `expense_receipts`, `expense_reviews`, `private.guard_expense_review` en SQL, el
trigger de corrección que pasa un gasto `rejected` editado a `corrected`), las políticas de la matriz y las
de Storage del bucket `expense-receipts` (lectura del autor, del líder de la orden con `expenses.approve` y del
rol `admin` con `expenses.approve`). Archivos:
- la migración `expenses`
- `supabase/tests/database/22_expenses.test.sql` — orden de org A con líder A como líder asignado y técnico 1 en la cuadrilla. Casos: org A tiene las 7 categorías sembradas; técnico 1 registra un gasto en esa orden → `lives_ok`; en una orden no asignada → `'42501'`; mismo `client_request_id` dos veces → `'23505'`; técnico 2 → 0 gastos de técnico 1; líder A revisa y aprueba → gasto `approved`; rechazo sin motivo → `'23514'`; admin A registra un gasto propio y lo revisa → `'MM003'`; control A revisando → `'42501'`; técnico 1 edita su gasto rechazado → `corrected`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN the assigned technician records an expense on their order THE SYSTEM SHALL accept it, and on an unassigned order it SHALL raise `42501`.
- [ ] WHEN the same `client_request_id` is submitted twice by one user THE SYSTEM SHALL raise `23505`.
- [ ] WHEN the order's lead with `expenses.approve` approves the expense THE SYSTEM SHALL set it to `approved`, and a user reviewing their own expense SHALL get `MM003`.
- [ ] WHEN a rejected expense is edited by its author THE SYSTEM SHALL set its status to `corrected`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 58: expenses-schema"
git tag step-58-expenses-schema
```

---

#### Step 59 — Viáticos del técnico

**Do**
- `src/lib/validation/expenses.ts` — `expenseSchema`: `workOrderId` uuid, `categoryId` uuid, `spentOn` fecha no futura, `vendor` opcional, `amount` > 0 con 2 decimales máximo, `currency` CRC|USD, `notes` opcional, `reimbursable`, `billable`, `clientRequestId` uuid; `reviewSchema` (`decision`, `reason` obligatorio si `rejected`).
- `src/server/expenses/actions.ts` — `"use server"`; `submitExpense` (inserta o, si ya existe por `client_request_id`, devuelve la existente; `23505` nunca llega al usuario), `requestReceiptUpload(expenseId)` (URL firmada a `receiptPath(org, order, uuid, "jpg")`), `attachReceipt`, `updateRejectedExpense`.
- `src/components/expenses/expense-form.tsx` — `"use client"`; react-hook-form + `zodResolver(expenseSchema)`; genera `clientRequestId` con `crypto.randomUUID()` una sola vez por formulario (reintentar no duplica); foto del comprobante con `compressImage`.
- `src/app/(app)/tech/expenses/page.tsx` — `requireInternal("expenses.create")`; mis gastos con estado ("Borrador", "Enviado", "Aprobado", "Rechazado" con motivo, "Corregido") y el formulario.
- `tests/unit/expenses-validation.test.ts`.

**Done when**
- [ ] WHEN `expenseSchema` parses an amount of 0 or with 3 decimals THE SYSTEM SHALL reject it with an error on `amount`.
- [ ] WHEN `expenseSchema` parses a `spentOn` date in the future THE SYSTEM SHALL reject it with an error on `spentOn`.
- [ ] WHEN `reviewSchema` parses a rejection without a reason THE SYSTEM SHALL reject it with an error on `reason`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/expenses-validation.test.ts  # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 59: expenses-tech"
git tag step-59-expenses-tech
```

---

#### Step 60 — Revisión y exportación de viáticos; facturación

**Do**
- `src/server/expenses/review-actions.ts` — `"use server"`; `reviewExpense(expenseId, decision, reason?)` inserta `expense_reviews` (el trigger aplica la decisión; `MM003` → "No puede aprobar un gasto propio."); al rechazar crea una notificación `in_app` `expense_returned` para el autor.
- `src/app/(app)/expenses/review/page.tsx` — `requireInternal("expenses.approve")`; gastos `submitted` y `corrected` visibles (RLS) con orden, técnico, categoría, fecha, monto, enlace firmado al comprobante, y botones "Aprobar" / "Rechazar" (motivo obligatorio).
- `src/app/api/v1/exports/expenses/route.ts` — `runtime = "nodejs"`; `GET ?format=csv|xlsx&from=&to=` con `expenses.export`; columnas en este orden: `numero_orden,categoria,fecha,proveedor,monto,moneda,estado,reembolsable,facturable,tecnico`; CSV con BOM UTF-8 y `Content-Disposition: attachment; filename="viaticos-<from>-<to>.csv"`; XLSX con `write-excel-file`.
- `src/app/(app)/billing/page.tsx` — `requireInternal("costs.view")`; órdenes `accepted` sin `billing_records` y registros existentes (referencia de factura externa, monto, fecha); formulario que llama `addBillingRecord` (paso 56) con la leyenda "Registro no fiscal: la factura electrónica se emite fuera de MMI."
- `tests/e2e/expenses.spec.ts` — con `createPreventiveOrder({ lead: USERS.leader, crew: [USERS.tech1] })` de `tests/e2e/helpers.ts` (orden programada con el líder A como líder asignado y técnico 1 en la cuadrilla); técnico 1 registra un gasto "Peajes" de 1500 desde `/tech/expenses`; líder A lo rechaza sin motivo y ve "Indique el motivo del rechazo."; con motivo → técnico 1 ve "Rechazado" y el motivo; técnico 1 lo corrige → líder A lo aprueba → técnico 1 ve "Aprobado"; admin A descarga `/api/v1/exports/expenses?format=csv&from=<hoy>&to=<hoy>` y la primera línea (sin BOM) es exactamente el encabezado de columnas de arriba; técnico 1 → la misma URL responde 403; admin A abre `/billing` y ve "Registro no fiscal: la factura electrónica se emite fuera de MMI."

**Done when**
- [ ] WHEN the order's lead rejects an expense without a reason THE SYSTEM SHALL show "Indique el motivo del rechazo.", and with a reason the author SHALL see "Rechazado" and the reason.
- [ ] WHEN the author corrects the rejected expense and the lead approves it THE SYSTEM SHALL show "Aprobado" to the author.
- [ ] WHEN the seeded admin downloads the CSV export THE SYSTEM SHALL return a first line equal to `numero_orden,categoria,fecha,proveedor,monto,moneda,estado,reembolsable,facturable,tecnico`.
- [ ] WHEN the seeded technician requests the export THE SYSTEM SHALL respond 403.
- [ ] WHEN the seeded admin opens `/billing` THE SYSTEM SHALL show "Registro no fiscal: la factura electrónica se emite fuera de MMI."

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/expenses.spec.ts          # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 60: expenses-review"
git tag step-60-expenses-review
```

---

#### Step 61 — Vida útil de componentes

**Do**
- `src/lib/lifespan/compute.ts` — `lifespanStatus({ installedOn, lifeReferenceDate, expectedLifeYears, today, warnPct, criticalPct })`: referencia = `lifeReferenceDate ?? installedOn`; sin referencia o sin vida → `{ level: "unknown" }`; `pctConsumed` = días transcurridos / (vida × 365.25) × 100 redondeado a 1 decimal; `estimatedReplacement` = referencia + vida; nivel `green` < `warnPct` ≤ `yellow` < `criticalPct` ≤ `red`; `levelLabel` es/en ("Verde – en vida útil", "Amarillo – planificar reemplazo", "Rojo – reemplazo recomendado", "Sin datos").
- `tests/unit/lifespan.test.ts` — casos en el borde de cada umbral (70 y 90 por defecto), sin datos, y referencia por `lifeReferenceDate` cuando existe.
- `src/server/components/replace-actions.ts` — `"use server"`; `replaceComponent(componentId, replacedOn, reason, evidencePath?)` → `rpc("replace_component")`; exige `equipment.edit`.
- `src/app/(app)/equipment/[id]/components/page.tsx` — `requireInternal("equipment.view")`; componentes con instalado, vida, % consumido, reemplazo estimado y semáforo (texto + color de §7, nunca solo color); "Agregar componente" (`addEquipmentComponent`, paso 32) y "Registrar reemplazo" con `equipment.edit`; historial de reemplazos.
- `tests/e2e/components.spec.ts` — admin A agrega al equipo `TR-001` el componente "Aceite dieléctrico" instalado hace 9 años y 6 meses con vida 10 años → la fila muestra "Rojo – reemplazo recomendado"; "Registrar reemplazo" con fecha de hoy y motivo → la fila muestra "Verde – en vida útil" y el historial lista el reemplazo.

**Done when**
- [ ] WHEN `lifespanStatus` computes exactly 70 % and exactly 90 % consumed with the default thresholds THE SYSTEM SHALL return `yellow` and `red` respectively, and below 70 % it SHALL return `green`.
- [ ] WHEN `lifespanStatus` receives no reference date or no expected life THE SYSTEM SHALL return `unknown`.
- [ ] WHEN a component installed 9 years and 6 months ago with a 10-year life is added THE SYSTEM SHALL show "Rojo – reemplazo recomendado".
- [ ] WHEN its replacement is registered today THE SYSTEM SHALL show "Verde – en vida útil" and list the replacement in the history.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/lifespan.test.ts             # expect: exit 0, 0 failed
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/components.spec.ts        # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 61: lifespan"
git tag step-61-lifespan
```

---

#### Step 62 — Calificaciones y reclamos: esquema

**Do**
`pnpm exec supabase migration new quality` con el bloque **§4.14** (triggers `private.guard_rating`, el de
folio/`due_at`/`client_id` de reclamos y uno que registra en `complaint_events` cada cambio de `status` o
`assigned_to` y notifica `in_app` `complaint_assigned` al asignado), más las políticas de la matriz.
Archivos:
- la migración `quality`
- `supabase/tests/database/23_quality.test.sql` — sobre una orden del cliente 1 en `accepted` (como `postgres`): `cliente.jefe` califica 5 → `lives_ok`; segunda calificación → `'23505'`; en una orden `in_progress` → `'MM002'`; `update` de la calificación → `'MM010'`; técnico 1 → 0 calificaciones y 0 reclamos; `cliente.jefe` presenta un reclamo → `folio` con forma `RC-<año>-<6 dígitos>` y `due_at = created_at + complaint_target_hours` de org A; `cliente2.jefe` → 0 reclamos del cliente 1; admin A asigna el reclamo al líder A y cambia a `in_review` → existen dos filas en `complaint_events` y una notificación `complaint_assigned` del líder.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN a client user rates an accepted order of their client THE SYSTEM SHALL store the rating, and a second rating by the same user SHALL raise `23505`.
- [ ] WHEN a rating targets an order that is not accepted THE SYSTEM SHALL raise `MM002`, and updating a rating SHALL raise `MM010`.
- [ ] WHEN a client user files a complaint THE SYSTEM SHALL assign a folio matching `RC-<year>-<6 digits>` and a `due_at` equal to creation time plus the organization's target hours.
- [ ] WHEN the seeded technician selects ratings or complaints THE SYSTEM SHALL return 0 rows.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 62: quality-schema"
git tag step-62-quality-schema
```

---

#### Step 63 — Calificaciones y reclamos: UI

**Do**
- `src/server/quality/actions.ts` — `"use server"`; `rateService(orderId, score, comment?)`, `fileComplaint(orderId, category, description)` (descripción mínima 10), `assignComplaint(id, userId)`, `changeComplaintStatus(id, status, note)`; exigen los permisos de la matriz.
- `src/app/(portal)/portal/orders/[id]/rate/page.tsx` — `requireClient("ratings.create")`; orden `accepted` del cliente (si no → `notFound()`); calificación 1–5 como grupo de radio accesible ("1 – Muy malo" … "5 – Excelente"), comentario; sección "¿Tuvo un problema?" con el formulario de reclamo (categoría, descripción); mensajes "Gracias por su calificación." y "Reclamo registrado con el folio <folio>."
- `src/app/(app)/complaints/page.tsx` — `requireInternal("complaints.manage")`; folio, cliente, orden, categoría, estado, vence (en `--destructive` con texto "Vencido" si `due_at` pasó).
- `src/app/(app)/complaints/[id]/page.tsx` — detalle, línea de tiempo de `complaint_events`, asignación y cambio de estado con nota.
- `tests/e2e/quality.spec.ts` — con `acceptedOrder()` de `tests/e2e/helpers.ts`; `cliente.jefe` abre `/portal/orders/<id>/rate`, elige 4 y ve "Gracias por su calificación."; presenta un reclamo y ve "Reclamo registrado con el folio RC-"; admin A ve el folio en `/complaints`, lo asigna al líder A y cambia a "En revisión"; la línea de tiempo muestra el cambio; técnico 1 abre `/complaints` → 404.

**Done when**
- [ ] WHEN `cliente.jefe@demo.mmi.test` rates an accepted order with 4 THE SYSTEM SHALL show "Gracias por su calificación."
- [ ] WHEN the client files a complaint THE SYSTEM SHALL show "Reclamo registrado con el folio" followed by a folio starting with `RC-`.
- [ ] WHEN the seeded admin assigns the complaint and sets it to "En revisión" THE SYSTEM SHALL show that change in the complaint timeline.
- [ ] WHEN the seeded technician opens `/complaints` THE SYSTEM SHALL render the not-found page.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/quality.spec.ts           # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 63: quality-ui"
git tag step-63-quality-ui
```

---

#### Step 64 — Vistas de analítica

**Do**
`pnpm exec supabase migration new analytics` con las 6 vistas de **§4.15** escritas en SQL (todas
`with (security_invoker = on)`, columnas en español con exactamente los nombres y el orden listados,
filtradas por `analytics.export`; `analytics_costos` lee de `order_cost_summary`; `semaforo` de
`analytics_vida_util` con los umbrales de la organización) y `grant select … to authenticated`. Archivos:
- la migración `analytics`
- `supabase/seed.sql` — agregar los datos de demo del punto 6 de §4 *Seed data* (orden preventiva aceptada de org A con resultados, un repuesto usado con código `DEMO-ACEITE-1L` —nunca `FUS-10A`, que crean los pasos 51 y 52— y una calificación).
- `supabase/tests/database/24_analytics.test.sql` — casos: admin A lee filas de cada vista y todas con `organizacion = 'Demo Mantenimiento'`; admin B no ve filas de org A; líder A (sin `analytics.export`) → 0 filas en todas; un rol personalizado creado en el test con `analytics.export` pero sin `costs.view` ve `analytics_ordenes` y 0 filas de `analytics_costos`; `select column_name from information_schema.columns where table_name like 'analytics\_%' and table_name <> 'analytics_costos' and column_name ~ '(costo|margen)'` → vacío; el número de filas de `analytics_mediciones` con `fuera_de_rango` es igual al de `work_order_results` con `is_out_of_range` de org A (ambos contados en el test).
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.

**Done when**
- [ ] WHEN the seeded admin selects from each `analytics_*` view THE SYSTEM SHALL return only rows whose `organizacion` is "Demo Mantenimiento".
- [ ] WHEN a user without `analytics.export` selects from the views THE SYSTEM SHALL return 0 rows.
- [ ] WHEN a user with `analytics.export` but without `costs.view` selects from `analytics_costos` THE SYSTEM SHALL return 0 rows.
- [ ] WHEN `information_schema.columns` is queried for analytics views other than `analytics_costos` THE SYSTEM SHALL find no column whose name contains `costo` or `margen`.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0
pnpm db:types            # expect: exit 0
pnpm typecheck           # expect: exit 0
pnpm lint                # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 64: analytics-views"
git tag step-64-analytics-views
```

---

#### Step 65 — Dashboards

**Do**
- `src/components/charts/chart-palette.ts` — `paletteFor(n)` devuelve los primeros `n` colores de `tokens.light.chartSeries` (o `dark`), repitiendo en orden si `n` supera la paleta.
- `src/components/charts/orders-by-status.tsx` — `"use client"`; `BarChart` de recharts con `paletteFor`, etiquetas de eje con `statusLabel`, `aria-label` descriptivo y una tabla visualmente oculta (`sr-only`) con los mismos datos.
- `src/server/analytics/queries.ts` — funciones de servidor (no acciones) que leen las vistas con el cliente de sesión: `ordersByStatus(from, to)`, `outOfRangeLast30Days()`, `overduePreventives()`, `averageRating(from, to)`, `pendingQuotes()`, `openFaultReports()` (de `fault_reports` con `fault_reports.manage`).
- `src/app/(app)/dashboard/page.tsx` — reemplaza el contenido del paso 6: con `analytics.export`, tarjetas de indicadores (órdenes por estado, preventivos vencidos, mediciones fuera de rango en 30 días, calificación promedio, cotizaciones pendientes) y el gráfico; con `fault_reports.manage`, la lista "Reportes de falla abiertos" con el enlace "Crear orden correctiva" a `/orders/new?kind=corrective&fault=<id>&equipment=<equipo>`; sin esos permisos, "Mis pendientes" (órdenes asignadas). Cada tarjeta enlaza a su lista filtrada.
- `tests/unit/chart-palette.test.ts` — `paletteFor(3)` es igual a los tres primeros de `tokens.light.chartSeries`; `paletteFor(tokens.light.chartSeries.length + 2)` repite desde el primero; cada color devuelto existe en `tokens.light.chartSeries`.

**Done when**
- [ ] WHEN `paletteFor(3)` is called THE SYSTEM SHALL return the first three colors of `tokens.light.chartSeries` in order.
- [ ] WHEN `paletteFor` is asked for more colors than the palette has THE SYSTEM SHALL repeat the palette from its first color.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.
- [ ] WHEN `pnpm test:e2e tests/e2e/shell.spec.ts` runs after this change THE SYSTEM SHALL still exit 0 with the seeded admin on `/dashboard`.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/chart-palette.test.ts        # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/shell.spec.ts             # expect: exit 0 — el gate del paso 6 sigue verde con el dashboard real
```

**Checkpoint**
```bash
git add -A && git commit -m "step 65: dashboards"
git tag step-65-dashboards
```

---

#### Step 66 — Exportaciones CSV y XLSX de analítica

**Do**
- `src/lib/export/serialize.ts` — `toCsv(columns: string[], rows: Record<string, unknown>[])`: BOM UTF-8, separador `,`, fin de línea `\r\n`, comillas dobles cuando el valor contiene `,`, `"`, salto de línea o empieza con `=`, `+`, `-`, `@` (en ese caso además antepone `'` para neutralizar fórmulas); fechas ISO; `null` → vacío. `toXlsx(columns, rows)` con `write-excel-file` → `Buffer`.
- `src/app/api/v1/exports/[view]/route.ts` — `runtime = "nodejs"`; `view` ∈ `ordenes`, `mediciones`, `gastos`, `vida_util`, `calificaciones`, `costos` (→ `analytics_<view>`; otro → 404); exige `analytics.export` (403); `?format=csv|xlsx` (otro → 422); columnas en el orden de §4.15; `Content-Disposition: attachment; filename="<view>-<AAAA-MM-DD>.<ext>"`.
- `tests/unit/export-serialize.test.ts` — `// @vitest-environment node`; escapado de comas, comillas y saltos; neutralización de `=SUM(A1)`; BOM presente; `toXlsx` devuelve un buffer que empieza con los bytes `PK`.
- `tests/e2e/exports.spec.ts` — admin A descarga `/api/v1/exports/ordenes?format=csv` y la primera línea (sin BOM) es exactamente `organizacion,numero,tipo,estado,prioridad,cliente,sede,provincia,programada,inicio,fin,tecnico_lider`; `?format=xlsx` responde con `content-type` que contiene `spreadsheetml`; `/api/v1/exports/inexistente?format=csv` → 404; líder A → 403.

**Done when**
- [ ] WHEN `toCsv` serializes a value containing a comma, a quote and a line break THE SYSTEM SHALL quote it and double the inner quotes, and a value starting with `=` SHALL be prefixed with `'`.
- [ ] WHEN the seeded admin exports `ordenes` as CSV THE SYSTEM SHALL return a first line equal to `organizacion,numero,tipo,estado,prioridad,cliente,sede,provincia,programada,inicio,fin,tecnico_lider`.
- [ ] WHEN an unknown view is requested THE SYSTEM SHALL respond 404, and the seeded leader SHALL get 403.
- [ ] WHEN `format=xlsx` is requested THE SYSTEM SHALL respond with a spreadsheetml content type.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/export-serialize.test.ts     # expect: exit 0, 0 failed
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e tests/e2e/exports.spec.ts           # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 66: exports"
git tag step-66-exports
```

---

#### Step 67 — Matriz RLS completa

**Do**
Tres archivos pgTAP que recorren el esquema **dinámicamente** (sin listas de tablas escritas a mano que se
desactualicen):
- `supabase/tests/database/90_rls_enabled.test.sql` — `is_empty` de `select tablename from pg_tables where schemaname = 'public' and not rowsecurity`; `is_empty` de las tablas públicas sobre las que `has_table_privilege('anon', …, 'select')` es verdadero; `is_empty` de las vistas `analytics_%` y `order_cost_summary` cuyo `reloptions` no contiene `security_invoker=on`; `is_empty` de las funciones `security definer` del esquema `public` sin `search_path` fijado (`proconfig`).
- `supabase/tests/database/91_isolation_matrix.test.sql` — una función temporal del test recorre cada tabla de `public` con columna `organization_id` y, autenticado como admin B, cuenta filas con `organization_id` de org A: `is_empty` de las tablas con conteo > 0; lo mismo como `cliente2.jefe` para las tablas con columna `client_id` y filas del cliente 1; y como técnico 2 para las tablas con columna `work_order_id` y filas de una orden asignada solo a técnico 1 (creada en el test).
- `supabase/tests/database/92_costs_matrix.test.sql` — para el líder A, control A, técnico 1, `cliente.jefe` y `cliente.resp`: 0 filas en `part_costs`, `work_order_part_costs`, `user_cost_rates`, `work_order_labor_costs`, `order_cost_summary`, `billing_records` y `analytics_costos`, con datos de costo creados en el test como `postgres`; el admin A ve filas en todas.

**Done when**
- [ ] WHEN `90_rls_enabled.test.sql` runs THE SYSTEM SHALL find no public table without RLS, no public table readable by `anon`, and no analytics view without `security_invoker=on`.
- [ ] WHEN `91_isolation_matrix.test.sql` runs as the admin of org B THE SYSTEM SHALL find 0 rows of org A in every public table that has `organization_id`.
- [ ] WHEN the same file runs as `cliente2.jefe@demo.mmi.test` and as an unassigned technician THE SYSTEM SHALL find 0 rows of client 1 and 0 rows of the other technician's order respectively.
- [ ] WHEN `92_costs_matrix.test.sql` runs THE SYSTEM SHALL find 0 cost rows for the leader, control, technician and client users, and rows for the admin.
- [ ] WHEN `pnpm db:test` runs THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm db:reset            # expect: exit 0
pnpm db:test             # expect: exit 0 — incluye 90, 91 y 92
```

**Checkpoint**
```bash
git add -A && git commit -m "step 67: rls-matrix"
git tag step-67-rls-matrix
```

---

#### Step 68 — Rate limiting del login

**Do**
`pnpm exec supabase migration new rate_limits` con el bloque **§4.16**. Archivos:
- la migración `rate_limits`
- `supabase/tests/database/25_rate_limits.test.sql` — como `service_role` (`set local role service_role`): `hit_rate_limit('t', 2, 60)` tres veces → `true`, `true`, `false`; otra clave → `true`; como `authenticated` → `throws_ok … '42501'`; `authenticated` `select` de `rate_limits` → `'42501'`.
- `src/lib/supabase/database.types.ts` — `pnpm db:types`.
- `src/lib/rate-limit.ts` — `checkRateLimit(key, limit, windowSeconds): Promise<boolean>` con `createSupabaseAdminClient().rpc("hit_rate_limit", …)`; si el RPC falla registra un aviso con `console.warn` (se queda así: `rate-limit.ts` no vuelve a editarse) y **permite** la solicitud (decisión: disponibilidad del login sobre bloqueo ante fallas de la base; §20.3).
- `src/app/(auth)/login/actions.ts` — antes de `signInWithPassword`: `checkRateLimit("login:" + ip + ":" + email, 10, 60)` con `ip` de `x-forwarded-for` (primer valor) o `x-real-ip` de `headers()`; bloqueado → `fail("RATE_LIMITED", "Demasiados intentos. Espere un minuto e intente de nuevo.")`.

**Done when**
- [ ] WHEN `hit_rate_limit` is called three times with a limit of 2 in one window THE SYSTEM SHALL return true, true and false.
- [ ] WHEN an authenticated user calls `hit_rate_limit` or reads `rate_limits` THE SYSTEM SHALL raise `42501`.
- [ ] WHEN the login action is blocked by `checkRateLimit` THE SYSTEM SHALL return `RATE_LIMITED` with "Demasiados intentos. Espere un minuto e intente de nuevo." without calling `signInWithPassword`.
- [ ] WHEN `pnpm db:test` runs and `pnpm test:e2e tests/e2e/auth-login.spec.ts` runs again THE SYSTEM SHALL exit 0 on both.

**Verify**
```bash
pnpm db:reset                                     # expect: exit 0
pnpm db:test                                      # expect: exit 0
pnpm db:types                                     # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm lint                                         # expect: exit 0
pnpm test:e2e tests/e2e/auth-login.spec.ts        # expect: exit 0 — el login normal no se bloquea
```

**Checkpoint**
```bash
git add -A && git commit -m "step 68: rate-limit"
git tag step-68-rate-limit
```

---

#### Step 69 — Logging estructurado y páginas de error

**Do**
- `src/lib/log.ts` — `log(level, event, fields?)` escribe una línea JSON `{ ts, level, event, ...fields }` a `console.log`/`console.error`; respeta `logEnv().LOG_LEVEL`; redacta (`"[REDACTED]"`) cualquier clave que coincida con `/password|token|secret|key|authorization|cookie/i`, también anidada; `requestId()` con `crypto.randomUUID()`.
- `src/app/error.tsx` — `"use client"`; eyebrow "ERROR", titular "Algo salió mal.", texto "Intente de nuevo. Si el problema continúa, contacte a su administrador." con el `digest` si existe, y botón "Reintentar" que llama `reset()`; nunca muestra `error.message`.
- `src/app/global-error.tsx` — `"use client"`; mismo contenido con `<html lang="es"><body>`.
- `src/instrumentation.ts` — `export async function onRequestError(error, request, context)` que llama `log("error", "request.error", { path: request.path, method: request.method, routeType: context.routeType, digest })`; `export function register() {}`.
- `tests/unit/log.test.ts` — `// @vitest-environment node`; espía `console.log`; la salida es JSON válido con `level` y `event`; `{ password: "x", nested: { apiKey: "y" } }` sale redactado; con `LOG_LEVEL=warn` un `info` no escribe nada.

**Done when**
- [ ] WHEN `log("info", "x", { password: "p", nested: { apiKey: "k" } })` runs THE SYSTEM SHALL write one JSON line where both values are `"[REDACTED]"`.
- [ ] WHEN `LOG_LEVEL` is `warn` THE SYSTEM SHALL write nothing for an `info` call.
- [ ] WHEN `pnpm build` runs with `src/instrumentation.ts`, `src/app/error.tsx` and `src/app/global-error.tsx` THE SYSTEM SHALL exit 0.
- [ ] WHEN `pnpm smoke /api/health=200 /=307` runs after the build THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/log.test.ts                  # expect: exit 0, 0 failed
pnpm build                                        # expect: exit 0
pnpm smoke /api/health=200 /=307                  # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 69: observability"
git tag step-69-observability
```

---

#### Step 70 — Cabeceras de seguridad, Vercel y guía de despliegue

**Do**
- `next.config.ts` — agregar `async headers()` para `"/(.*)"`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`; y `outputFileTracingIncludes: { "/api/v1/orders/[id]/report": ["./src/app/fonts/**"], "/api/v1/quotes/[id]/pdf": ["./src/app/fonts/**"] }` para que la fuente del PDF viaje con la función. Conserva `cacheComponents: false`, `poweredByHeader: false` y el plugin de next-intl.
- `vercel.json` — `{ "$schema": "https://openapi.vercel.sh/vercel.json", "crons": [{ "path": "/api/cron/daily", "schedule": "0 12 * * *" }] }` (12:00 UTC = 06:00 en Costa Rica; Vercel envía `Authorization: Bearer $CRON_SECRET` cuando la variable existe en el proyecto).
- `tests/unit/vercel-config.test.ts` — `// @vitest-environment node`; `vercel.json` tiene un cron con `path` `/api/cron/daily` y existe `src/app/api/cron/daily/route.ts`; importa la configuración de `next.config.ts`, llama `headers()` y encuentra las cinco cabeceras; `cacheComponents` es `false`.
- `docs/DEPLOYMENT.md` — en español, con los encabezados `## Variables de entorno` (tabla de §10 con el entorno donde vive cada una), `## Supabase` (proyectos staging y producción en `us-east-1`, plan Pro con PITR, `supabase link` y `supabase db push`), `## Vercel` (proyecto, Node 24.x, variables por entorno), `## Cron`, `## Correo` (dominio verificado en Resend con SPF y DKIM por organización), `## Migraciones` (expandir → desplegar → contraer) y `## Reversión`.

**Done when**
- [ ] WHEN `pnpm test tests/unit/vercel-config.test.ts` runs THE SYSTEM SHALL assert the cron path `/api/cron/daily`, the existence of its route file, the five security headers and `cacheComponents: false`.
- [ ] WHEN `docs/DEPLOYMENT.md` is read THE SYSTEM SHALL contain the headings `## Variables de entorno`, `## Supabase`, `## Vercel`, `## Cron`, `## Correo`, `## Migraciones` and `## Reversión`.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL exit 0.
- [ ] WHEN `pnpm smoke /api/health=200 /=307` runs after the build THE SYSTEM SHALL exit 0.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm test tests/unit/vercel-config.test.ts        # expect: exit 0, 0 failed
missing=0; for h in '## Variables de entorno' '## Supabase' '## Vercel' '## Cron' '## Correo' '## Migraciones' '## Reversión'; do grep -qxF "$h" docs/DEPLOYMENT.md || missing=1; done; test "$missing" -eq 0
                                                  # expect: exit 0
pnpm build                                        # expect: exit 0
pnpm smoke /api/health=200 /=307                  # expect: exit 0
```

**Checkpoint**
```bash
git add -A && git commit -m "step 70: deploy-config"
git tag step-70-deploy-config
```

---

#### Step 71 — E2E de flujos integrales, aislamiento y accesibilidad básica

**Do**
- `tests/e2e/full-preventive.spec.ts` — todo por la interfaz: líder A crea una preventiva para `TR-001` con técnico 1 líder; técnico 1 completa seguridad, checklist (todas las mediciones dentro de rango), una foto por paso con foto requerida, una actividad, finaliza y solicita recepción; `cliente.resp` acepta con firma en el portal; `GET /api/v1/orders/<id>/report` como líder A redirige a un PDF que empieza con `%PDF-`; `/equipment/<id>/history` lista la orden como "Recibida".
- `tests/e2e/full-corrective.spec.ts` — `cliente.jefe` reporta una falla de `TR-002`; líder A la ve en "Reportes de falla abiertos" de `/dashboard`, crea la orden correctiva desde el enlace con técnico 2 como líder asignado, la pasa a "Esperando aprobación", crea y envía una cotización; `cliente.jefe` la aprueba; la orden queda "Aprobada"; control A la pasa a "Programada"; técnico 2 la ejecuta (seguridad, checklist, cierre, solicitud de recepción) y `cliente.resp` la recibe.
- `tests/e2e/isolation.spec.ts` — admin B abre `/clients/cccccccc-0000-4000-8000-000000000001`, `/equipment/eeeeeeee-0000-4000-8000-000000000001` y `/orders/<orden de org A>` → 404 en las tres; `cliente2.jefe` abre `/portal/quotes/<cotización del cliente 1>` → 404; con `supabaseAs(USERS.adminB)` un `select` directo de `clients` filtrado por el id de Hospital Central devuelve 0 filas; técnico 2 abre `/tech/orders/<orden solo de técnico 1>` → 404.
- `tests/e2e/a11y.spec.ts` — verificación propia, sin librería: en `/login`, `/dashboard`, `/tech/orders/<id>` y `/portal` a 375 px: exactamente un `h1`; todo `input`, `select` y `textarea` visible tiene nombre accesible (`getByRole` con `name` o `aria-label`); toda `img` tiene `alt`; todo botón y enlace interactivo visible mide al menos 44 px de alto en `/tech` y en la navegación inferior; recorrer con `Tab` lleva el foco al enlace "Saltar al contenido" primero; sin scroll horizontal.

**Done when**
- [ ] WHEN the full preventive flow runs through the UI THE SYSTEM SHALL end with the order "Recibida" and a final report PDF starting with `%PDF-`.
- [ ] WHEN the full corrective flow runs from a client fault report THE SYSTEM SHALL end with the order accepted after quote approval, scheduling and execution.
- [ ] WHEN the admin of org B or `cliente2.jefe@demo.mmi.test` opens URLs of org A or client 1 records THE SYSTEM SHALL render the not-found page, and direct API selects SHALL return 0 rows.
- [ ] WHEN `/login`, `/dashboard`, a technician order page and `/portal` are checked at 375 px THE SYSTEM SHALL have one `h1`, accessible names on every form control, `alt` on every image, the skip link as first focus and no horizontal scroll.
- [ ] WHEN `pnpm test:e2e` runs the whole suite THE SYSTEM SHALL exit 0 with 0 failed.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm typecheck                                    # expect: exit 0
pnpm db:reset                                     # expect: exit 0
pnpm test:e2e                                     # expect: exit 0, 0 failed — toda la suite E2E
```

**Checkpoint**
```bash
git add -A && git commit -m "step 71: e2e-flows"
git tag step-71-e2e-flows
```

---

#### Step 72 — Documentación final del producto

**Do**
- `docs/PRD.md` — en español: visión, usuarios, objetivos y no-objetivos de §1, módulos por épica, métricas de éxito; encabezados `## Visión`, `## Usuarios`, `## Alcance v1`, `## Fuera de alcance`, `## Métricas`.
- `docs/ACCEPTANCE.md` — un encabezado por épica (`## Épica 1 — Base` … `## Épica 9 — Analítica y puesta en marcha`, con los nombres de la tabla de épicas de §9) con sus criterios de aceptación de épica y el comando que los prueba; sección final `## Lista previa al lanzamiento` con la lista manual de §20.1.
- `docs/DATA_DICTIONARY.md` — una sección `### <tabla>` por cada tabla y vista del esquema `public`, con columnas, tipo, descripción y política RLS resumida; se escribe leyendo las migraciones reales.
- `tests/unit/docs.test.ts` — `// @vitest-environment node`; los encabezados de `PRD.md`; los nueve `## Épica N` de `ACCEPTANCE.md` (N de 1 a 9); y que **cada** nombre extraído con la expresión `/create (?:table|view) public\.(\w+)/g` de todos los archivos de `supabase/migrations/` aparece como `### <nombre>` en `DATA_DICTIONARY.md` (propiedad, sin conteo escrito a mano).

**Done when**
- [ ] WHEN `pnpm test tests/unit/docs.test.ts` runs THE SYSTEM SHALL assert that every table and view created in `supabase/migrations/` has a `### <name>` section in `docs/DATA_DICTIONARY.md`.
- [ ] WHEN the same test reads `docs/ACCEPTANCE.md` THE SYSTEM SHALL find the nine headings `## Épica 1` to `## Épica 9`.
- [ ] WHEN the same test reads `docs/PRD.md` THE SYSTEM SHALL find the headings `## Visión`, `## Usuarios`, `## Alcance v1`, `## Fuera de alcance` and `## Métricas`.
- [ ] WHEN `pnpm test` runs the whole unit suite THE SYSTEM SHALL exit 0 with 0 failed.

**Verify**
```bash
pnpm lint                                         # expect: exit 0
pnpm test tests/unit/docs.test.ts                 # expect: exit 0, 0 failed
pnpm test                                         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -A && git commit -m "step 72: docs"
git tag step-72-docs
```

---

### 9.1 Parity and cutover

NOT APPLICABLE — greenfield build, no system is being replaced.

---

## 10. Environment Setup

### Prerequisites
| Tool | Version | Check |
|---|---|---|
| Node.js | 24.x (LTS; `.nvmrc` = `24`, `engines.node` = `24.x`) | `node -v` |
| pnpm | 12.26.0 — `npm install -g --allow-scripts=pnpm pnpm@12.26.0` (Corepack no se usa; sin `--allow-scripts=pnpm` el npm actual bloquea los scripts de instalación y el binario queda como stub sin shebang) | `pnpm -v` |
| git | cualquiera reciente | `git --version` |
| rsync | cualquiera (viene con macOS; en Linux `apt-get install rsync`) | `rsync --version` |
| Docker Desktop u OrbStack | motor en ejecución (lo exige `supabase start`, desde el paso 9) | `docker info` |

**Docker es obligatorio solo desde el paso 9.** Los pasos 1–8 y todo el Bootstrap funcionan sin Docker. Si
`docker info` falla, los scripts `pnpm db:*` (§19.6) terminan con exit 1 y el mensaje: "Docker no está
disponible. Instale y abra Docker Desktop (https://www.docker.com/products/docker-desktop/) u OrbStack
(https://orbstack.dev) y vuelva a intentar."

### Accounts to create first
| Servicio | Para qué | Alta | Primer paso que lo necesita |
|---|---|---|---|
| GitHub | repositorio y CI (paso 8) | https://github.com/signup | 8 (CI corre al hacer push; el build local no lo necesita) |
| Supabase | staging y producción (local usa la CLI, sin cuenta) | https://supabase.com/dashboard | ninguno del build; §20.1 |
| Vercel | hosting y cron | https://vercel.com/signup | ninguno del build; §20.1 |
| Resend | correo transaccional (local usa `EMAIL_TRANSPORT=log`) | https://resend.com/signup | ninguno del build; §20.1 |

El build completo (pasos 1–72) corre en local sin ninguna cuenta: Supabase local por la CLI, correo en modo
`log`. Las cuentas se usan en la lista de lanzamiento de §20.1.

### Environment variables
| Variable | Purpose | Where to get it | Required by step | Secret? |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL de la API de Supabase | Local: la escribe `pnpm db:env` (`http://127.0.0.1:54321`). Prod: Supabase → Project Settings → API | 11 | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave pública (anon/publishable) para el cliente con RLS | Local: `pnpm db:env` (de `supabase status -o json`). Prod: Project Settings → API Keys | 11 | no |
| `SUPABASE_SERVICE_ROLE_KEY` | cliente admin del servidor (invitaciones, cron, PDF, correo, rate limit) | Local: `pnpm db:env`. Prod: Project Settings → API Keys (service_role / secret) | 16 | sí |
| `NEXT_PUBLIC_SITE_URL` | URL pública para enlaces de correo | Local: `http://127.0.0.1:3000` (la escribe `pnpm db:env`). Prod: dominio de Vercel | 14 | no |
| `EMAIL_TRANSPORT` | `log` (local/CI) o `resend` | valor fijo; local `log` | 40 (por defecto `log`) | no |
| `RESEND_API_KEY` | API de Resend | resend.com → API Keys | 40, **solo si** `EMAIL_TRANSPORT=resend` | sí |
| `RESEND_DEFAULT_FROM` | remitente por defecto si la organización no tiene uno | Local: `My Maintenance Intelligence <no-responder@mmi.test>`. Prod: dirección del dominio verificado | 40 | no |
| `CRON_SECRET` | secreto del cron diario (Vercel lo envía como `Bearer`) | Local: `local-cron-secret-change-me` (lo escribe `pnpm db:env`). Prod: `openssl rand -hex 32` | 38 | sí |
| `LOG_LEVEL` | `debug` \| `info` \| `warn` \| `error` | opcional; por defecto `info` | 69 (opcional) | no |
| `VERCEL_ENV` | entorno de Vercel; `isProduction()` de `src/lib/env.ts` devuelve `true` solo con `production` | **la fija Vercel automáticamente** (`production` \| `preview` \| `development`); en local y en CI no existe y no se define a mano | 11 (opcional; ausente = no producción) | no |
| `CI` | `playwright.config.ts` la lee (con `CI` presente, `forbidOnly` rechaza `test.only` y el reporter agrega HTML) | **la fija GitHub Actions automáticamente** (`CI=true`); en local no existe y no se define a mano | 5 (opcional) | no |

`.env.example` (§19.6) está comprometido con todas las claves y valores vacíos o locales evidentes.
`.env.local` lo escribe `pnpm db:env` (o cualquier `pnpm db:*`) a partir de `supabase status -o json` y está
ignorado por git. `src/lib/env.ts` (paso 11) valida **por grupo y de forma perezosa**: cada función de env se
evalúa cuando corre el código que la necesita, así una variable es obligatoria exactamente desde el paso de la
columna "Required by step" y ningún gate anterior la exige. Nunca hay valor por defecto para un secreto.

**Cómo llega cada variable a cada herramienta:** Next (`build`, `start`, `dev`) carga `.env.local` por sí
mismo; `playwright.config.ts` llama `process.loadEnvFile(".env.local")` si el archivo existe (para los helpers
que usan la service role); `scripts/smoke.mjs` hace lo mismo antes de lanzar `next start`; Vitest no lee
`.env.local` — `tests/setup.ts` fija valores falsos y cada prueba que necesita otro valor usa `vi.stubEnv`;
la CLI de Supabase no lee variables de la app. Detalle en §19.6.

### Files that must be committed
| File | Why it is committed | Ignore-file exception line |
|---|---|---|
| `.env.example` | documenta todas las variables | `!.env.example` después de `.env.*` |
| `.gitignore` | gobierna todo `git add -A` | — no lo cubre ningún patrón |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` | dependencias reproducibles (`--frozen-lockfile` en CI) | — no los cubre ningún patrón |
| `.nvmrc`, `biome.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `components.json`, `vercel.json` | configuración que los gates usan | — no los cubre ningún patrón |
| `CLAUDE.md`, `AGENTS.md`, `.claude/settings.json`, `.claude/skills/**`, `.claude/rules/**` | espacio de trabajo del agente | — solo se ignora `.claude/settings.local.json` |
| `scripts/*.mjs`, `tests/setup.ts`, `tests/e2e/helpers.ts`, `tests/fixtures/**` | infraestructura de gates | — no los cubre ningún patrón |
| `supabase/config.jsonc`, `supabase/.gitignore`, `supabase/migrations/**`, `supabase/seed.sql`, `supabase/tests/**`, `supabase/templates/**` | esquema y pruebas de la base | — se ignoran `supabase/.branches` y `supabase/.temp` (raíz) más lo que lista `supabase/.gitignore` (`.branches`, `.temp`, `.env.keys`, `.env.local`, `.env.*.local`); ninguno cubre estos archivos |
| `src/lib/supabase/database.types.ts` | tipos generados que compila `tsc` | — no lo cubre ningún patrón |
| `src/app/fonts/Manrope.ttf`, `src/app/fonts/OFL.txt`, `public/brand/*.png` | marca autoalojada | — no los cubre ningún patrón |
| `docs/**` (incluye `docs/source/*.pdf`) | documentación | — no los cubre ningún patrón |

### Bootstrap

Se ejecuta desde la raíz del repositorio (`AppElectromecanica/`), con este bundle presente en
`blueprints/my-maintenance-intelligence/`. Es idempotente: correrlo dos veces seguidas deja el árbol igual y
sale 0 las dos veces. No necesita Docker.

```bash
set -eu
set -o pipefail
# order matters: ignore file + exceptions → mover PDFs → repo init → scaffold (workspace primero) → copia de
# workspace → package.json → pnpm-workspace.yaml → install → shadcn → supabase init → navegador de Playwright
# → aviso de Docker → formato/lint/typecheck → commit "chore: bootstrap"
BUNDLE="blueprints/my-maintenance-intelligence"

# 1. Toolchain
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" != "24" ]; then echo "AVISO: este proyecto usa Node 24.x (ver .nvmrc); se detectó Node $NODE_MAJOR. Ejecute 'nvm use' o instale Node 24."; fi
if ! { command -v pnpm >/dev/null 2>&1 && [ "$(pnpm -v)" = "12.26.0" ]; }; then npm install -g --allow-scripts=pnpm pnpm@12.26.0; fi
#    --allow-scripts=pnpm: npm actual bloquea los scripts de instalación globales y sin ellos el binario `pnpm`
#    queda como un stub sin shebang (`shadcn init` falla luego con `spawn ENOEXEC`).

# 2. Ignore file (con sus excepciones) ANTES de cualquier commit; se reescribe igual en cada corrida
cat > .gitignore <<'EOF'
# dependencias
/node_modules
/.pnp
.pnp.*
# build
/.next/
/out/
/build
next-env.d.ts
*.tsbuildinfo
# entorno (solo .env.example se compromete)
.env
.env.*
!.env.example
# sistema
.DS_Store
# pruebas
/coverage
/test-results/
/playwright-report/
/blob-report/
/playwright/.cache/
# supabase / vercel
supabase/.branches
supabase/.temp
.vercel
# logs
npm-debug.log*
pnpm-debug.log*
*.log
# agente
.claude/settings.local.json
EOF

# 3. PDFs de requisitos a docs/source (solo si siguen en la raíz)
mkdir -p docs/source
for f in requisitos.pdf Plan_Construccion_SaaS_Mantenimiento_Electromecanico.pdf; do
  if [ -f "$f" ]; then mv "$f" docs/source/; fi
done

# 4. Repositorio y primer commit (no-op si ya existen; el repo actual ya tiene historia)
git rev-parse --git-dir >/dev/null 2>&1 || git init -b main
git rev-parse --verify HEAD >/dev/null 2>&1 || git commit --allow-empty -m "chore: init"

# 5. Scaffold de Next en un directorio temporal (solo si aún no hay package.json).
#    workspace/ se copia ANTES de mover el scaffold: ambos con --ignore-existing, así las configs de §19.6
#    ganan sobre las del scaffold y README.md / docs / blueprints / .git nunca se tocan.
if [ ! -f package.json ]; then
  TMP_SCAFFOLD="$(mktemp -d)"
  pnpm dlx create-next-app@16.5.0 "$TMP_SCAFFOLD/mmi" --ts --tailwind --app --src-dir --import-alias "@/*" --use-pnpm --skip-install --disable-git --yes --biome
  rsync -a --ignore-existing "$BUNDLE/workspace/" ./
  rsync -a --ignore-existing --exclude README.md --exclude .gitignore --exclude AGENTS.md --exclude CLAUDE.md "$TMP_SCAFFOLD/mmi/" ./
  rm -rf "$TMP_SCAFFOLD"
fi

# 6. Copia de workspace/ — NO sobrescribe nada que ya exista y sale 0 en macOS y Linux (por eso rsync y no cp -n,
#    que en BSD/macOS sale 1 al omitir). Nunca se sobrescriben package.json, pnpm-lock.yaml ni archivos que un
#    paso ya editó (next.config.ts, src/app/layout.tsx, …). Los binarios de marca llegan aquí.
rsync -a --ignore-existing "$BUNDLE/workspace/" ./
# SVG del scaffold: fallan lint/a11y/noSvgWithoutTitle y el paso 1 reemplaza la página que los usaba (rm -f sale 0 si no existen)
rm -f public/file.svg public/globe.svg public/next.svg public/vercel.svg public/window.svg

# 7. package.json: ediciones explícitas sobre el que generó create-next-app (idempotentes)
npm pkg set name=my-maintenance-intelligence version=0.1.0 engines.node=24.x packageManager=pnpm@12.26.0
npm pkg set private=true --json
npm pkg set "scripts.dev=next dev" "scripts.build=next build" "scripts.start=next start" "scripts.typecheck=next typegen && tsc --noEmit" "scripts.lint=biome check ." "scripts.format=biome check --write ." "scripts.test=vitest run" "scripts.test:e2e=playwright test" "scripts.smoke=node scripts/smoke.mjs"
npm pkg set "scripts.db:check=node scripts/require-docker.mjs" "scripts.db:start=node scripts/require-docker.mjs --ensure-running" "scripts.db:stop=supabase stop" "scripts.db:reset=node scripts/require-docker.mjs --ensure-running && supabase db reset" "scripts.db:test=node scripts/require-docker.mjs --ensure-running && supabase test db" "scripts.db:types=supabase gen types typescript > src/lib/supabase/database.types.ts" "scripts.db:env=node scripts/write-env-local.mjs"

# 8. Política de scripts de instalación de pnpm. Solo se escribe si aún no es la nuestra (sin `strictDepBuilds:`):
#    create-next-app deja su propio pnpm-workspace.yaml, y pnpm 12 agrega después entradas de
#    `minimumReleaseAgeExclude` que reescribir en cada corrida borraría (rompe la idempotencia).
grep -q '^strictDepBuilds:' pnpm-workspace.yaml 2>/dev/null || cat > pnpm-workspace.yaml <<'EOF'
allowBuilds:
  supabase: true
  esbuild: true
  sharp: false
  unrs-resolver: false
  '@parcel/watcher': false
  '@swc/core': false
strictDepBuilds: false
EOF
#    pnpm 12 trae `minimumReleaseAge` activo: si aparece ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION (paquete publicado
#    hace menos de 24 h), espere 24 h o agregue el `nombre@versión` exacto a `minimumReleaseAgeExclude` en
#    pnpm-workspace.yaml. Nunca desactive la política globalmente.

# 9. Dependencias con versión exacta (§11). Las filas UNVERIFIED se resuelven aquí con un comando concreto.
test "$(pnpm view react-is@19.3.1 version)" = "19.3.1" || { echo "react-is@19.3.1 no existe en el registro: actualice §11 antes de seguir."; exit 1; }
# Guardas: una segunda corrida no reinstala (los rangos ^24 / ^8 podrían subir de parche y crear un commit nuevo)
if [ "$(node -p "require('./package.json').dependencies?.['@supabase/ssr'] ?? ''")" != "0.12.7" ]; then
  pnpm add -E next@16.5.0 react@19.3.1 react-dom@19.3.1 react-is@19.3.1 @supabase/supabase-js@2.120.0 @supabase/ssr@0.12.7 next-intl@4.16.3 next-themes@0.4.6 zod@4.6.7 react-hook-form@7.93.0 @hookform/resolvers@7.0.12 @tanstack/react-query@5.108.5 @react-pdf/renderer@4.9.2 recharts@3.11.3 date-fns@4.4.0 read-excel-file@9.3.22 write-excel-file@4.1.3 papaparse@5.7.1 resend@6.42.0 @react-email/components@1.0.12 @react-email/render@2.3.1 signature_pad@5.1.8 idb-keyval@6.3.0 lucide-react@1.88.0 sonner@2.0.8
fi
if [ "$(node -p "require('./package.json').devDependencies?.supabase ?? ''")" != "3.5.0" ]; then
  pnpm add -D -E typescript@6.0.3 @types/react@19.3.3 @types/react-dom@19.3.0 @types/papaparse@5.5.2 "@types/node@^24" tailwindcss@4.3.5 @tailwindcss/postcss@4.3.5 @biomejs/biome@2.6.10 vitest@5.1.2 "vite@^8" @vitejs/plugin-react@6.3.1 jsdom@31.0.1 @testing-library/react@16.3.3 @testing-library/jest-dom@8.0.0 @testing-library/user-event@14.6.14 @playwright/test@1.65.2 supabase@3.5.0
fi
pkgver() { node -p "JSON.parse(require('node:fs').readFileSync('node_modules/$1/package.json', 'utf8')).version"; }
pkgver vite | grep -q '^8\.' || { echo "vite instalado no es 8.x: revise §11."; exit 1; }
pkgver @types/node | grep -q '^24\.' || { echo "@types/node instalado no es 24.x: revise §11."; exit 1; }
pkgver typescript | grep -qx '6\.0\.3' || { echo "typescript no quedó en 6.0.3."; exit 1; }

# 10. shadcn (solo la primera vez; la CLI agrega sus propias dependencias a package.json)
[ -f components.json ] || pnpm dlx shadcn@4.24.1 init -d -y -f
#     Guardia sobre alert.tsx (no button.tsx, que `shadcn init` ya crea); -o sobrescribe button.tsx sin preguntar:
#     sin -o la CLI pregunta y, con stdin no interactivo, sale 0 SIN escribir dialog/sheet.
[ -f src/components/ui/alert.tsx ] || pnpm dlx shadcn@4.24.1 add button input label select checkbox radio-group textarea dialog sheet dropdown-menu table badge card tabs skeleton sonner tooltip separator popover alert -y -o < /dev/null

# 11. Supabase local: solo los archivos de configuración (no arranca contenedores). La CLI 3.5.0 genera
#     supabase/config.jsonc (JSON con comentarios, excluido de Biome) y supabase/.gitignore.
[ -f supabase/config.jsonc ] || pnpm exec supabase init < /dev/null

# 12. Navegador de Playwright (idempotente)
pnpm exec playwright install chromium

# 13. Docker: solo aviso; los pasos 1–8 no lo necesitan
if docker info >/dev/null 2>&1; then echo "Docker disponible."; else echo "AVISO: Docker no está disponible. Los pasos 1–8 funcionan sin él; desde el paso 9 instale y abra Docker Desktop u OrbStack."; fi

# 14. Formato, lint y tipos sobre el árbol completo (el bundle en blueprints/ está excluido en biome.json y tsconfig.json)
pnpm exec biome check --write .
pnpm lint
pnpm typecheck

# 15. Commit del bootstrap (solo si hay cambios)
git add -A
git diff --cached --quiet || git commit -m "chore: bootstrap"
```

**Servicios de datos** (requieren Docker; se ejecutan la primera vez antes del paso 9 y después según los
gates de cada paso — `pnpm db:reset` y `pnpm db:test` ya los invocan solos):

```bash
pnpm db:start   # comprueba Docker con mensaje claro, arranca Supabase local si no corre y escribe .env.local
pnpm db:stop    # detiene los contenedores al terminar la sesión (opcional)
```

---

## 11. Dependencies

Todas las versiones vienen del informe de `stack-researcher` de esta sesión ("Informe de versiones —
verificado en vivo 2026-12-05"). Las filas marcadas UNVERIFIED conservan la advertencia
"verificar antes de instalar" y §10 Bootstrap (paso 9 del bloque) las resuelve con un comando concreto.
Node, pnpm, git, rsync y Docker son herramientas del desarrollador (Prerequisites de §10), no dependencias.

### Runtime
| Package | Version | Source (registry URL or track file) | Checked | Installed by | Purpose |
|---|---|---|---|---|---|
| `next` | 16.5.0 | https://registry.npmjs.org/-/package/next/dist-tags | 2026-12-05 | §10 Bootstrap (`create-next-app@16.5.0` + `pnpm add -E`) | framework (App Router, `src/proxy.ts`) |
| `react` / `react-dom` | 19.3.1 | https://registry.npmjs.org/-/package/react/dist-tags | 2026-12-05 | §10 Bootstrap | UI |
| `react-is` | 19.3.1 | UNVERIFIED — verify before install (verificar antes de instalar: `pnpm view react-is@19.3.1 version`) | 2026-12-05 | §10 Bootstrap (verificado con `pnpm view` antes de instalar) | peer de recharts |
| `@supabase/supabase-js` | 2.120.0 | https://registry.npmjs.org/@supabase/supabase-js | 2026-12-05 | §10 Bootstrap | cliente de Postgres/Auth/Storage/Realtime |
| `@supabase/ssr` | 0.12.7 | https://registry.npmjs.org/@supabase/ssr | 2026-12-05 | §10 Bootstrap | sesión en cookies para App Router |
| `next-intl` | 4.16.3 | https://registry.npmjs.org/next-intl | 2026-12-05 | §10 Bootstrap | i18n es/en |
| `next-themes` | 0.4.6 | https://registry.npmjs.org/next-themes | 2026-12-05 | §10 Bootstrap | modo claro/oscuro |
| `zod` | 4.6.7 | https://registry.npmjs.org/zod | 2026-12-05 | §10 Bootstrap | validación compartida |
| `react-hook-form` | 7.93.0 | https://registry.npmjs.org/react-hook-form | 2026-12-05 | §10 Bootstrap | formularios |
| `@hookform/resolvers` | 7.0.12 | https://registry.npmjs.org/@hookform/resolvers (peer zod ^3.25.0 \|\| ^4.0.0) | 2026-12-05 | §10 Bootstrap | `zodResolver` |
| `@tanstack/react-query` | 5.108.5 | https://registry.npmjs.org/@tanstack/react-query | 2026-12-05 | §10 Bootstrap | estado de envío en el wizard |
| `@react-pdf/renderer` | 4.9.2 | https://registry.npmjs.org/@react-pdf/renderer (ya en la lista automática de `serverExternalPackages`; render bajo React 19/Next 16 no probado por el informe) | 2026-12-05 | §10 Bootstrap | informes y cotizaciones PDF |
| `recharts` | 3.11.3 | https://registry.npmjs.org/recharts | 2026-12-05 | §10 Bootstrap | gráficos |
| `date-fns` | 4.4.0 | https://registry.npmjs.org/date-fns | 2026-12-05 | §10 Bootstrap | fechas |
| `read-excel-file` | 9.3.22 | https://registry.npmjs.org/read-excel-file | 2026-12-05 | §10 Bootstrap | lectura de .xlsx |
| `write-excel-file` | 4.1.3 | https://registry.npmjs.org/write-excel-file | 2026-12-05 | §10 Bootstrap | plantillas y exportaciones .xlsx |
| `papaparse` | 5.7.1 | https://registry.npmjs.org/papaparse | 2026-12-05 | §10 Bootstrap | lectura de CSV |
| `resend` | 6.42.0 | https://registry.npmjs.org/resend | 2026-12-05 | §10 Bootstrap | correo transaccional |
| `@react-email/components` | 1.0.12 | https://registry.npmjs.org/@react-email/components | 2026-12-05 | §10 Bootstrap | plantilla de aviso |
| `@react-email/render` | 2.3.1 | https://registry.npmjs.org/@react-email/render | 2026-12-05 | §10 Bootstrap | HTML/texto del correo |
| `signature_pad` | 5.1.8 | https://registry.npmjs.org/signature_pad | 2026-12-05 | §10 Bootstrap | firma en canvas |
| `idb-keyval` | 6.3.0 | https://registry.npmjs.org/idb-keyval | 2026-12-05 | §10 Bootstrap | borrador local del wizard |
| `lucide-react` | 1.88.0 | https://registry.npmjs.org/lucide-react | 2026-12-05 | §10 Bootstrap | iconos |
| `sonner` | 2.0.8 | https://registry.npmjs.org/sonner | 2026-12-05 | §10 Bootstrap | toasts |
| dependencias que declare `shadcn@4.24.1` | sin fijar aquí: las elige la CLI al ejecutarse y el lockfile las congela | UNVERIFIED — verify before install (no están en el informe) | 2026-12-05 | §10 Bootstrap (`shadcn init` / `shadcn add`) | utilidades de los componentes de `src/components/ui/` |

### Development
| Package | Version | Source (registry URL or track file) | Checked | Installed by | Purpose |
|---|---|---|---|---|---|
| `typescript` | 6.0.3 (exacto; `latest` es 7.0.2 sin API de compilador JS) | https://registry.npmjs.org/-/package/typescript/dist-tags | 2026-12-05 | §10 Bootstrap (`pnpm add -D -E` + verificación) | `pnpm typecheck` (`next typegen && tsc --noEmit`) |
| `@types/react` / `@types/react-dom` | 19.3.3 / 19.3.0 | https://registry.npmjs.org/@types/react | 2026-12-05 | §10 Bootstrap | tipos |
| `@types/node` | línea 24 (`^24`, exacta al instalar) | UNVERIFIED — verify before install (verificar antes de instalar: `pnpm view @types/node@24 version`) | 2026-12-05 | §10 Bootstrap (`pnpm add -D -E "@types/node@^24"` + verificación de major) | tipos de Node |
| `@types/papaparse` | 5.5.2 | https://registry.npmjs.org/@types/papaparse | 2026-12-05 | §10 Bootstrap | tipos |
| `tailwindcss` / `@tailwindcss/postcss` | 4.3.5 / 4.3.5 | https://registry.npmjs.org/tailwindcss | 2026-12-05 | §10 Bootstrap | estilos |
| `@biomejs/biome` | 2.6.10 | https://registry.npmjs.org/@biomejs/biome | 2026-12-05 | §10 Bootstrap | lint + formato |
| `vitest` | 5.1.2 | https://registry.npmjs.org/vitest (engines node ^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0) | 2026-12-05 | §10 Bootstrap | pruebas unitarias |
| `vite` | línea 8 (`^8`, exacta al instalar) | UNVERIFIED — verify before install (verificar antes de instalar: `pnpm view vite version`, debe ser 8.x) | 2026-12-05 | §10 Bootstrap (`pnpm add -D -E "vite@^8"` + verificación de major) | peer de vitest y del plugin |
| `@vitejs/plugin-react` | 6.3.1 | https://registry.npmjs.org/@vitejs/plugin-react | 2026-12-05 | §10 Bootstrap | JSX en Vitest |
| `jsdom` | 31.0.1 | https://registry.npmjs.org/jsdom | 2026-12-05 | §10 Bootstrap | entorno DOM de Vitest |
| `@testing-library/react` / `jest-dom` / `user-event` | 16.3.3 / 8.0.0 / 14.6.14 | https://registry.npmjs.org/@testing-library/react | 2026-12-05 | §10 Bootstrap | pruebas de componentes |
| `@playwright/test` | 1.65.2 | https://registry.npmjs.org/@playwright/test | 2026-12-05 | §10 Bootstrap (+ `playwright install chromium`) | E2E |
| `supabase` (CLI) | 3.5.0 | https://registry.npmjs.org/-/package/supabase/dist-tags (release v3.5.0, no prerelease) | 2026-12-05 | §10 Bootstrap | Supabase local, migraciones, pgTAP, tipos |
| `create-next-app` | 16.5.0 | https://nextjs.org/docs/app/api-reference/cli/create-next-app | 2026-12-05 | §10 Bootstrap (`pnpm dlx`, no queda instalado) | scaffold único |
| `shadcn` (CLI) | 4.24.1 | https://ui.shadcn.com/docs/cli | 2026-12-05 | §10 Bootstrap (`pnpm dlx`, no queda instalado) | componentes base |

### Deliberately not used
| Rejected | Instead | Why |
|---|---|---|
| `middleware.ts` | `src/proxy.ts` | deprecado en Next 16 |
| `tsx` | scripts `.mjs` en Node puro | los scripts no importan `src/`; sin cargador extra |
| `dotenv-cli` / `dotenv` | `process.loadEnvFile` de Node 24 y la carga propia de Next | una dependencia menos |
| `vite-tsconfig-paths` | `resolve.alias` explícito en `vitest.config.ts` | evita que el plugin lea configs del bundle anidado; un alias, una línea |
| `server-only` | regla de frontera + `typeof window` en `admin.ts` | su condición de exportación rompe la resolución en Vitest |
| `exceljs`, `xlsx` | `read-excel-file` / `write-excel-file` | exceljs sin mantenimiento (último commit 2024-01-12); `xlsx` de npm congelado en 0.18.5 |
| `@serwist/next` | `public/sw.js` escrito a mano | su guía es para webpack; la de Turbopack devolvió 404 |
| `browser-image-compression` | `createImageBitmap` + `canvas.toBlob` | sin cambios desde 2023-03-06 |
| `react-signature-canvas` | `signature_pad` envuelto | su `latest` es un prerelease (1.1.0-alpha.2) |
| `@axe-core/playwright` | `tests/e2e/a11y.spec.ts` con verificaciones propias | no está en el informe de versiones (sin pin verificado) |
| Clerk / Auth.js | Supabase Auth | un solo IdP con `auth.uid()` en RLS (fila "Lean SaaS") |
| Prisma / Drizzle | SQL de migraciones de la CLI de Supabase | RLS, triggers y funciones se escriben en SQL de todos modos |
| Corepack | `npm install -g --allow-scripts=pnpm pnpm@12.26.0` | no viene con Node ≥ 25 y en Node 24 no está verificado |

---

## 12. Deployment Strategy

### Hosting
- **Vercel** para la app Next.js: framework preset Next.js, build command `pnpm build`, output gestionado por
  Vercel, install command `pnpm install --frozen-lockfile`, Node.js **24.x** (Project Settings → Build &
  Development → Node.js Version). Región de funciones `iad1` (Washington D.C.), la más cercana a Supabase
  `us-east-1`. Cron diario desde `vercel.json` (paso 70).
- **Supabase** plan Pro para producción y un proyecto aparte para staging, ambos en **us-east-1**; PITR
  activado en producción (§20.1).
- **Resend** para correo, con un dominio verificado (SPF y DKIM) por organización que quiera remitente propio.

### Environments
| Environment | Branch | URL | Database | Third-party mode |
|---|---|---|---|---|
| Local | — | `http://127.0.0.1:3000` (pruebas E2E en `:3100`) | Supabase local (CLI, Docker) con `seed.sql` | correo `log`, sin Resend |
| Preview | cualquier PR | URL automática de Vercel | proyecto Supabase **staging** (sin seed de demo) | Resend con dominio de pruebas |
| Production | `main` | dominio del cliente en Vercel | proyecto Supabase **producción** | Resend con dominios verificados |

### CI/CD
GitHub Actions (`.github/workflows/ci.yml`, paso 8) en cada push y PR a `main`:
1. `quality`: `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` → `pnpm build`.
2. `database`: `pnpm db:reset` → `pnpm db:test` (Docker disponible en `ubuntu-latest`).
3. `e2e` (depende de `database`): `pnpm exec playwright install --with-deps chromium` → `pnpm db:reset` → `pnpm test:e2e`.

Vercel despliega automáticamente: PR → Preview, `main` → Production, con la integración de GitHub. Las
migraciones se aplican a staging/producción con `pnpm exec supabase link --project-ref <ref>` y
`pnpm exec supabase db push`, manualmente o desde un job protegido, **antes** de promover el código que
las necesita.

### Release and rollback
- Promoción: merge a `main` tras CI verde → deploy de producción de Vercel.
- Reversión de código: Vercel → Deployments → "Promote to Production" sobre el deploy anterior (instantáneo,
  sin rebuild).
- Migraciones: siempre aditivas (expandir → desplegar → contraer); una migración destructiva va en un release
  posterior, cuando ningún deploy activo depende de lo que borra. Reversión de datos: PITR de Supabase.

### Domain, DNS, TLS
Dominio del cliente apuntado a Vercel (registro `A` del apex a la IP que indica Vercel o `CNAME` de `www` a
`cname.vercel-dns.com`, según el panel de Vercel); TLS automático de Vercel; redirección apex → `www` (o la
inversa) configurada en Vercel. `NEXT_PUBLIC_SITE_URL` y el `site_url` de Supabase Auth apuntan al dominio
final. Registros SPF/DKIM de Resend en el DNS del dominio remitente de cada organización.

---

## 13. Testing Strategy

| Layer | Framework | What it covers | Where | Runs |
|---|---|---|---|---|
| Unit | Vitest 5 (jsdom; `// @vitest-environment node` en pruebas de servidor) | validadores zod, cálculo de impuestos, rangos, vida útil, rutas de Storage, serialización CSV, PDF (`%PDF-`), handlers con dependencias simuladas | `tests/unit/` | cada commit (CI `quality`) |
| Base de datos | pgTAP vía `supabase test db` | RLS permitido/denegado por rol y tabla, triggers, funciones, máquina de estados, aislamiento entre organizaciones y clientes | `supabase/tests/database/` | cada commit (CI `database`) |
| E2E | Playwright 1.65 (Chromium, `next start` en `:3100`, Supabase local) | flujos de UI por rol, guards, portal, wizard, flujos integrales, accesibilidad básica | `tests/e2e/` | cada commit (CI `e2e`) |

### Critical flows to cover E2E
1. Preventivo completo: crear orden → seguridad → checklist → fotos → cierre → recepción con firma → PDF final (`full-preventive.spec.ts`, paso 71).
2. Correctivo completo: reporte de falla del cliente → orden → cotización → aprobación del cliente → ejecución → recepción (`full-corrective.spec.ts`, paso 71).
3. Aislamiento: otra organización y otro cliente no ven nada por UI ni por llamada directa (`isolation.spec.ts`, paso 71; matriz pgTAP del paso 67).
4. Seguridad previa bloqueante y "Detener trabajo" (`tech-safety.spec.ts`, paso 43).
5. Fotos con GPS concedido, impreciso y denegado bajo política obligatoria (`tech-photos.spec.ts`, paso 46).
6. Viáticos: registro, rechazo con motivo, corrección, aprobación y exportación (`expenses.spec.ts`, paso 60).

### Test data
- **Base:** `pnpm db:reset` recrea la base local desde las migraciones y `supabase/seed.sql` (organizaciones,
  usuarios, clientes, sedes, equipos, plantilla y procedimiento de ejemplo con UUID fijos, §4 *Seed data*). Cada
  archivo pgTAP corre dentro de `begin; … rollback;`, así ninguna prueba de base deja estado.
- **E2E:** cada gate E2E empieza con `pnpm db:reset`; los specs crean sus propios datos con las fábricas de
  `tests/e2e/helpers.ts` (`createPreventiveOrder`, `startedOrder`, `completedOrder`, `acceptedOrder`,
  `createCorrectiveOrder`, `sentQuote`) usando nombres únicos por prueba (`crypto.randomUUID()` en códigos y
  correos), así el orden de ejecución no importa. `workers: 1` en `playwright.config.ts`. **Regla de
  aislamiento:** la suite completa (§20.1, paso 71) corre todos los specs sobre **una sola** `db:reset`, así que
  ningún spec puede depender de datos sembrados que otro spec modifica, ni dejar modificados datos sembrados:
  (1) quien necesita un equipo "sin preventiva abierta" crea el suyo (`preventive.spec.ts`); (2) quien cambia
  la configuración de `ORG_A` la fija en `beforeAll` y la restaura en `afterAll` (`platform-orgs.spec.ts`,
  `tech-photos.spec.ts`: `gps_policy = 'optional'`); (3) quien publica o aprueba versiones lo hace sobre una
  plantilla o un procedimiento propio de un tipo de equipo propio (`templates.spec.ts`, `safety.spec.ts`),
  nunca sobre los sembrados que copian las órdenes.
- **Servicio real:** las capas de base de datos y E2E usan Supabase local, provisto por la CLI (`supabase/config.jsonc`
  de `supabase init` en §10) y arrancado por `scripts/require-docker.mjs --ensure-running`; la conexión llega
  por `.env.local`, que escribe `scripts/write-env-local.mjs` (§19.6).

### What is deliberately not tested
- Envío real de correo por Resend (el transporte `log` se prueba; la integración se verifica en §20.1).
- Renderizado visual pixel a pixel (sin snapshots de imagen: cambian con fuentes y sistema operativo).
- Navegadores distintos de Chromium y dispositivos reales (piloto en campo, §20.1).
- Rendimiento bajo carga (el volumen de v1 es de una sola empresa piloto; `EXPLAIN` de consultas RLS queda en §20.4).

---

## 14. Security & Secrets

| Concern | Control | Implemented in |
|---|---|---|
| Secret storage | Variables de entorno de Vercel por entorno; `.env.local` ignorado en local; nunca en el repo | §10, `.gitignore` |
| Secret rotation | `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` y `CRON_SECRET` se rotan en el panel del proveedor y en Vercel ante cualquier sospecha y al salir un miembro del equipo; redeploy | `docs/DEPLOYMENT.md` (paso 70) |
| Input validation | zod 4 en cada server action y handler; restricciones `check` en la base como segunda barrera | `src/lib/validation/`, migraciones |
| Output encoding / XSS | React escapa por defecto; prohibido `dangerouslySetInnerHTML`; CSV neutraliza fórmulas (`=`, `+`, `-`, `@`) | componentes, `src/lib/export/serialize.ts` |
| SQL injection | solo el cliente Supabase (consultas parametrizadas) y funciones SQL con parámetros; `format(... %I ...)` solo en `apply_standard` con nombres internos | `src/server/**`, migraciones |
| AuthN / AuthZ | §8: `getUser()` en el servidor, guards por layout/página/acción, RLS en cada tabla con `has_permission` | `src/lib/auth/`, migraciones |
| CSRF | server actions de Next verifican `Origin`; handlers de escritura comparan `Origin` con `Host` | §8, cada `route.ts` |
| Rate limiting / abuse | login 10/min por IP + correo con `hit_rate_limit` (429); límites de correo de Supabase Auth; importación limitada por permiso y tamaño | paso 68, §5 |
| Webhook verification | no hay webhooks entrantes en v1; el cron exige `Bearer $CRON_SECRET` comparado con `timingSafeEqual` | `src/app/api/cron/daily/route.ts` |
| Dependency audit | `pnpm audit --prod` mensual por el responsable técnico; dependencias con versión exacta | §20.1 |
| Security headers | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`, `Strict-Transport-Security: max-age=63072000; includeSubDomains` | `next.config.ts` (paso 70) |
| PII handling | nombres, correos, teléfonos, firmas (imagen), fotos con GPS y hora; Storage privado con URLs firmadas de 5 min; retención indefinida por defecto (decisión del dueño); baja por desactivación de membresía | §4, §8 |
| Logging hygiene | `log()` redacta claves `password|token|secret|key|authorization|cookie`; los errores al usuario nunca incluyen el detalle técnico | `src/lib/log.ts` (paso 69) |

**Hard rules**
- Ningún secreto se compromete, se imprime en un log, se envía a un rastreador de errores ni se incluye en el
  bundle del cliente. Solo las variables `NEXT_PUBLIC_*` llegan al navegador y son públicas.
- Toda verificación de autorización en el servidor ocurre antes del trabajo, no después.
- No hay webhooks de terceros en v1; si se agregan, se verifican por firma antes de confiar en el cuerpo.

**Régimen de datos:** Ley 8968 de Protección de la Persona frente al Tratamiento de sus Datos Personales (Costa
Rica). Obligaciones que crea en este build: aviso de privacidad y consentimiento registrado para la ubicación
GPS (`profiles.gps_consent_at`, paso 42), acceso a datos limitado por organización y cliente (RLS), y revisión
legal por parte del cliente antes del lanzamiento (§20.1; asesoría legal es un no-objetivo).

---

## 15. Accessibility

**Target: WCAG 2.2 Level AA.**

### Baseline requirements
| Requirement | Rule |
|---|---|
| Semantic HTML | Landmarks (`header`/`nav`/`main`/`footer`), un `h1` por página, encabezados en orden, listas para listas |
| Keyboard | Todo elemento interactivo alcanzable y operable por teclado; orden de tabulación lógico; sin trampas; enlace "Saltar al contenido" (paso 3) |
| Focus visible | Anillo de foco `--accent` de 2 px con desplazamiento, ≥ 3:1 contra su fondo (verificado en el paso 4) |
| Contrast | Texto 4.5:1, texto grande y bordes de UI 3:1 — la paleta de §7 lo cumple y la prueba del paso 4 lo verifica |
| Forms | Toda entrada con etiqueta programática; errores como texto bajo el campo, no solo color; `aria-invalid` y `aria-describedby` |
| Images | Logo con `alt="My Maintenance Intelligence"`; fotos de órdenes con su descripción o momento como `alt`; decorativas `alt=""` |
| Motion | Todo lo animado respeta `prefers-reduced-motion: reduce` (regla global, paso 4) |
| Zoom / reflow | Usable al 200 % y a 320 px de ancho sin scroll horizontal |
| Live regions | Toasts de sonner con `aria-live`; aviso "Sin conexión" con `role="status"` |

### WCAG 2.2 additions — the ones most often missed
| SC | Requirement |
|---|---|
| 2.4.11 Focus Not Obscured (Min) | La navegación inferior fija y los toasts nunca tapan el elemento con foco (`scroll-padding-bottom` igual a la altura de la barra) |
| 2.5.7 Dragging Movements | El editor de plantillas reordena con botones "Subir"/"Bajar" (paso 29); la firma tiene alternativa: recepción remota o "Aceptado" por un usuario autenticado |
| 2.5.8 Target Size (Min) | Objetivos ≥ 44 × 44 px en la app del técnico y la navegación móvil; ≥ 24 px en el resto |
| 3.3.7 Redundant Entry | El wizard recuerda las respuestas (borrador local) y los formularios encadenados (cliente → sede → equipo) no piden repetir datos |
| 3.3.8 Accessible Authentication (Min) | Login con correo y contraseña sin pruebas cognitivas; se permite pegar y usar gestores de contraseñas (`autocomplete="email"` / `"current-password"`) |

### Verification
```bash
pnpm test tests/unit/tokens-contrast.test.ts   # expect: exit 0 — contrastes de la paleta
pnpm test:e2e tests/e2e/a11y.spec.ts           # expect: exit 0 — h1 único, nombres accesibles, alt, objetivos ≥ 44 px, skip link, sin scroll horizontal
```
Las verificaciones automáticas detectan cerca de un tercio de los problemas reales. Antes del lanzamiento (§20.1):
recorrido solo con teclado de los flujos críticos, una pasada con lector de pantalla (VoiceOver) sobre el wizard y
el portal, y una pasada al 200 % de zoom en 375 px.

---

## 16. Observability & Cost

### Instrumentation
| Signal | Tool | What it captures | Who looks at it |
|---|---|---|---|
| Errors | `onRequestError` en `src/instrumentation.ts` → `log()` → Vercel Runtime Logs | excepciones del servidor con ruta, método, tipo de ruta y `digest`; sin PII | responsable técnico |
| Logs | líneas JSON (`src/lib/log.ts`, paso 69) → Vercel Logs | eventos `email.log` (paso 40) y `request.error` (paso 69), y avisos de `checkRateLimit` | responsable técnico |
| Metrics | consultas SQL sobre `notifications`, `work_orders` y `audit_logs` + Vercel Observability | las métricas de abajo | jefatura y responsable técnico |
| Uptime | monitor externo sobre `GET /api/health` cada 5 minutos (§20.1) | disponibilidad de la app | responsable técnico |

### The metrics that matter for this project
| Metric | Target | Alert at |
|---|---|---|
| Fallos de envío de correo (`notifications` `channel='email'` con `delivery_status='failed'` y `delivery_attempts >= 3`) | 0 por día | ≥ 1 en un día |
| Órdenes en `in_progress` o `stopped` por más de 7 días | 0 | ≥ 3 |
| Errores 5xx en Vercel | < 0.5 % de solicitudes | ≥ 2 % en 15 minutos |
| Ejecución diaria del cron (Vercel → Settings → Cron Jobs muestra cada invocación y su status) | 1 por día con 200 | una invocación con status distinto de 200 o ninguna en 26 horas |
| p95 de carga de `/tech/orders/[id]` | < 2.5 s en 4G | > 4 s durante una jornada |

### Health check
`GET /api/health` responde `{ ok: true, service: "mmi" }` con 200 y **no** toca la base de datos (paso 1): mide
que la función de Vercel arranca. La salud de la base la cubren el panel de Supabase y la invocación diaria del
cron (que sí consulta la base y responde 500 si no puede). El monitor externo lo consulta cada 5 minutos.

### Cost model
| Service | Free tier | Cost at v1 scale (1 empresa piloto) | Cost at 10× | Cliff to watch |
|---|---|---|---|---|
| Vercel | Hobby no admite uso comercial | plan Pro (1 asiento) | plan Pro + uso de funciones y ancho de banda | generación de PDF (CPU de funciones) |
| Supabase | Free pausa proyectos inactivos y no tiene PITR | 2 proyectos (staging + producción Pro) + add-on PITR | mismo plan + almacenamiento de fotos | Storage de fotos (retención indefinida) |
| Resend | cuota gratuita mensual de correos | dentro de la cuota | plan pago de entrada | volumen de correos de informes |

**Costo mensual estimado al lanzamiento: no se fija en dólares en este documento** — los precios vigentes de
Vercel, Supabase y Resend no formaban parte del informe verificado de esta sesión; se confirman al crear las
cuentas (§20.1). La línea más grande será el plan Pro de Supabase con PITR; la palanca más barata es la
compresión de fotos a 1600 px / JPEG 0.8 (paso 45), porque el almacenamiento de fotos crece sin límite con la
retención indefinida.

---

## 17. Model Routing

NOT APPLICABLE — this project does not call an LLM at runtime.

---

## 18. Skills to Use During Build

Ninguna habilidad es obligatoria: si una no está disponible, el builder sigue la guía de este blueprint, anota
el respaldo en una línea y continúa.

| Skill | Build steps | Why | Install |
|---|---|---|---|
| ui-ux-pro-max (se activa sola; no es comando) | 3, 4, 5, 6 | shell, tokens y componentes base con la marca | `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` y luego `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill` |
| frontend-design (se activa sola; no es comando) | 21, 24, 29, 36, 37, 41, 42, 65 | vistas densas en datos (listas, detalle, wizard, dashboard) | `/plugin marketplace add anthropics/skills` y luego `/plugin install example-skills@anthropic-agent-skills` |
| playwright-cli (se activa sola; no es comando) | 5, 6, 7 y todo paso con `tests/e2e/` | escribir y depurar specs E2E | `npm install -g @playwright/cli@latest` y luego `playwright-cli install --skills` |
| `/mdi` (comando del usuario) | 4, 5, 7, 49, 55 | identidad de marca MDI (logo, wordmark, colores) aplicada a MMI | **local — sin instalación pública; opcional.** Skill local del usuario que no figura en el registro de skills del plugin y no tiene comando de instalación: existe solo en la máquina del dueño; en otra máquina se omite sin pérdida, porque §7 contiene todos los valores de marca |
| `/humanizalo` | 2, 5, 12, 14, 16, 41, 50 | revisar los textos de la UI en español costarricense con trato de usted | `git clone https://github.com/Hainrixz/humanizalo.git ~/.claude/skills/humanizalo` (el registro la marca como posiblemente desactualizada) |

---

## 19. Agent Workspace

El proyecto se entrega con su propia configuración de agente y con todos los archivos de configuración que los
gates de §9 necesitan para ejecutarse. Todo vive en `workspace/` dentro de este bundle, con la misma
estructura que la raíz del repositorio:

```
blueprints/my-maintenance-intelligence/workspace/
├── CLAUDE.md                          # §19.1
├── AGENTS.md                          # §19.2
├── .nvmrc  .env.example  biome.json  tsconfig.json  next.config.ts  postcss.config.mjs
├── vitest.config.ts  playwright.config.ts                     # §19.6
├── tests/setup.ts  tests/e2e/helpers.ts                       # §19.6
├── scripts/smoke.mjs  scripts/write-env-local.mjs  scripts/require-docker.mjs   # §19.6
├── public/brand/simbolo.png  public/brand/simbolo-blanco.png  # binarios preexistentes (§19.6)
├── src/app/fonts/Manrope.ttf  src/app/fonts/OFL.txt           # binarios preexistentes (§19.6)
└── .claude/
    ├── settings.json                  # §19.3
    ├── skills/add-migration/SKILL.md  skills/add-server-action/SKILL.md  skills/add-e2e-spec/SKILL.md   # §19.4
    └── rules/database.md  rules/server.md  rules/ui.md  rules/tests.md                                  # §19.5
```

**El builder copia el contenido de este directorio a la raíz del proyecto una sola vez, con una sola orden, y
nunca a mano archivo por archivo.** La copia ya está escrita en el Bootstrap de §10 (puntos 5 y 6):

```bash
rsync -a --ignore-existing "blueprints/my-maintenance-intelligence/workspace/" ./   # no sobrescribe nada que ya exista y sale 0 en macOS y Linux
```

Es la forma sin sorpresas de código de salida: `rsync --ignore-existing` omite lo que ya existe y sale 0 en los
dos casos, mientras que `cp -Rn` sale 1 en BSD/macOS cuando omite un archivo y rompería la segunda corrida bajo
`set -e`. **Nunca se sobrescriben** `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` ni ningún archivo que
un paso ya editó (`next.config.ts` en los pasos 2 y 70, `src/app/layout.tsx`, `tests/e2e/helpers.ts` si alguien lo
ajustara). No hay `package.json` en `workspace/`: lo genera `create-next-app` y lo editan los `npm pkg set` de §10.

**Todos estos archivos pasan los gates del propio blueprint.** El estilo es el de `biome.json` de §19.6 —el
archivo que el blueprint deja en disco y que gana sobre el del scaffold porque `workspace/` se copia antes—:
2 espacios, comillas dobles, punto y coma, comas finales, ancho 100, imports `node:` primero. Además, el
punto 14 del Bootstrap ejecuta `pnpm exec biome check --write .` antes de `pnpm lint`. `tsconfig.json` y
`src/lib/supabase/database.types.ts` están excluidos de Biome en el propio `biome.json` (los reescriben Next y
la CLI de Supabase). No se emite `.claude/commands/`.

### 19.1 `CLAUDE.md`

Archivo: `workspace/CLAUDE.md` (menos de 200 líneas). Contenido completo:

```markdown
# My Maintenance Intelligence

SaaS multiempresa para gestionar mantenimiento electromecánico: clientes, equipos, órdenes, app del técnico en campo, portal del cliente, cotizaciones y analítica. Interfaz en español (Costa Rica, trato de usted) e inglés.

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` (CI: `pnpm install --frozen-lockfile`) |
| Dev server | `pnpm dev` — http://127.0.0.1:3000 |
| Build | `pnpm build` |
| Smoke del build | `pnpm smoke /api/health=200 /=307` — arranca `next start` en :3100; exige build previo |
| Typecheck | `pnpm typecheck` |
| Lint / format | `pnpm lint` · `pnpm format` (ejecute `pnpm format` antes de cada Verify) |
| Unit tests | `pnpm test` · one file: `pnpm test tests/unit/<archivo>.test.ts` |
| E2E | `pnpm test:e2e` · one spec: `pnpm test:e2e tests/e2e/<archivo>.spec.ts` (construye y sirve en :3100) |
| DB: nueva migración | `pnpm exec supabase migration new <nombre_snake_case>` |
| DB: aplicar todo + seed | `pnpm db:reset` |
| DB: pruebas pgTAP | `pnpm db:test` |
| DB: tipos generados | `pnpm db:types` (después de cada migración) |
| DB: servicios | `pnpm db:start` · `pnpm db:stop` · `pnpm db:env` (reescribe `.env.local`) |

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

| Layer | May import from | Must never |
|---|---|---|
| `src/app/**` | `components`, `server`, `lib` | importar la carpeta de otra ruta |
| `src/components/**` | `lib`, otros componentes; acciones de `server` solo como prop o `action=` | importar `src/lib/supabase/admin.ts` |
| `src/server/**` | `lib` | importar componentes React |
| `src/lib/supabase/admin.ts` | `lib/env` | ser importado fuera de `src/server/**`, `src/app/api/**`, `src/lib/email/**`, `src/lib/pdf/**`, `src/lib/rate-limit.ts` |
| `scripts/*.mjs` | solo módulos `node:` | importar nada de `src/` |

**Where things live.**

| Concern | Single source of truth |
|---|---|
| Esquema de BD | `supabase/migrations/` (una migración nueva por cambio) → `pnpm db:types` → `src/lib/supabase/database.types.ts` |
| Permisos | tabla `permissions` + `has_permission(org, code)` en SQL; en TS `getSessionContext().can(code)` |
| Env | `src/lib/env.ts` — lectura perezosa por grupo; nunca lea `process.env` en otro archivo |
| Errores | `toResultError` en `src/lib/result.ts` traduce SQLSTATE (`MM001`–`MM012`, `23505`, `42501`) a códigos |
| Máquina de estados | `private.order_transitions` (BD) y su espejo `src/lib/orders/state-machine.ts` |
| Textos | `messages/catalog.json` (`{ es, en }`, mismas claves) |
| Tokens de diseño | `src/app/globals.css` (`@theme`) y `src/lib/design/tokens.ts` |
| Rutas de Storage | `src/lib/storage/paths.ts` — el primer segmento siempre es el `organization_id` |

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

| Role | Light | Dark | Used for |
|---|---|---|---|
| Primary | `#0E2C4F` | `#3DBFA0` | botones primarios, títulos, sidebar |
| Accent | `#1F9E7E` | `#3DBFA0` | estados activos, foco, iconos (no texto pequeño) |
| CTA | `#157A60` | `#3DBFA0` | botón principal con texto blanco |
| Link | `#1A4576` | `#3DBFA0` | enlaces |
| Background | `#FAFAF7` | `#0A1F36` | página |
| Surface | `#FFFFFF` | `#10263F` | tarjetas, paneles, modales |
| Border | `#E5E3DE` | `#1A4576` | divisores, inputs |
| Text | `#0E2C4F` | `#FAFAF7` | texto |
| Muted text | `#5C6478` | `#8691A3` | texto secundario, eyebrows |
| Destructive | `#B5473A` | `#E07A6E` | peligro, fuera de rango, vencido |
| Warning (texto) | `#8C5A14` | `#E0A74F` | advertencias |
| Success (texto) | `#157A60` | `#3DBFA0` | confirmaciones |

- **Type:** Manrope (variable 200–800, `src/app/fonts/Manrope.ttf` vía `next/font/local`). Display 800, titulares 700, eyebrow 600 en MAYÚSCULAS con tracking 0.24em, body 16/1.6, datos con `tabular-nums`.
- **Spacing:** base 4 px — 4, 8, 12, 16, 24, 32, 48, 64. Sin valores arbitrarios.
- **Radius:** 8 px botones, inputs y tarjetas; completo para avatares y badges.
- **Elevation:** casi plano — borde de 1 px; popover `0 4px 12px rgba(14, 44, 79, 0.08)`; modal `0 12px 32px rgba(14, 44, 79, 0.12)`.
- **Motion:** 150 ms `cubic-bezier(0.2, 0, 0, 1)`; solo transform y opacity; respetar `prefers-reduced-motion`.
- **Layout:** ancho máximo 1200 px; `lg` (1024) cambia bottom-nav → sidebar; objetivos táctiles ≥ 44 px en la app del técnico.
- **Gráficos:** `#0E2C4F` → `#1F9E7E` → `#1A4576` → `#3DBFA0` → `#157A60` → `#5C6478` → `#8691A3`.

## Environment

| Variable | Required | Used by | Source |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | yes (paso 11+) | `src/lib/env.ts` | `pnpm db:env` / Supabase → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes (paso 11+) | `src/lib/env.ts` | `pnpm db:env` / Supabase → API Keys |
| `SUPABASE_SERVICE_ROLE_KEY` | yes (paso 16+) | `src/lib/supabase/admin.ts` | `pnpm db:env` / Supabase → API Keys |
| `NEXT_PUBLIC_SITE_URL` | yes (paso 14+) | enlaces de correo | local `http://127.0.0.1:3000` |
| `EMAIL_TRANSPORT` | yes (paso 40+) | `src/lib/email/send.ts` | `log` local, `resend` producción |
| `RESEND_API_KEY` | solo con `resend` | `src/lib/email/send.ts` | resend.com → API Keys |
| `RESEND_DEFAULT_FROM` | yes (paso 40+) | `src/lib/email/send.ts` | dirección del dominio verificado |
| `CRON_SECRET` | yes (paso 38+) | `src/app/api/cron/daily/route.ts` | `openssl rand -hex 32` |
| `LOG_LEVEL` | no | `src/lib/log.ts` | `info` por defecto |
| `VERCEL_ENV` | no (la fija Vercel) | `isProduction()` en `src/lib/env.ts` | automática en Vercel; ausente en local y CI |
| `CI` | no (la fija GitHub Actions) | `playwright.config.ts` | automática en CI; ausente en local |

`.env.example` is committed and stays in sync. `.env*` files with real values never are.

## Rules

Deferred conventions — read the matching file before editing that area:

| File | Applies to |
|---|---|
| `.claude/rules/database.md` | `supabase/**` |
| `.claude/rules/server.md` | `src/server/**`, `src/app/api/**`, `src/lib/**` |
| `.claude/rules/ui.md` | `src/app/**/*.tsx`, `src/components/**`, `messages/**` |
| `.claude/rules/tests.md` | `tests/**`, `supabase/tests/**` |

## Non-negotiable

1. **Toda tabla con RLS y aislamiento por `organization_id`;** una fila de otra organización o de otro cliente es invisible (404), nunca 403 con datos.
2. **Costos invisibles sin `costs.view`:** técnicos, líderes, control y clientes nunca ven costos ni márgenes, tampoco por API directa.
3. **El cliente admin (service role) solo en servidor** y solo después de verificar el permiso del usuario.
4. Never commit secrets, `.env.local`, or generated build output.
5. Never edit generated files by hand: migraciones ya en `main`, `src/lib/supabase/database.types.ts`, `src/components/ui/**` salvo ajustes de tokens.
6. Never mark a task done with a failing gate command, and never edit a `verify` command to make it pass.
7. No modifique `blueprints/` (es el plan, no código del proyecto), salvo el campo `status` de cada tarea en `tasks.json`.
```

### 19.2 `AGENTS.md`

Archivo: `workspace/AGENTS.md`. Contenido completo:

```markdown
# My Maintenance Intelligence — agent instructions

SaaS multiempresa de mantenimiento electromecánico (Next.js 16 + Supabase), interfaz en español de Costa Rica e inglés.

## Commands

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Dev / build | `pnpm dev` · `pnpm build` · `pnpm smoke /api/health=200 /=307` |
| Typecheck / lint / format | `pnpm typecheck` · `pnpm lint` · `pnpm format` |
| Unit / E2E | `pnpm test` · `pnpm test:e2e` |
| Base de datos (Docker) | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types` |
| Nueva migración | `pnpm exec supabase migration new <nombre>` |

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
```

### 19.3 `.claude/settings.json`

Archivo: `workspace/.claude/settings.json`. Cada subcomando de cada `Verify` de §9 y de cada línea de §20.1
tiene su entrada exacta (separando por `&&`, `||`, `;`, `|`): `pnpm lint`, `pnpm typecheck`, `pnpm build`,
`pnpm format`, `pnpm test` y `pnpm test tests/unit/…`, `pnpm test:e2e` y `pnpm test:e2e tests/e2e/…`,
`pnpm smoke /api/health=200 /=307`, `node scripts/smoke.mjs /no-existe=200` (paso 1), `pnpm db:reset`,
`pnpm db:test`, `pnpm db:types`, `pnpm install --frozen-lockfile`, `test` (para las formas
`rc=0; cmd || rc=$?; test "$rc" -eq N` y `missing=0; …; test "$missing" -eq 0`; la variable se llama `rc`
y no `status` porque en zsh —la shell por defecto de macOS— `status` es de solo lectura) y `tail -n 1`
(§20.1). `grep`, `wc` y los `git` de solo lectura son comandos de lectura incorporados. La casilla de §20.1 que vuelve a correr el Bootstrap completo la ejecuta una persona (lista de lanzamiento manual): sus comandos de toolchain (`node -p`, `pnpm -v`, `mkdir -p docs/source`, …) no están en la allowlist a propósito. Del Bootstrap:
`npm install -g --allow-scripts=pnpm pnpm@12.26.0` y el `rm -f` exacto de los cinco SVG del scaffold. Los `git add -A`,
`git commit` y `git tag` cubren cada Checkpoint; `git reset --hard step-…` es el rollback de la regla 7 de §9.
Las entradas de `pnpm dlx` están fijadas a un paquete y una versión (`create-next-app@16.5.0`,
`shadcn@4.24.1`) para que una segunda corrida del Bootstrap no se detenga; no hay comodines de intérprete,
de red ni de ejecutor de paquetes. La primera corrida del Bootstrap ocurre antes de que este archivo exista en
la raíz, así que sus permisos los da la sesión que lo ejecuta. Los `deny` desalientan, no aíslan: la
protección real de secretos es que `.env.local` contiene solo valores locales (§14).

```json
{
  "permissions": {
    "allow": [
      "Bash(pnpm install)",
      "Bash(pnpm install --frozen-lockfile)",
      "Bash(pnpm dev)",
      "Bash(pnpm build)",
      "Bash(pnpm typecheck)",
      "Bash(pnpm lint)",
      "Bash(pnpm format)",
      "Bash(pnpm test)",
      "Bash(pnpm test tests/unit/:*)",
      "Bash(pnpm test:e2e)",
      "Bash(pnpm test:e2e tests/e2e/:*)",
      "Bash(pnpm smoke /api/health=200 /=307)",
      "Bash(node scripts/smoke.mjs /no-existe=200)",
      "Bash(pnpm db:check)",
      "Bash(pnpm db:start)",
      "Bash(pnpm db:stop)",
      "Bash(pnpm db:reset)",
      "Bash(pnpm db:test)",
      "Bash(pnpm db:types)",
      "Bash(pnpm db:env)",
      "Bash(pnpm exec supabase migration new:*)",
      "Bash(pnpm exec supabase status)",
      "Bash(pnpm exec supabase init)",
      "Bash(pnpm exec playwright install chromium)",
      "Bash(pnpm exec biome check --write .)",
      "Bash(pnpm view react-is@19.3.1 version)",
      "Bash(pnpm add -E:*)",
      "Bash(pnpm add -D -E:*)",
      "Bash(pnpm dlx create-next-app@16.5.0:*)",
      "Bash(pnpm dlx shadcn@4.24.1:*)",
      "Bash(npm pkg set:*)",
      "Bash(npm install -g --allow-scripts=pnpm pnpm@12.26.0)",
      "Bash(rsync -a --ignore-existing:*)",
      "Bash(rm -f public/file.svg public/globe.svg public/next.svg public/vercel.svg public/window.svg)",
      "Bash(docker info)",
      "Bash(test:*)",
      "Bash(tail -n 1)",
      "Bash(git status:*)",
      "Bash(git diff:*)",
      "Bash(git log:*)",
      "Bash(git show:*)",
      "Bash(git add -A)",
      "Bash(git commit:*)",
      "Bash(git tag:*)",
      "Bash(git ls-files:*)",
      "Bash(git check-ignore:*)",
      "Bash(git rev-list:*)",
      "Bash(git rev-parse:*)",
      "Bash(git init -b main)",
      "Bash(git reset --hard step-:*)"
    ],
    "deny": [
      "Read(./.env)",
      "Read(./.env.local)",
      "Read(./.env.*.local)",
      "Bash(git push:*)",
      "Bash(pnpm exec supabase db push:*)",
      "Bash(pnpm exec supabase link:*)",
      "Bash(supabase db push:*)",
      "Bash(pnpm exec supabase projects delete:*)"
    ]
  }
}
```

### 19.4 Project skills — `.claude/skills/<name>/SKILL.md`

| Skill | Triggers on | What it automates |
|---|---|---|
| `add-migration` | "migración", "tabla nueva", "columna", "política RLS", "trigger", "función SQL"; tocar `supabase/migrations` | migración con la CLI, RLS con `apply_standard`, políticas de la matriz, prueba pgTAP, `db:reset`/`db:test`/`db:types` |
| `add-server-action` | crear o cambiar `src/server/**`; "acción", "guardar", "enviar", "aprobar" | guard → zod → cliente con sesión → `toResultError`/`ok`, `revalidatePath` |
| `add-e2e-spec` | crear `tests/e2e/*.spec.ts`; probar un flujo, un guard o el aislamiento | spec con fábricas de `helpers.ts`, `login()`, localizadores accesibles, `db:reset` + spec |

Archivo `workspace/.claude/skills/add-migration/SKILL.md`:

````markdown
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
3. Agregue las políticas de la *Matriz de políticas RLS* de §4 para esa tabla, usando `public.auth_orgs_with('<permiso>')` o `public.has_permission(organization_id, '<permiso>')`, siempre `to authenticated`.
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
````

Archivo `workspace/.claude/skills/add-server-action/SKILL.md`:

````markdown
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
````

Archivo `workspace/.claude/skills/add-e2e-spec/SKILL.md`:

````markdown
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
````

### 19.5 `.claude/rules/*.md`

| File | `paths` globs | Covers |
|---|---|---|
| `.claude/rules/database.md` | `supabase/**` | migraciones, `apply_standard`, FK compuestas, patrones RLS P1–P4, `security definer`, SQLSTATE propios, costos, Storage, pgTAP |
| `.claude/rules/server.md` | `src/server/**`, `src/app/api/**`, `src/lib/**` | orden guard → zod → cliente → `Result`, env perezosa, frontera del cliente admin, `Origin`/`Host`, runtime de PDF, zona horaria |
| `.claude/rules/ui.md` | `src/app/**/*.tsx`, `src/components/**`, `messages/**` | Server Components, tokens, Manrope, patrón de sección, accesibilidad, textos es/en |
| `.claude/rules/tests.md` | `tests/**`, `supabase/tests/**` | Vitest y su env falsa, convención de imports, fábricas E2E, `login()`, propiedades en lugar de conteos, pgTAP |

Archivo `workspace/.claude/rules/database.md`:

```markdown
---
description: Esquema, migraciones, RLS y pruebas de base de datos de Supabase
paths:
  - "supabase/**"
---

# Base de datos (Supabase)

- Una migración nueva por cambio: `pnpm exec supabase migration new <nombre_snake_case>`. Nunca edite una que ya está en `main`; nunca invente ni renombre el archivo que crea la CLI.
- Toda tabla de `public`: `select private.apply_standard('public.<tabla>')` justo después del `create table` (RLS, `revoke all … from anon`, columnas `created_by/created_at/updated_by/updated_at/is_active`, auditoría, índice en `organization_id`).
- Aislamiento: `organization_id uuid not null` y FK compuesta `(organization_id, <padre>_id)` hacia `unique (organization_id, id)` del padre. Una fila nunca apunta a un padre de otra organización.
- Políticas solo `to authenticated`, con los patrones P1–P4 de §4 de `blueprint.md`: `organization_id in (select public.auth_orgs_with('<permiso>'))`, asignación con `public.auth_assigned_order_ids()`, usuario del cliente con `public.auth_client_id()`.
- Funciones `security definer`: `set search_path = ''`, todo nombre calificado, `revoke execute … from public, anon`, `grant` explícito al rol que la usa. Funciones solo para el cron: `grant … to service_role`.
- Errores de negocio con SQLSTATE propios `MM001`–`MM012` (tabla en §5 de `blueprint.md`); nunca `raise exception` sin `errcode`.
- Las vistas llevan `with (security_invoker = on)`.
- Costos (`part_costs`, `work_order_part_costs`, `user_cost_rates`, `work_order_labor_costs`, `billing_records`, `order_cost_summary`, `analytics_costos`) solo legibles con `costs.view` (repuestos: también `parts.view_cost`).
- Storage: el primer segmento de la ruta es el `organization_id`; ningún bucket es público; sin `update`/`delete` para `authenticated`.
- Pruebas pgTAP en `supabase/tests/database/NN_<nombre>.test.sql`: `begin; select plan(n); … select * from finish(); rollback;`. Use `tests.authenticate_as(<uuid>)` y `tests.clear_auth()` de `seed.sql`. Cada política: un caso permitido y uno denegado.
- Afirme propiedades, no conteos escritos a mano: compare con filas que la propia prueba cuenta.
- `supabase/seed.sql` solo corre en local y CI; usa los UUID fijos de §4 *Seed data*.
- Después de cada migración: `pnpm db:reset && pnpm db:test && pnpm db:types`.
- Si edita `supabase/config.jsonc` (JSON con comentarios; Biome no lo toca), el siguiente `pnpm db:*` reinicia Supabase local para aplicarlo.
```

Archivo `workspace/.claude/rules/server.md`:

```markdown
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
```

Archivo `workspace/.claude/rules/ui.md`:

```markdown
---
description: Páginas, componentes, textos y sistema de diseño
paths:
  - "src/app/**/*.tsx"
  - "src/components/**"
  - "messages/**"
---

# Interfaz

- Server Components por defecto; `"use client"` solo en la hoja que necesita estado, efectos o eventos.
- Solo las clases que genera el `@theme` de `src/app/globals.css` a partir de los tokens de §7; ningún hex suelto en componentes.
- Manrope por la variable `--font-manrope`; radio `rounded-lg` (8 px); espaciado de la escala 4/8/12/16/24/32/48/64.
- Patrón de sección: eyebrow en MAYÚSCULAS → titular corto que termina en punto → texto de apoyo en el token `--fg-muted`.
- Un `h1` por página. Toda entrada con `<Label>` asociado; errores como texto bajo el campo con `aria-invalid` y `aria-describedby`.
- Estado nunca solo por color: semáforos y estados llevan texto ("Rojo – reemplazo recomendado", "Vencido").
- App del técnico y navegación móvil: objetivos táctiles ≥ 44 × 44 px; sin scroll horizontal a 375 px.
- Respete `prefers-reduced-motion`; animaciones de 150–200 ms solo con transform y opacity.
- Todo texto visible existe en `messages/catalog.json` en `es` y `en` con las mismas claves; español de Costa Rica con "usted", frases cortas, sin emojis.
- Logo: `public/brand/simbolo.png` (claro) y `simbolo-blanco.png` (oscuro), con `alt="My Maintenance Intelligence"`, nunca recoloreado.
- Cada lista tiene estado vacío, de carga (`Skeleton`) y de error con acción para reintentar.
- `src/components/ui/**` es de shadcn: ajuste tokens, no reescriba la lógica.
```

Archivo `workspace/.claude/rules/tests.md`:

```markdown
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
```

### 19.6 Verify-critical config and local infrastructure

Bundle mode: cada archivo de esta tabla es un archivo real con contenido completo en `workspace/`, en la ruta
que ocupa en el proyecto; llega a la raíz con la copia de §10 antes del paso 1. Ningún paso los crea: los
pasos 2 y 70 **editan** `next.config.ts` y ningún otro paso edita los demás.

| File | Path in the project | Which `Verify` commands need it | Resolution/env handling it carries | Bundle-path exclusion |
|---|---|---|---|---|
| Versión de Node | `.nvmrc` | CI de los pasos 8+ (`node-version-file`); Bootstrap | `24` | n/a — ninguna herramienta recorre el árbol con él |
| Variables documentadas | `.env.example` | ningún `Verify` lo ejecuta; §20.1 comprueba que está comprometido y no ignorado | todas las claves de §10 con valores vacíos o locales evidentes | n/a |
| Lint y formato | `biome.json` | `pnpm lint` y `pnpm format` en todos los pasos; Bootstrap punto 14 | `css.parser.tailwindDirectives: true` (Tailwind v4); `vcs.useIgnoreFile` (respeta `.gitignore`: `.next`, `next-env.d.ts`, `.env.*`); excluye `tsconfig.json` (Next lo reescribe), `supabase/config.jsonc` (lo genera `supabase init` y lo edita a mano el paso 15: Biome nunca lo reformatea ni lo analiza) y `src/lib/supabase/database.types.ts` (lo regenera `pnpm db:types` después de `pnpm format` en el mismo Verify); excluye `docs/` (`"!!docs"`: Biome 2.6 formatea Markdown y rellenaría las tablas de `docs/DECISIONS.md`, rompiendo el criterio literal `| # | Decisión |` del paso 8 — corregido durante el build, 2026-12-06); linter apagado en `src/components/ui/**` (shadcn) | `"!!blueprints"` en `files.includes` |
| TypeScript | `tsconfig.json` | `pnpm typecheck` y `pnpm build` en todos los pasos | `"paths": { "@/*": ["./src/*"] }`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `plugins: [{ "name": "next" }]`; incluye `.next/types` y `.next/dev/types` para que Next no tenga que reescribirlo; `pnpm typecheck` es `next typegen && tsc --noEmit` porque `next-env.d.ts` está ignorado por git y los tipos globales de rutas de Next 16 (`LayoutProps`, `PageProps`) solo existen después de `next typegen` (sin él, `tsc` falla en el scaffold con `Cannot find name 'LayoutProps'`) | `"exclude": ["node_modules", "blueprints", "supabase"]` |
| Next | `next.config.ts` | `pnpm build`, `pnpm smoke` (pasos 1+) | `cacheComponents: false`, `poweredByHeader: false`; el paso 2 lo envuelve con next-intl y el 70 agrega cabeceras | n/a — Next solo compila `src/app` y lo que se importa desde ahí |
| PostCSS / Tailwind | `postcss.config.mjs` · `src/app/globals.css` (paso 4) | `pnpm build` (Tailwind v4) | plugin `@tailwindcss/postcss`; la detección automática de fuentes de Tailwind v4 recorre el repositorio | `@source not "../../blueprints";` en `src/app/globals.css` (paso 4, justo después del último `@import`) |
| Vitest | `vitest.config.ts` | todo `pnpm test` y `pnpm test tests/unit/…` de §9, desde el paso 1 | `resolve.alias { "@": src }` (sin `vite-tsconfig-paths`); `environment: "jsdom"`; `setupFiles: ["./tests/setup.ts"]`; `server.deps.inline: ["next-intl"]`; no lee `.env.local` | `exclude: ["node_modules/**", "blueprints/**", ".next/**", "tests/e2e/**"]` |
| Playwright | `playwright.config.ts` | todo `pnpm test:e2e …` (pasos 5–7 y cada paso con `tests/e2e/`) | `process.loadEnvFile(".env.local")` si existe (los helpers leen la service role); `webServer` = `pnpm build && pnpm exec next start --port 3100`, espera `/api/health`; `workers: 1`; `reuseExistingServer: false` | `testDir: "./tests/e2e"` y `testIgnore: ["**/blueprints/**"]` |
| Setup de unitarias | `tests/setup.ts` | todo `pnpm test …` | `@testing-library/jest-dom/vitest`, `cleanup()`, y valores falsos de todas las variables de §10 (env perezosa de `src/lib/env.ts` nunca falla en unitarias) | n/a |
| Helpers E2E | `tests/e2e/helpers.ts` | todo spec de `tests/e2e/` que inicie sesión o prepare datos (desde el paso 6) | `login(page, user \| email)` con `x-forwarded-for` aleatorio; `USERS`, `DEMO_PASSWORD`, IDs de fixtures; `supabaseAdmin()`, `supabaseAs(user \| email)`; fábricas `createPreventiveOrder`, `createCorrectiveOrder`, `startedOrder`, `fillRequiredResults`, `completedOrder`, `acceptedOrder`, `sentQuote`, `transition`, `crDate`; cliente Supabase sin tipos (no depende de `database.types.ts`) | n/a — Playwright solo recorre `tests/e2e` |
| Smoke | `scripts/smoke.mjs` | `pnpm smoke /api/health=200 /=307` (pasos 1, 3, 69, 70; §20.1) y `node scripts/smoke.mjs /no-existe=200` (paso 1) | `process.loadEnvFile(".env.local")` si existe antes de lanzar `next start --port 3100`; salida 0/1/2 descrita en el paso 1 | n/a |
| Env local | `scripts/write-env-local.mjs` | `pnpm db:env` y todo `pnpm db:reset`/`db:test`/`db:start` | escribe `.env.local` desde `supabase status -o json` (`API_URL`, `ANON_KEY` o `PUBLISHABLE_KEY`, `SERVICE_ROLE_KEY` o `SECRET_KEY`) y conserva otras claves existentes | n/a |
| Docker / Supabase | `scripts/require-docker.mjs` | `pnpm db:check`, `db:start`, `db:reset`, `db:test` (pasos 9+) | `docker info` con el mensaje de §10; con `--ensure-running` arranca Supabase si no corre, lo **reinicia** si `supabase/config.jsonc` es más nuevo que `supabase/.temp/mmi-config-applied` (así el paso 15 se aplica), y escribe `.env.local` | n/a |

**Binarios preexistentes** (ya están en `workspace/`, los puso el dueño; el blueprint no los genera ni los
reescribe, y la copia con `--ignore-existing` los lleva a la raíz): `public/brand/simbolo.png`,
`public/brand/simbolo-blanco.png`, `src/app/fonts/Manrope.ttf`, `src/app/fonts/OFL.txt`.

**Servicio local (Supabase).** Los gates desde el paso 9 necesitan Postgres, Auth y Storage. Las cuatro partes:
(1) lo arranca la CLI de Supabase (`supabase start`, devDependency `supabase@3.5.0`, §11), que fija sus propias
imágenes por versión de CLI y espera a que los servicios acepten conexiones — no hay `docker-compose.yml` porque
la CLI es el proveedor; su configuración es `supabase/config.jsonc`, generado por `supabase init` en el Bootstrap;
(2) la variable que apunta a él es `NEXT_PUBLIC_SUPABASE_URL` con el valor local literal `http://127.0.0.1:54321`
en §10 y en `.env.example`, y `.env.local` la escribe `pnpm db:env`; (3) los comandos son `pnpm db:start`
(levantar), `pnpm db:stop` (bajar) y `pnpm db:reset` (recrear con seed), en §10 y en §19.1; (4) los tres están en
`permissions.allow` de §19.3. Decisión deliberada: desarrollo y pruebas usan la **misma** base local de un solo
desarrollador, y cada gate de base de datos o E2E empieza con `pnpm db:reset`; CI corre en una base efímera.

**Cómo llega el entorno a cada herramienta** (un solo mecanismo por herramienta, presente en cada lugar donde
se invoca):

| Herramienta | Lee | Mecanismo |
|---|---|---|
| `next build` / `next start` / `next dev` (incluido el `webServer` de Playwright y `scripts/smoke.mjs`) | variables de §10 | Next carga `.env.local` por sí mismo |
| Playwright (helpers) | URL, ANON, SERVICE_ROLE, `CRON_SECRET` | `process.loadEnvFile(".env.local")` en `playwright.config.ts` |
| `scripts/smoke.mjs` | las mismas que Next | `process.loadEnvFile(".env.local")` en el script antes de lanzar `next start` |
| Vitest | variables de §10 (valores falsos) | `tests/setup.ts` en `setupFiles`; `vi.stubEnv` por prueba |
| CLI de Supabase (`db:reset`, `db:test`, `db:types`, `migration new`) | ninguna variable de la app | `supabase/config.jsonc` |
| `scripts/write-env-local.mjs`, `scripts/require-docker.mjs` | ninguna | — |
| CI (`.github/workflows/ci.yml`, paso 8) | job `quality`: ninguna (env perezosa); jobs `database` y `e2e`: las locales | `pnpm db:reset` escribe `.env.local` en el runner antes de `pnpm test:e2e` |

#### Resolution convention matrix

**The convention, stated once:** el código de `src/` y las pruebas unitarias importan módulos del proyecto con
el alias `@/` → `src/` y especificadores **sin extensión** (`@/lib/result`); los specs E2E importan **solo con
rutas relativas sin extensión** (`./helpers`, `../../src/lib/money/tax`) y un módulo de `src/` importado por un
spec no usa `@/`; los scripts `scripts/*.mjs` son JavaScript ESM que importan **solo** módulos `node:`.

| Context | Command that exercises it | Convention as it appears there | Config + literal setting that makes it work |
|---|---|---|---|
| Application source | `pnpm typecheck` · `pnpm dev` | `import { ok } from "@/lib/result";` | `tsconfig.json` — `"paths": { "@/*": ["./src/*"] }` con `"moduleResolution": "bundler"` (acepta especificadores sin extensión) |
| Test files (Vitest) | `pnpm test tests/unit/<archivo>` | `import { GET } from "@/app/api/health/route";` | `vitest.config.ts` — `resolve.alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) }`; Vite resuelve `.ts`/`.tsx` sin extensión |
| Standalone scripts | `node scripts/smoke.mjs /api/health=200 /=307` · `node scripts/write-env-local.mjs` · `node scripts/require-docker.mjs --ensure-running` | `import { spawn } from "node:child_process";` — nunca un módulo de `src/` | Node 24 resuelve `node:` de forma nativa; los `.mjs` no entran en `tsc` (el `include` de `tsconfig.json` solo lista `.ts`/`.tsx`/`.mts`) y Biome los lintea como JS |
| Build / bundle | `pnpm build` | `@/…` sin extensión | Next 16 (Turbopack) lee `paths` de `tsconfig.json` |
| E2E (Playwright) | `pnpm test:e2e tests/e2e/quotes.spec.ts` | `import { createCorrectiveOrder } from "./helpers";` · `import { computeQuoteTotals } from "../../src/lib/money/tax";` | el cargador TypeScript de Playwright resuelve rutas relativas sin extensión; no se depende de `paths` (Playwright pide `baseUrl` para el mapeo y este `tsconfig.json` no lo usa) |
| SQL (CLI de Supabase) | `pnpm db:reset` · `pnpm db:test` | migraciones en orden de prefijo de la CLI; pruebas `supabase/tests/database/*.test.sql` | convención propia de la CLI; ningún import |

#### Cross-artifact value reconciliation

| Shared value | Single source — the file that decides it | Literal value | Every other place it appears | Compared |
|---|---|---|---|---|
| Puerto de E2E y smoke | `playwright.config.ts` — `const PORT` | `3100` | `scripts/smoke.mjs` `const PORT` · `supabase/config.jsonc` `auth.additional_redirect_urls` (paso 15) `http://127.0.0.1:3100/**` · §12 · §13 · §19.1 | yes |
| URL de desarrollo | `scripts/write-env-local.mjs` — `NEXT_PUBLIC_SITE_URL` | `http://127.0.0.1:3000` | `.env.example` · `tests/setup.ts` · `supabase/config.jsonc` `auth.site_url` (paso 15) · §10 · §12 · §19.1 | yes |
| URL de Supabase local | `supabase status -o json` → `API_URL` (`api.port` 54321 por defecto de `supabase/config.jsonc`) | `http://127.0.0.1:54321` | `.env.example` · `tests/setup.ts` · §10 | yes |
| Ruta de salud | `src/app/api/health/route.ts` (paso 1) | `/api/health` | `scripts/smoke.mjs` (espera y argumento) · `playwright.config.ts` `webServer.url` · §5 · §16 · §20.1 | yes |
| Tipos generados | `package.json` `scripts.db:types` (§10) | `src/lib/supabase/database.types.ts` | `biome.json` exclusión · §10 *Files that must be committed* · `files` de cada paso de datos en `tasks.json` · §3 | yes |
| Ruta del bundle | este bundle | `blueprints` | `biome.json` `"!!blueprints"` · `tsconfig.json` `"blueprints"` · `vitest.config.ts` `"blueprints/**"` · `playwright.config.ts` `"**/blueprints/**"` | yes |
| Raíz de unitarias | `vitest.config.ts` — `include` | `tests/unit/**/*.test.{ts,tsx}` | cada `pnpm test tests/unit/…` de §9 y `tasks.json` · `.claude/settings.json` `Bash(pnpm test tests/unit/:*)` | yes |
| Raíz de E2E | `playwright.config.ts` — `testDir` | `./tests/e2e` | cada `pnpm test:e2e tests/e2e/…` · `vitest.config.ts` `exclude` `tests/e2e/**` · `.claude/settings.json` `Bash(pnpm test:e2e tests/e2e/:*)` | yes |
| Contraseña de demo | `supabase/seed.sql` `tests.create_user` (paso 9) | `Mmi-Demo-2026!` | `tests/e2e/helpers.ts` `DEMO_PASSWORD` · §4 *Seed data* | yes |
| Usuarios y UUID sembrados | `supabase/seed.sql` (pasos 10, 20, 23) | p. ej. `00000000-0000-4000-8000-00000000a001` / `admin@demo.mmi.test` | `tests/e2e/helpers.ts` `USERS`, `ORG_A`, `CLIENT_1`, `EQUIPMENT` · §4 *Seed data* · pasos 67 y 71 | yes |
| Ruta del cron | `src/app/api/cron/daily/route.ts` (paso 38) | `/api/cron/daily` | `vercel.json` (paso 70) · `tests/unit/vercel-config.test.ts` · §5 | yes |
| Claves de `.env.local` | §10 *Environment variables* | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `EMAIL_TRANSPORT`, `RESEND_DEFAULT_FROM`, `CRON_SECRET` | `scripts/write-env-local.mjs` · `.env.example` · `tests/setup.ts` · `tests/e2e/helpers.ts` · §19.1 | yes |
| Secreto de cron local | `scripts/write-env-local.mjs` | `local-cron-secret-change-me` | §10 | yes |
| Remitente por defecto | §10 | `My Maintenance Intelligence <no-responder@mmi.test>` | `.env.example` · `scripts/write-env-local.mjs` · `tests/setup.ts` | yes |
| Major de Node | `.nvmrc` | `24` | `npm pkg set engines.node=24.x` (§10) · `node-version-file: .nvmrc` (paso 8) · Vercel 24.x (§12) | yes |
| Versión de pnpm | §10 Bootstrap | `12.26.0` | `packageManager=pnpm@12.26.0` · CI (paso 8) · `.claude/settings.json` | yes |
| Fuente | `src/app/fonts/Manrope.ttf` (binario preexistente) | `./src/app/fonts/**` | `src/app/layout.tsx` (paso 3) · `src/lib/pdf/fonts.ts` (paso 49) · `next.config.ts` `outputFileTracingIncludes` (paso 70) | yes |

Cada contrato se ejercita en el primer paso donde existen ambos lados: puerto 3100 y `/api/health` → paso 1
(`pnpm smoke`, que **ejecuta** el build); tipos generados y exclusión de Biome → paso 9 (`pnpm db:types` seguido
de `pnpm lint`); exclusiones de `blueprints/` → último punto del Bootstrap y paso 1 (`pnpm lint`, `pnpm
typecheck`, `pnpm test`); contraseña y UUID sembrados → paso 12 (`auth-login.spec.ts`); cron → paso 38
(prueba unitaria) y paso 70 (`vercel-config.test.ts`); fuente → paso 3 (`pnpm build` + `pnpm smoke`) y
paso 49 (prueba del PDF).

#### Byte-exact artifact reconciliation

NOT APPLICABLE — this blueprint authors no byte-exact expected output. Los gates comparan propiedades: el
encabezado exacto de un CSV (que define el propio paso), `%PDF-` al inicio, `PK` al inicio de un XLSX, filas
devueltas y códigos de salida.

---

## 20. Acceptance Gate, Risks & Decision Log

### 20.1 Global acceptance gate

El proyecto está **terminado** cuando cada comando de abajo sale 0 en un checkout limpio, con Docker en
ejecución y este bundle presente en `blueprints/`. Es el mismo conjunto que corre CI.

```bash
pnpm install --frozen-lockfile           # expect: exit 0
pnpm typecheck                           # expect: exit 0, cero errores
pnpm lint                                # expect: exit 0, cero errores
pnpm test                                # expect: exit 0, 0 failed, 0 skipped
pnpm db:reset                            # expect: exit 0 — migraciones + seed
pnpm db:test                             # expect: exit 0 — incluye la matriz RLS 90, 91 y 92
pnpm test:e2e                            # expect: exit 0, 0 failed — construye y sirve en :3100
pnpm build                               # expect: exit 0
pnpm smoke /api/health=200 /=307         # expect: exit 0 — el build arranca y responde
pnpm test:e2e tests/e2e/a11y.spec.ts     # expect: exit 0 — 0 fallas de la verificación de accesibilidad
```

Cada expectativa es una propiedad, no un conteo. Cada línea sale 0 en un build correcto; no hay `!` ni
`test $? -ne 0`.

Plus these manual gates — the post-build launch checklist — each checked once before launch:

- [ ] Cada paso de §9 tiene su tag: `git tag -l 'step-*' | wc -l` imprime `72` (un tag por paso del step map de §9). El repositorio ya existía; §10 lo comprueba con `git rev-parse --git-dir` antes de cualquier commit.
- [ ] Cada archivo de §10 *Files that must be committed* está rastreado, **una ruta por invocación**:
      `missing=0; for f in .env.example .gitignore package.json pnpm-lock.yaml pnpm-workspace.yaml .nvmrc biome.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts playwright.config.ts components.json vercel.json CLAUDE.md AGENTS.md .claude/settings.json scripts/smoke.mjs scripts/write-env-local.mjs scripts/require-docker.mjs tests/setup.ts tests/e2e/helpers.ts supabase/config.jsonc supabase/.gitignore supabase/seed.sql src/lib/supabase/database.types.ts src/app/fonts/Manrope.ttf public/brand/simbolo.png; do git ls-files --error-unmatch "$f" >/dev/null 2>&1 || missing=1; done; test "$missing" -eq 0`
      — exit 0.
- [ ] Ninguno de esos archivos está ignorado, afirmando el código exacto por ruta (1 = no ignorado · 128 = uso incorrecto, y eso ahora falla):
      `bad=0; for f in .env.example CLAUDE.md AGENTS.md .claude/settings.json tests/setup.ts tests/e2e/helpers.ts scripts/smoke.mjs supabase/config.jsonc src/lib/supabase/database.types.ts; do rc=0; git check-ignore -q "$f" || rc=$?; test "$rc" -eq 1 || bad=1; done; test "$bad" -eq 0`
      — exit 0.
- [ ] El archivo de ignorados estaba antes del primer commit del Bootstrap: el commit que agregó `.gitignore` por primera vez es el commit de Bootstrap (el repositorio tenía historia previa, así que no es el commit raíz):
      `test "$(git log --diff-filter=A --format=%s -- .gitignore | tail -n 1)" = "chore: bootstrap"` — exit 0.
- [ ] El Bootstrap de §10 se volvió a correr completo sobre el árbol ya construido, **salió 0** y no cambió nada que importe: `package.json` conserva todas sus dependencias, `pnpm typecheck` y `pnpm lint` siguen en 0 y el bloque no creó un commit nuevo (`git diff --cached --quiet` fue verdadero). Prueba que la copia `rsync --ignore-existing` y los demás guardas salen 0 en el camino que protegen.
- [ ] Cada fila de *Cross-artifact value reconciliation* de §19.6 dice `Compared: yes`, y los gates de arriba corrieron desde la raíz **con el bundle presente**.
- [ ] §9.1 no aplica (greenfield); no hay sistema anterior que retirar.
- [ ] Ningún no-objetivo de §1 quedó construido.
- [ ] Vercel: proyecto creado, Node.js 24.x, región `iad1`, todas las variables de §10 por entorno (`EMAIL_TRANSPORT=resend`, `CRON_SECRET` de `openssl rand -hex 32`), y Settings → Cron Jobs muestra `/api/cron/daily` con su primera invocación en 200.
- [ ] Supabase: proyectos staging y producción en `us-east-1`, producción en plan Pro con PITR activado; `pnpm exec supabase link --project-ref <ref>` y `pnpm exec supabase db push` aplicados en ambos; `site_url` y redirect URLs de Auth apuntan al dominio final; límites de Auth del proyecto revisados (el `"sign_in_sign_ups": 1000` de `supabase/config.jsonc` es solo local); `allow_example_procedures = false` en cada organización de producción.
- [ ] Resend: dominio verificado con SPF y DKIM para cada organización con remitente propio; un aviso real (por ejemplo, una invitación) llega a una bandeja externa con `EMAIL_TRANSPORT=resend`.
- [ ] Procedimientos de seguridad reales aprobados por personal competente del cliente (`docs/SAFETY_GOVERNANCE.md`); ningún procedimiento "EJEMPLO – NO APROBADO" usable en producción.
- [ ] Revisión legal del cliente sobre Ley 8968 (aviso de privacidad y consentimiento de GPS) completada.
- [ ] Los flujos críticos de §13 se recorren a mano en staging con usuarios reales de prueba (sin el seed de demo).
- [ ] Piloto en campo con 1 jefatura, 1 líder, 2 técnicos, 1 cliente y 3–5 equipos durante al menos una semana; las fallas de conectividad reportadas se registran contra la métrica de §1.
- [ ] Un PDF de informe y uno de cotización generados en producción muestran la fuente Manrope (no la de respaldo).
- [ ] `pnpm audit --prod` sin vulnerabilidades altas ni críticas sin plan.
- [ ] Versiones de GitHub Actions (UNVERIFIED en §9 paso 8): la versión mayor de `actions/checkout` y `actions/setup-node` usada en `.github/workflows/ci.yml` (`@v4`) se contrasta con `https://github.com/actions/checkout/releases` y `https://github.com/actions/setup-node/releases` y se actualiza si hay una mayor estable; el primer push a `main` deja los tres jobs de CI en verde.
- [ ] Monitor externo de disponibilidad sobre `GET /api/health` cada 5 minutos (§16) con alerta al responsable técnico.
- [ ] Recorrido solo con teclado de los flujos críticos, una pasada con VoiceOver sobre el wizard y el portal, y una pasada al 200 % de zoom a 375 px (§15).
- [ ] Un error provocado a propósito en preview aparece en Vercel Runtime Logs como `request.error` con `digest` y sin datos personales (§16).
- [ ] Una reversión hecha a propósito en preview ("Promote to Production" sobre el deploy anterior, §12).
- [ ] Cada variable de §10 está definida en producción y ausente del repositorio.

**No warnings are ignored.** A tolerated warning becomes a permanent warning, and the next real one hides
inside it.

### 20.2 Risk register

| Risk | Likelihood | Impact | Early signal | Mitigation |
|---|---|---|---|---|
| Contenido de seguridad sin aprobar bloquea el piloto | M | H | El cliente no entrega procedimientos aprobados antes del piloto | Software listo con ejemplos marcados `is_example`; `allow_example_procedures = false` en producción; `docs/SAFETY_GOVERNANCE.md` (paso 30); la prueba pgTAP del paso 30 impide usar una versión no aprobada. Dueño: jefatura del cliente |
| Fuga de datos entre organizaciones o clientes por permisos granulares + RLS | M | H | Una prueba de la matriz 90–92 falla o un spec de `isolation.spec.ts` ve datos ajenos | Una sola `has_permission`, helpers `auth_org_ids()`/`auth_client_id()`, pgTAP permitido/denegado en cada paso de datos, matriz dinámica del paso 67 y llamada directa con JWT de otro usuario (paso 71). Dueño: responsable técnico |
| Rendimiento de RLS con funciones por fila | M | M | p95 de `/tech/orders/[id]` > 4 s (§16) o consultas lentas en el panel de Supabase | Funciones `stable` envueltas en `(select …)`, índices en `organization_id`/`client_id`; `EXPLAIN ANALYZE` de las consultas principales en §20.4. Dueño: responsable técnico |
| Adopción en campo y conectividad | M | H | Órdenes del piloto sin enviar o técnicos que vuelven al papel | Borrador local, compresión de fotos, PWA, mensajes de red explícitos y piloto acotado (§20.1). Dueño: jefatura |
| Datos personales y GPS (Ley 8968) | M | H | El cliente pregunta por el tratamiento de ubicaciones o firmas | Consentimiento registrado (`gps_consent_at`), aviso de privacidad, revisión legal a cargo del cliente (§20.1). Dueño: cliente |
| Entregabilidad de correo | M | M | Notificaciones `email` con `delivery_status = 'failed'` (métrica de §16) | Dominio verificado SPF/DKIM por organización; el fallo de envío no bloquea la transacción y el cron reintenta hasta 3 veces. Dueño: responsable técnico |
| Alcance grande para un desarrollador único (aceptado) | H | M | Pasos que exceden una sesión o épicas que se alargan | 72 pasos de una sesión en 9 épicas desplegables por separado; `tasks.json` permite reanudar entre sesiones. Dueño: desarrollador |
| Dependencia de proveedor (Supabase/Vercel) | L | H | Cambios de precio o de plan, o incidentes prolongados | Migraciones y código en el repo, exportaciones CSV/XLSX, PITR de Supabase Pro (§20.1). Dueño: dueño del producto |
| La fuente Manrope no viaja con la función serverless y el PDF sale con la fuente de respaldo | M | L | El PDF de producción muestra Helvetica | `outputFileTracingIncludes` de `./src/app/fonts/**` para las dos rutas de PDF (paso 70) y `registerPdfFonts()` con respaldo Helvetica (paso 49); verificación manual en §20.1. Dueño: responsable técnico |

### 20.3 Decision log

`docs/DECISIONS.md` (paso 8) copia esta tabla con el encabezado traducido
`| # | Decisión | Alternativa descartada | Por qué | Se revierte si |`.

| # | Decision | Rejected alternative | Why | Would reverse if |
|---|---|---|---|---|
| 1 | Track ts-node: Next.js App Router con Server Components y server actions | SPA + API REST separada | Una sola capa de autorización y un solo despliegue; las acciones eliminan la API intermedia | Se necesita una app nativa o terceros que consuman una API pública estable |
| 2 | Supabase Postgres con RLS como barrera de datos | Autorización solo en la capa de aplicación | RLS protege también las llamadas directas con el JWT del usuario; es la única barrera que no se puede olvidar en un endpoint | El costo de RLS en consultas grandes supera el presupuesto de latencia de §16 tras optimizar |
| 3 | Supabase Auth | Clerk / Auth.js | Un solo dueño de sesión y `auth.uid()` disponible dentro de las políticas | Se exige SSO empresarial (SAML) que el plan de Supabase no cubra |
| 4 | Migraciones SQL con la CLI de Supabase, sin ORM | Prisma / Drizzle | RLS, triggers y funciones se escriben en SQL de todos modos; un ORM sería un segundo sistema de migraciones | El equipo crece y la mayoría del trabajo pasa a ser CRUD sin lógica en la base |
| 5 | Vercel + Vercel Cron diario | Cola de trabajos con worker | Las tareas periódicas son diarias e idempotentes | Aparece trabajo de larga duración (más que el límite de una función) o colas con reintentos finos |
| 6 | Tailwind CSS v4 + shadcn/ui | Librería de componentes cerrada (MUI) | Tokens CSS-first sin runtime y componentes editables en el repo | La marca exige un sistema de diseño corporativo ya implementado en otra librería |
| 7 | Estado en el servidor; react-query solo en el wizard del técnico | Store global en el cliente | Casi toda la UI es lectura del servidor; el wizard es el único lugar con reintentos y estado local | Varias pantallas necesitan edición colaborativa en tiempo real |
| 8 | Biome como único lint y formato | ESLint + Prettier | Una herramienta, un archivo, más rápida; parser de Tailwind v4 | Se necesita una regla de lint que solo exista como plugin de ESLint |
| 9 | next-intl sin prefijo de idioma en la URL (cookie `NEXT_LOCALE`) | Rutas `/es` y `/en` | Las URLs de órdenes y del portal se comparten por correo y no deben cambiar con el idioma | Se necesita SEO público por idioma |
| 10 | Validación de env perezosa por grupo | Validar todo al arrancar | Cada variable se exige desde el paso que la consume; ningún gate anterior necesita secretos falsos | Un incidente en producción por una variable faltante que una validación al arrancar habría detectado |
| 11 | pnpm instalado con `npm install -g` | Corepack | Corepack no viene con Node ≥ 25 y en Node 24 no está verificado | Corepack vuelve a ser estable y verificado en la versión de Node fijada |
| 12 | El checklist de seguridad previo es siempre bloqueante en pasos críticos | Un interruptor de política "si la política lo exige" | La política que se modela: todo procedimiento aprobado con pasos `is_critical` los exige; un procedimiento sin pasos críticos no bloquea | El cliente documenta trabajos donde un paso crítico no aplica y necesita una excepción auditada |
| 13 | Rate limit del login que permite la solicitud si el RPC falla | Bloquear el login si la base no responde | Disponibilidad del login sobre bloqueo ante fallas de la base; Supabase Auth mantiene sus propios límites | Se detecta abuso de credenciales durante caídas parciales |
| 14 | Copia inmutable (snapshot) de checklist y seguridad en cada orden | Referenciar la versión vigente de la plantilla | Una orden cerrada debe mostrar exactamente lo que se ejecutó aunque la plantilla cambie | Los snapshots crecen más que el almacenamiento presupuestado |
| 15 | Costos en tablas separadas con RLS propia | Permisos por columna | Las políticas de fila son más simples de probar (0 filas) y no dependen de que cada consulta omita columnas | Postgres/Supabase ofrece seguridad por columna verificable con la misma facilidad |
| 16 | PWA con borrador local y reintento de fotos | Offline completo con sincronización | Resolver conflictos multiusuario es un subsistema propio | Más del 20 % de las órdenes del piloto quedan sin enviar por conectividad |
| 17 | `read-excel-file` / `write-excel-file` | exceljs / `xlsx` | exceljs sin mantenimiento desde 2024-01-12; `xlsx` de npm congelado en 0.18.5 | Se necesita leer fórmulas o estilos complejos de Excel |
| 18 | Verificación de accesibilidad propia en Playwright | `@axe-core/playwright` | No estaba en el informe de versiones verificado; sin pin no se instala | `@axe-core/playwright` se verifica con `stack-researcher` y se agrega con versión exacta |
| 19 | Gates por propiedades, sin golden files byte a byte | Snapshots y archivos esperados | Los bytes de PDF, fechas y formatos cambian con versiones de runtime y fuentes | Aparece un formato de salida contractual con un tercero que exige bytes exactos |

### 20.4 What to build next

1. **`EXPLAIN ANALYZE` de las consultas RLS principales** (listas de órdenes, portal, analítica) con un seed de
   volumen — disparador: el p95 de `/tech/orders/[id]` supera 4 s o una organización pasa de 10 000 órdenes.
2. **Límites propios con `checkRateLimit` en otras acciones** (importación, reportes de falla del portal) —
   disparador: un abuso observado o una organización con más de 50 usuarios de cliente.
3. **Modo offline completo con sincronización** — disparador: más del 20 % de las órdenes del piloto quedan sin
   enviar por conectividad.
4. **QR por equipo** sobre `equipment.internal_code` — disparador: la empresa etiqueta físicamente sus equipos.
5. **WhatsApp como canal de `notifications`** — disparador: el correo deja de ser suficiente para avisos urgentes.

---

*End of blueprint. Build order is §9. Stop when §20.1 is green.*
