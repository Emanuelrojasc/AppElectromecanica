# Epic 06: App del técnico

> Después de esta épica el técnico ejecuta su orden en el teléfono —seguridad previa bloqueante con "Detener trabajo", checklist con validación de rango, fotos comprimidas con GPS, actividades y cierre— y el cliente o el líder registran la recepción con firma, con informe PDF inmutable y correo.

| | |
|---|---|
| **Epic id** | `06-technician-app` |
| **Tasks** | `E6-T1` … `E6-T9` |
| **Depends on** | `05-work-orders` |
| **Unlocks** | `07-commercial` |
| **Parallel with** | ninguna |

You do not need any other file to complete this epic. Everything below is repeated here on purpose — con una excepción declarada: el **SQL de las migraciones** vive solo en `blueprint.md` §4 *Schema* (bloque `-- §4.11`, y la versión de `private.validate_transition()` de `-- §4.8` que se reemplaza) y la *Matriz de políticas RLS*. Es la única lectura fuera de esta épica.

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
| Nueva migración | `pnpm exec supabase migration new <nombre>` |
| Base local | `pnpm db:reset` · `pnpm db:test` · `pnpm db:types` |
| Local services | `pnpm db:start` / `pnpm db:stop` |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` passes before any task here is marked done.

Las tareas con base de datos y E2E necesitan Docker Desktop u OrbStack en ejecución; `pnpm db:reset` arranca Supabase local y escribe `.env.local`. You never substitute a fake for a service the acceptance criteria name.

## Directory subtree

```
supabase/
  migrations/*_photos.sql, *_receptions.sql      # NEW (T4, T7)
  tests/database/16_photos.test.sql, 17_receptions.test.sql   # NEW
src/
  lib/
    tech/draft.ts, tech/range.ts   # NEW (T1, T3)
    images/compress.ts             # NEW (T4)
    geo/position.ts                # NEW (T5)
    pdf/fonts.ts, pdf/maintenance-report.tsx, pdf/report-data.ts   # NEW (T8)
    email/templates/notice.tsx     # NEW (T9)
    supabase/database.types.ts     # regenerado
  server/tech/safety-actions.ts, results-actions.ts, photo-actions.ts, close-actions.ts   # NEW
  server/receptions/actions.ts     # NEW (T9)
  components/
    tech/tech-wizard.tsx           # NEW (T1) — edit en T2, T3, T5, T6
    tech/safety-checklist.tsx, stop-work-dialog.tsx, checklist-step.tsx,
         photo-capture.tsx, activities-step.tsx, close-step.tsx   # NEW
    signature/signature-pad.tsx    # NEW (T7)
  app/
    (app)/tech/page.tsx, tech/orders/[id]/page.tsx   # NEW (T1)
    (app)/tech/orders/[id]/sign/page.tsx   # NEW (T9)
    api/v1/orders/[id]/report/route.ts     # NEW (T8)
    (portal)/portal/receptions/[id]/page.tsx   # NEW (T9)
tests/
  unit/draft.test.ts, range.test.ts, compress.test.ts, signature-pad.test.tsx, report-pdf.test.tsx   # NEW
  e2e/tech-safety.spec.ts, tech-photos.spec.ts, tech-close.spec.ts, reception.spec.ts   # NEW
  e2e/helpers.ts                   # exists (workspace) — startedOrder, fillRequiredResults, completedOrder
```

Everything outside this subtree is out of scope. If a task seems to require editing a file not listed here, stop and report — it means the epic boundary is wrong.

## Data model touched here

| Entity | Fields this epic adds or reads | Notes |
|---|---|---|
| `work_order_safety_results`, `work_order_results`, `work_order_activities`, `work_order_stops` | respuestas, valores, `is_out_of_range`, actividades, paradas con motivo y condición insegura | creadas en la épica 05 |
| `work_order_photos` | `storage_path` (`{org}/{order}/…`, si no `23514`), `moment` before/during/after, `step_id`, `latitude`, `longitude`, `accuracy_m`, `gps_status` ok/denied/unavailable/inaccurate | `enforce_gps_policy`: política `required` y GPS no ok → `MM005` |
| `profiles.gps_consent_at` | consentimiento de ubicación (Ley 8968) | se escribe en T1 |
| `work_receptions` | `decision` accepted/accepted_with_notes/rejected, `comment`, `signature_path`, `channel` remote/onsite, `signer_name` | `record_reception` (cliente con `work.accept`), `record_onsite_reception` (líder) |
| `work_order_reports` | `kind` draft/final, `version`, `locale`, `storage_path` | inmutable (`MM010`); `work_orders.report_pdf_path` apunta al último |

La transición `in_progress → completed` exige pasos obligatorios con resultado y foto en cada paso `requires_photo` (`MM002`).

## Contracts

**Consumed** — already exists, do not rebuild:

| From | Interface | Guarantee |
|---|---|---|
| `05-work-orders` | `transitionOrder`, `statusLabel`, `create_work_order`, `deliverPendingNotifications`, `NotificationBell` | ver épica 05 |
| `03-clients-equipment` | `orderPhotoPath`, `signaturePath`, `reportPath` | primer segmento = organización |
| `02-data-security` | `createSupabaseAdminClient()` para URLs firmadas de subida | solo servidor, después de verificar asignación |
| `workspace/` | `tests/e2e/helpers.ts` → `createPreventiveOrder()`, `startedOrder()`, `fillRequiredResults(orderId)`, `completedOrder()` | crean el estado por la API como los usuarios sembrados |

**Produced** — later epics depend on exactly these signatures. Changing one breaks them:

| Export | Signature | Used by |
|---|---|---|
| `src/components/tech/tech-wizard.tsx` → `TechWizard` | pasos montados por componente; la épica 07 agrega "Repuestos" | 07 |
| `src/lib/images/compress.ts` | `fitWithin(w, h, max = 1600)`, `compressImage(file, { max, quality })` | 08 |
| `src/lib/pdf/fonts.ts` | `registerPdfFonts()`, `pdfFontFamily` | 07 |
| `src/lib/pdf/report-data.ts` → `generateAndStoreReport(orderId, kind)` | genera y guarda el PDF | 09 |
| `src/lib/email/templates/notice.tsx` → `renderNotice({ title, body, ctaLabel, ctaUrl, organizationName })` | `{ subject, html, text }` | 07 |
| `src/components/signature/signature-pad.tsx` → `SignaturePad` | `({ onConfirm: (dataUrl: string) => void })` | 09 |

## Conventions that bite in this area

- **Seguridad siempre bloqueante**: "Iniciar trabajo" queda deshabilitado mientras falte un paso crítico, y la base lo vuelve a verificar. "Detener trabajo" siempre visible en `in_progress`.
- Cada tarea del wizard posterior a `E6-T1` edita `tech-wizard.tsx` para montar su componente en lugar del resumen de solo lectura; esa edición cuenta en sus 5 archivos.
- Objetivos ≥ 44 px, teclado decimal (`inputMode="decimal"`), aviso persistente sin conexión con `role="status"`.
- Subidas: el servidor verifica la asignación y entrega una URL firmada del cliente admin; el navegador sube con `uploadToSignedUrl`. Nunca exponga la service role.
- El informe PDF nunca incluye costos (`unit_cost`, `hourly_cost`, `labor_cost`).
- La firma es una imagen y la interfaz lo dice: "La firma se guarda como imagen; no es una firma digital certificada."

Full project rules: `CLAUDE.md`. Area rules: `.claude/rules/database.md`, `.claude/rules/server.md`, `.claude/rules/ui.md`, `.claude/rules/tests.md`. Both sit in the project root — the builder copied them there from the bundle's `workspace/` before task one.

---

## Tasks

Listed in the same order as `tasks.json`. That order is the build order — work top to bottom and do not re-rank by priority or by what looks quick.

### `E6-T1` — Wizard del técnico y borrador local

**Depends on:** `E5-T9` · **Priority:** p0 — metadata for scope cuts, not a running order

`/tech` (`requireInternal("orders.execute")`): si `profile.gps_consent_at` es nulo, primero el aviso de privacidad (qué se guarda —ubicación y hora de cada foto—, para qué, quién lo ve) con "Acepto" (acción `"use server"` que escribe `gps_consent_at = now()`) y "Ahora no"; luego "Mis órdenes" asignadas en `scheduled`, `in_progress`, `stopped` o `rejected`, hoy primero, tarjetas ≥ 44 px. `/tech/orders/[id]` carga orden, equipos, snapshots y resultados con el cliente de sesión (no asignada → `notFound()`) y renderiza `TechWizard` (`"use client"`, `QueryClientProvider` propio, pasos "Seguridad", "Checklist", "Fotos", "Actividades", "Cierre", barra de progreso, aviso sin conexión, y al montar `loadDraft` con el mensaje "Se recuperaron respuestas guardadas en este dispositivo."). `draft.ts` usa `idb-keyval`: `saveDraft` (fusiona), `loadDraft`, `clearDraft` bajo `draft:<orderId>`; `enqueuePhoto`, `listQueuedPhotos`, `removeQueuedPhoto` bajo `photo-queue`.

**Files**
- `src/app/(app)/tech/page.tsx` — new
- `src/app/(app)/tech/orders/[id]/page.tsx` — new
- `src/components/tech/tech-wizard.tsx` — new
- `src/lib/tech/draft.ts` — new
- `tests/unit/draft.test.ts` — new (`vi.mock("idb-keyval")` con un `Map`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `saveDraft` is called twice for one order with different fields **THE SYSTEM SHALL** make `loadDraft` return both fields merged.
2. **WHEN** `clearDraft` is called **THE SYSTEM SHALL** make `loadDraft` return `undefined` for that order and keep other orders' drafts.
3. **WHEN** two photos are enqueued and one is removed **THE SYSTEM SHALL** make `listQueuedPhotos` return only the other one.
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/draft.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 42: tech-wizard"
git tag step-42-tech-wizard
```

### `E6-T2` — Seguridad previa y detener trabajo

**Depends on:** `E6-T1` · **Priority:** p0 — metadata for scope cuts, not a running order

`requestEvidenceUpload(orderId, safetyStepId)` verifica la asignación y devuelve `createSignedUploadUrl` del cliente admin para `order-photos/{org}/{order}/safety/{stepId}-{uuid}.jpg`. `recordSafetyResult` exige `evidencePath` si el paso `requires_evidence` ("Adjunte la evidencia de este paso.") e inserta en `work_order_safety_results`. `startWork` → `transitionOrder(… "in_progress")`; `stopWork(orderId, reason, unsafeCondition)` inserta `work_order_stops`, transiciona a `stopped` y notifica `in_app` al líder de la orden y a los usuarios con rol `leader`; `resumeWork` pone `resumed_at` y vuelve a `in_progress`. `SafetyChecklist` muestra tipo, instrucción, marca "Crítico" (texto + icono), control según `response_type` y "Tomar evidencia"; `StopWorkDialog` exige motivo ("Indique el motivo.") y en `stopped` ofrece "Reanudar trabajo". El spec adjunta `public/brand/simbolo.png` como evidencia de LOTO.

**Files**
- `src/components/tech/safety-checklist.tsx` — new
- `src/components/tech/stop-work-dialog.tsx` — new
- `src/server/tech/safety-actions.ts` — new
- `src/components/tech/tech-wizard.tsx` — edit: paso "Seguridad"
- `tests/e2e/tech-safety.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the assigned technician opens an order with unanswered critical safety steps **THE SYSTEM SHALL** render "Iniciar trabajo" disabled with the text "Complete los pasos críticos de seguridad."
2. **WHEN** a step that requires evidence is answered without evidence **THE SYSTEM SHALL** show "Adjunte la evidencia de este paso." and store no result.
3. **WHEN** every safety step is answered and "Iniciar trabajo" is pressed **THE SYSTEM SHALL** show the status "En progreso".
4. **WHEN** "Detener trabajo" is confirmed with a reason **THE SYSTEM SHALL** show the status "Detenida", and "Reanudar trabajo" SHALL return it to "En progreso".
5. **WHEN** a technician not assigned to the order opens its page **THE SYSTEM SHALL** render the not-found page.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/tech-safety.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 43: tech-safety"
git tag step-43-tech-safety
```

### `E6-T3` — Checklist y mediciones

**Depends on:** `E6-T2` · **Priority:** p0 — metadata for scope cuts, not a running order

`evaluateRange(raw, min, max)` devuelve `"ok" | "low" | "high" | "invalid" | "empty"` y acepta coma o punto decimal; `rangeMessage(result, min, max, unit, locale)` produce "Fuera de rango: mínimo 1000 MΩ." / "Fuera de rango: máximo 90 °C." (y su versión en inglés). `ChecklistStep` muestra un equipo a la vez con selector, control según `cp_data_type`, unidad, mensaje de rango en vivo (texto `--destructive` + icono) y "Requiere foto" como recordatorio; guarda en `saveDraft` al escribir y envía `recordResult` al salir del campo; marca el equipo "Completado" cuando todos los obligatorios tienen resultado. `recordResult` valida según tipo y hace `upsert` por `step_id` (el trigger calcula `is_out_of_range`); orden no `in_progress` → `FORBIDDEN` "La orden no está en progreso.". La prueba de interfaz de las mediciones vive en `tests/e2e/tech-close.spec.ts` (`E6-T6`).

**Files**
- `src/components/tech/checklist-step.tsx` — new
- `src/lib/tech/range.ts` — new
- `src/server/tech/results-actions.ts` — new
- `tests/unit/range.test.ts` — new
- `src/components/tech/tech-wizard.tsx` — edit: paso "Checklist"

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `evaluateRange("500", 1000, null)` and `evaluateRange("95,5", null, 90)` are evaluated **THE SYSTEM SHALL** return `"low"` and `"high"`, and `evaluateRange("abc", 0, 1)` SHALL return `"invalid"`.
2. **WHEN** `evaluateRange("", 0, 1)` and `evaluateRange("1500", 1000, null)` are evaluated **THE SYSTEM SHALL** return `"empty"` and `"ok"`.
3. **WHEN** `rangeMessage("low", 1000, null, "MΩ", "es")` is called **THE SYSTEM SHALL** return "Fuera de rango: mínimo 1000 MΩ."
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/range.test.ts
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 44: tech-checklist"
git tag step-44-tech-checklist
```

### `E6-T4` — Fotos: esquema, política GPS y compresión

**Depends on:** `E6-T3` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new photos` con la parte de `-- §4.11` de `work_order_photos`, el trigger `private.enforce_gps_policy`, las políticas de Storage del bucket `order-photos` y el reemplazo de `private.validate_transition()` (la versión de `-- §4.8` más la verificación de `requires_photo`). La prueba pgTAP cubre foto `ok` con `accuracy_m = 20`, `MM005` con política `required` y `denied`, aceptación con `optional`, `23514` por ruta incorrecta, `42501` para técnico 2, `MM002` al completar sin la foto requerida y visibilidad por cliente. `compress.ts` sin librerías: `fitWithin(width, height, max = 1600)` pura (mantiene proporción, nunca agranda) y `compressImage(file, { max = 1600, quality = 0.8 })` con `createImageBitmap` → `<canvas>` u `OffscreenCanvas` → `toBlob("image/jpeg", quality)`; sin `createImageBitmap` lanza `Error("IMAGE_UNSUPPORTED")`.

**Files**
- `supabase/migrations/*_photos.sql` — new
- `supabase/tests/database/16_photos.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/lib/images/compress.ts` — new
- `tests/unit/compress.test.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the organization's GPS policy is required and a photo with `gps_status = 'denied'` is inserted **THE SYSTEM SHALL** raise `MM005`, and with the optional policy it SHALL be accepted.
2. **WHEN** an order with a `requires_photo` step and no photo for it is completed **THE SYSTEM SHALL** raise `MM002`.
3. **WHEN** a technician not assigned to the order inserts a photo **THE SYSTEM SHALL** raise `42501`.
4. **WHEN** `fitWithin(4000, 3000)` is called **THE SYSTEM SHALL** return width 1600 and height 1200, and `compressImage` without `createImageBitmap` SHALL reject with `IMAGE_UNSUPPORTED`.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/compress.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 45: photos-schema"
git tag step-45-photos-schema
```

### `E6-T5` — Captura de fotos con GPS

**Depends on:** `E6-T4` · **Priority:** p0 — metadata for scope cuts, not a running order

`getPosition(timeoutMs = 10000)` usa `navigator.geolocation.getCurrentPosition` con `enableHighAccuracy: true`: precisión > 100 m → `inaccurate` (conserva coordenadas); `PERMISSION_DENIED` → `denied`; otro error, timeout o sin API → `unavailable`. `requestPhotoUpload(orderId)` verifica asignación y devuelve URL firmada para `orderPhotoPath(org, order, uuid, "jpg")`; `registerPhoto` inserta con el cliente de sesión y traduce `MM005` a `PRECONDITION_FAILED` "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo."; `photoUrls(orderId)` firma por 5 minutos. `PhotoCapture` usa `<input type="file" accept="image/*" capture="environment">`, momento (Antes/Durante/Después), descripción, paso opcional; flujo `getPosition` → `compressImage` → `requestPhotoUpload` → `uploadToSignedUrl` → `registerPhoto`; si la red falla, `enqueuePhoto` y reintento al volver `online`; galería con "GPS ok", "Sin GPS", "GPS impreciso". El spec usa contextos de Playwright con `geolocation` (precisión 20 y 150) y sin permiso, más `supabaseAdmin()` para poner `gps_policy = 'required'`.

**Files**
- `src/lib/geo/position.ts` — new
- `src/components/tech/photo-capture.tsx` — new
- `src/server/tech/photo-actions.ts` — new
- `src/components/tech/tech-wizard.tsx` — edit: paso "Fotos" y reintento de la cola al montar
- `tests/e2e/tech-photos.spec.ts` — new (aislamiento: `test.beforeAll` pone `gps_policy = 'optional'` en `ORG_A` con `supabaseAdmin()` y `test.afterAll` la vuelve a `'optional'` tras la prueba que la pone en `'required'`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the assigned technician uploads a photo with geolocation granted at 20 m accuracy **THE SYSTEM SHALL** show it in the gallery with the label "GPS ok".
2. **WHEN** the browser reports an accuracy of 150 m **THE SYSTEM SHALL** label the new photo "GPS impreciso".
3. **WHEN** the GPS policy is required and geolocation is not granted **THE SYSTEM SHALL** show "Esta organización exige ubicación GPS en las fotos. Active la ubicación e intente de nuevo." and store no photo row.
4. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm db:reset
pnpm test:e2e tests/e2e/tech-photos.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 46: photo-capture"
git tag step-46-photo-capture
```

### `E6-T6` — Actividades, observaciones y cierre

**Depends on:** `E6-T5` · **Priority:** p0 — metadata for scope cuts, not a running order

`ActivitiesStep` agrega/quita actividades y guarda "Observaciones generales" (`general_notes`). `CloseStep` resume lo pendiente (obligatorios sin resultado, pasos con foto requerida sin foto, fotos en cola); "Finalizar trabajo" queda deshabilitado con "Faltan pasos obligatorios." mientras haya pendientes; tras finalizar muestra "Ir a recepción" (enlace a `/tech/orders/<id>/sign`) y llama `clearDraft`. `close-actions.ts`: `addActivity`, `removeActivity` (desactiva), `saveGeneralNotes`, `completeOrder` → `transitionOrder(… "completed")` (el trigger repite las verificaciones). El spec usa `startedOrder()` y `fillRequiredResults(orderId)`; escribe `500` en "Resistencia de aislamiento" para el caso fuera de rango.

**Files**
- `src/components/tech/activities-step.tsx` — new
- `src/components/tech/close-step.tsx` — new
- `src/server/tech/close-actions.ts` — new
- `src/components/tech/tech-wizard.tsx` — edit: pasos "Actividades" y "Cierre"
- `tests/e2e/tech-close.spec.ts` — new

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the technician enters 500 for the insulation resistance step **THE SYSTEM SHALL** show "Fuera de rango: mínimo 1000 MΩ.", and after leaving the field and reloading it SHALL still show 500 with the "Fuera de rango" mark.
2. **WHEN** required checklist results or required photos are missing **THE SYSTEM SHALL** render "Finalizar trabajo" disabled with "Faltan pasos obligatorios."
3. **WHEN** all required items exist and "Finalizar trabajo" is pressed **THE SYSTEM SHALL** show the status "Finalizada" and the link "Ir a recepción".
4. **WHEN** an activity is added and the page reloaded **THE SYSTEM SHALL** list "Limpieza de bornes" among the order's activities.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/tech-close.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 47: tech-close"
git tag step-47-tech-close
```

### `E6-T7` — Recepciones: esquema y firma

**Depends on:** `E6-T6` · **Priority:** p0 — metadata for scope cuts, not a running order

`pnpm exec supabase migration new receptions` con la parte de `-- §4.11` de `work_receptions`, `public.record_reception`, `public.record_onsite_reception`, `work_order_reports` (con `guard_snapshot`) y las políticas de Storage del bucket `signatures` (lectura con `orders.view_all`, asignación o P3; escritura solo con URL firmada del servidor). La prueba lleva una orden a `pending_acceptance` como `postgres` con `set_config('mmi.system_transition','on',true)` y cubre recepción remota de `cliente.resp`, `23514` sin comentario, `MM012` para `cliente.jefe` y `cliente2.jefe`, `MM002` fuera de estado, sugerencias `client_request` con `p_request_next = true`, recepción en sitio del líder, `MM012` para técnico no líder y `MM010` al editar un informe. `SignaturePad` envuelve `signature_pad` en un `<canvas>` escalado por `devicePixelRatio`, con "Borrar" y "Confirmar firma" (deshabilitado si `isEmpty()`), `onConfirm(dataUrl)` en PNG y el texto sobre firma no certificada.

**Files**
- `supabase/migrations/*_receptions.sql` — new
- `supabase/tests/database/17_receptions.test.sql` — new
- `src/lib/supabase/database.types.ts` — `pnpm db:types`
- `src/components/signature/signature-pad.tsx` — new
- `tests/unit/signature-pad.test.tsx` — new (`vi.mock("signature_pad")` con clase falsa)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** a client user with `work.accept` records an accepted reception for an order in `pending_acceptance` **THE SYSTEM SHALL** set the order to `accepted` and store one remote reception.
2. **WHEN** a client user without `work.accept`, or of another client, records a reception **THE SYSTEM SHALL** raise `MM012`, and an order not in `pending_acceptance` SHALL raise `MM002`.
3. **WHEN** the lead technician records an on-site reception with a signer name and signature **THE SYSTEM SHALL** set the order to `accepted` with `channel = 'onsite'`, and a non-lead technician SHALL get `MM012`.
4. **WHEN** the signature pad is empty **THE SYSTEM SHALL** render "Confirmar firma" disabled, and after drawing, pressing it SHALL call `onConfirm` with a `data:image/png` URL.
5. **WHEN** `pnpm db:test` runs **THE SYSTEM SHALL** exit 0.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm db:reset
pnpm db:test
pnpm db:types
pnpm test tests/unit/signature-pad.test.tsx
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -A && git commit -m "step 48: receptions-schema"
git tag step-48-receptions-schema
```

### `E6-T8` — Informe PDF de mantenimiento

**Depends on:** `E6-T7` · **Priority:** p0 — metadata for scope cuts, not a running order

`registerPdfFonts()` (idempotente) registra Manrope desde `path.join(process.cwd(), "src/app/fonts/Manrope.ttf")` con pesos 400 y 700 y `Font.registerHyphenationCallback((w) => [w])`. **Respaldo determinista:** si `renderToBuffer` lanza un error de fuente con el TTF variable, no se registra Manrope y `pdfFontFamily` vale `"Helvetica"`; ese respaldo se documenta con un comentario en `fonts.ts` (esta tarea no toca `docs/DECISIONS.md`). `report-data.ts` define `ReportData` (organización con logo, número, tipo, fechas, cliente/sede, equipos con mediciones y fuera de rango, seguridad, actividades, repuestos sin costos, observaciones, fotos firmadas, recepción y firma), `keepSignedPhotos(paths, sign)` exportada y pura (omite las rutas cuyo `sign` lanza o devuelve `null`), `loadReportData(supabase, orderId)` — **`loadReportData` omite las fotos cuya URL firmada falla y el PDF se genera sin ellas** — y `generateAndStoreReport(orderId, kind)` (render, subida admin a `reportPath`, versión = máxima + 1, fila en `work_order_reports`, `report_pdf_path`). `MaintenanceReport` es A4 con encabezado, secciones, "Fuera de rango" en `#B5473A`, marca de agua "BORRADOR" y pie `n / total`, textos es/en con `defineCopy`. El handler: `POST` genera borrador (asignado u `orders.view_all`, `Origin` contra `Host`); `GET` redirige 302 a una URL firmada de 5 minutos; sin informe → 404.

**Files**
- `src/lib/pdf/fonts.ts` — new
- `src/lib/pdf/maintenance-report.tsx` — new
- `src/lib/pdf/report-data.ts` — new
- `src/app/api/v1/orders/[id]/report/route.ts` — new (`runtime = "nodejs"`, `dynamic = "force-dynamic"`)
- `tests/unit/report-pdf.test.tsx` — new (`// @vitest-environment node`; datos de ejemplo escritos en el test, sin fotos remotas; `keepSignedPhotos(["a.jpg", "b.jpg"], sign)` con un `sign` que lanza para `"a.jpg"` → `["https://example.test/b.jpg"]`, y render con `photos: []` → `%PDF-`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** `MaintenanceReport` is rendered with the sample data in `es` and in `en` **THE SYSTEM SHALL** produce buffers that start with `%PDF-` and are larger than 1000 bytes.
2. **WHEN** `keepSignedPhotos` receives two photo paths and signing fails for one of them **THE SYSTEM SHALL** return only the signed URL of the other, and `MaintenanceReport` rendered with no photos SHALL still produce a buffer that starts with `%PDF-`.
3. **WHEN** `pnpm build` runs with `src/app/api/v1/orders/[id]/report/route.ts` **THE SYSTEM SHALL** exit 0.
4. **WHEN** `src/lib/pdf/report-data.ts` is read **THE SYSTEM SHALL** not contain the column names `unit_cost`, `hourly_cost` or `labor_cost`.

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm test tests/unit/report-pdf.test.tsx
rc=0; grep -nE 'unit_cost|hourly_cost|labor_cost' src/lib/pdf/report-data.ts || rc=$?; test "$rc" -eq 1
pnpm build
```

**Checkpoint**

```bash
git add -A && git commit -m "step 49: report-pdf"
git tag step-49-report-pdf
```

### `E6-T9` — Recepción del cliente y correos

**Depends on:** `E6-T8` · **Priority:** p0 — metadata for scope cuts, not a running order

`requestReception(orderId)`: transición `completed → pending_acceptance` (`orders.execute`), `generateAndStoreReport(orderId, "draft")`, notificaciones `email` `work_ready` (con `payload = renderNotice(...)`) e `in_app` para los usuarios del cliente con `work.accept` y los contactos con `receives_reports` que tengan cuenta, y `deliverPendingNotifications`. `submitRemoteReception`/`submitOnsiteReception` suben la firma (data URL → PNG) a `signaturePath`, llaman `record_reception`/`record_onsite_reception` y, si la orden quedó `accepted`, generan el informe `final`; mensaje "Recepción registrada.". `renderNotice` usa `@react-email/components` y `render` de `@react-email/render` (logo por URL absoluta de `NEXT_PUBLIC_SITE_URL`); para `work_ready`: "El trabajo <número> está listo para su recepción." / "Work order <number> is ready for your acceptance." con botón a `/portal/receptions/<id>`. La página del portal (`requireClient("work.accept")`) ofrece "Ver informe (borrador)", decisión, comentario obligatorio salvo "Aceptado" ("Escriba sus observaciones."), `SignaturePad` y "Solicitar el próximo mantenimiento preventivo"; la del técnico, "Solicitar recepción" en `completed` y la firma en sitio en `pending_acceptance` con "También puede esperar la recepción remota del cliente.".

**Files**
- `src/app/(portal)/portal/receptions/[id]/page.tsx` — new
- `src/app/(app)/tech/orders/[id]/sign/page.tsx` — new
- `src/server/receptions/actions.ts` — new
- `src/lib/email/templates/notice.tsx` — new
- `tests/e2e/reception.spec.ts` — new (usa `completedOrder()`; firma dibujada con el mouse; tras "Solicitar recepción", con la sesión del técnico 1 vía `page.request`: `GET /api/v1/orders/<id>/report` con `maxRedirects: 0` → 302, siguiendo la redirección → cuerpo que empieza con `%PDF-`, y `POST` con `Origin: http://127.0.0.1:3100` → 200 con `data.version >= 1`)

**Acceptance**

Copied from this task's `acceptance` array in `tasks.json` — identical after the emphasis normalization defined in `agents/blueprint-writer.md` *Acceptance strings*. Each one is decidable by a command below, on this machine, during the build.

1. **WHEN** the lead technician presses "Solicitar recepción" on a completed order **THE SYSTEM SHALL** show the status "Pendiente de recepción" and store a draft report.
2. **WHEN** the lead technician then requests `GET /api/v1/orders/<id>/report` **THE SYSTEM SHALL** answer 302 to a signed URL whose body starts with `%PDF-`, and `POST /api/v1/orders/<id>/report` SHALL answer 200 with `data.version` of at least 1.
3. **WHEN** `cliente.resp@demo.mmi.test` submits "Aceptado con observaciones" without a comment **THE SYSTEM SHALL** show "Escriba sus observaciones."
4. **WHEN** the client responsible submits a decision with a comment and a drawn signature **THE SYSTEM SHALL** show "Recepción registrada." and store a `final` report for the order.
5. **WHEN** `cliente.jefe@demo.mmi.test`, who lacks `work.accept`, opens the reception page **THE SYSTEM SHALL** render the not-found page.
6. **WHEN** the lead technician records an on-site reception signed by "Ana Rojas" **THE SYSTEM SHALL** show the status "Recibida".

**Verify** — every command, in order, run from the project root. Each one exits 0 when this task is correct; the last one exiting 0 is what makes the task done.

```bash
pnpm lint
pnpm typecheck
pnpm db:reset
pnpm test:e2e tests/e2e/reception.spec.ts
```

**Checkpoint**

```bash
git add -A && git commit -m "step 50: reception-flow"
git tag step-50-reception-flow
```

---

## Epic acceptance

The epic is done when every task is `done` **and**:

1. **WHEN** an order goes from started to received through the technician and reception specs **THE SYSTEM SHALL** end with the status "Recibida" and a `final` report stored.
2. **WHEN** critical safety steps, required results or required photos are missing **THE SYSTEM SHALL** keep "Iniciar trabajo" or "Finalizar trabajo" disabled and the database SHALL reject the transition with `MM002`.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/tech-safety.spec.ts tests/e2e/tech-photos.spec.ts tests/e2e/tech-close.spec.ts tests/e2e/reception.spec.ts
```

## Pitfalls

- **Fuente variable en @react-pdf** — puede fallar; aplique el respaldo determinista a Helvetica y anótelo en un comentario de `fonts.ts`, no lo deje "a veces".
- **Fotos sin objeto en Storage** — los helpers E2E insertan filas de `work_order_photos` con `storage_path` sin archivo; `loadReportData` debe omitirlas (vía `keepSignedPhotos`), nunca fallar el PDF.
- **`createImageBitmap` en jsdom** — no existe; por eso la prueba unitaria solo cubre `fitWithin` y el rechazo `IMAGE_UNSUPPORTED`.
- **Geolocalización en Playwright** — se configura por contexto (`geolocation` + `permissions: ["geolocation"]`); un contexto sin permiso simula el rechazo.
- **Borrador que pisa al servidor** — al recuperar el borrador, el valor del servidor gana si ya existe un resultado guardado.

## Before moving on

- [ ] Every task in this epic is `done` in `tasks.json` — no task left `in_progress`.
- [ ] Every `verify` command of every task in this epic passed, not just the first one.
- [ ] No `verify` command was edited, and none was skipped because a file it names did not exist.
- [ ] **Every task in this epic has its `checkpoint` tag in version control** — `step-42-tech-wizard` … `step-50-reception-flow`.
- [ ] Gate command passes clean, run from the project root.
- [ ] Every "Produced" contract above exists with the stated signature.
- [ ] No file outside the subtree was modified.
- [ ] `.env.example` sin cambios: esta épica no agrega variables.
- [ ] One commit per task, each prefixed with its task id, each followed by its checkpoint tag.
