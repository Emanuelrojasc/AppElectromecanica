# Criterios de aceptación

Cada épica está terminada cuando todas sus tareas de
`blueprints/my-maintenance-intelligence/tasks.json` están en `done` y, además, se cumplen sus criterios
de épica. Cada criterio se decide con los comandos de su bloque, ejecutados desde la raíz del proyecto.
Todos deben salir con código 0. Los criterios de cada tarea están en `epics/*.md`.

Requisitos previos: Docker Desktop u OrbStack en ejecución para `pnpm db:*` y `pnpm test:e2e`, y un
`pnpm build` previo para `pnpm smoke`.

## Épica 1 — Base

1. **CUANDO** se ejecutan `pnpm build` y después `pnpm smoke /api/health=200 /=307`, **EL SISTEMA DEBE**
   salir con 0 en ambos.
2. **CUANDO** se ejecutan la suite unitaria completa y los tres specs E2E de la épica, **EL SISTEMA
   DEBE** salir con 0 y 0 fallas.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm smoke /api/health=200 /=307
pnpm test:e2e tests/e2e/login-visual.spec.ts tests/e2e/shell.spec.ts tests/e2e/pwa.spec.ts
```

## Épica 2 — Seguridad de datos

1. **CUANDO** se ejecutan `pnpm db:reset` y `pnpm db:test`, **EL SISTEMA DEBE** salir con 0 y pasar
   todos los archivos pgTAP de la épica.
2. **CUANDO** un usuario anónimo, o uno sin el permiso requerido, llega a una página interna, **EL
   SISTEMA DEBE** redirigir a `/login` o mostrar la página de no encontrado, como lo afirman los specs del
   guard y de las invitaciones.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/auth-login.spec.ts tests/e2e/route-guard.spec.ts tests/e2e/invite.spec.ts tests/e2e/roles.spec.ts
```

## Épica 3 — Clientes y equipos

1. **CUANDO** se ejecutan `pnpm db:reset` y `pnpm db:test`, **EL SISTEMA DEBE** salir con 0 y pasar los
   archivos pgTAP de storage, clientes, equipos e importación.
2. **CUANDO** un usuario de otra organización o de otro cliente pide clientes, sedes o equipos, **EL
   SISTEMA DEBE** devolver 0 filas, como lo afirman esos archivos pgTAP.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/clients.spec.ts tests/e2e/equipment.spec.ts tests/e2e/imports.spec.ts
```

## Épica 4 — Catálogos y plantillas

1. **CUANDO** se ejecutan `pnpm db:reset` y `pnpm db:test`, **EL SISTEMA DEBE** salir con 0 y pasar los
   archivos pgTAP de plantillas, seguridad y componentes.
2. **CUANDO** se edita una plantilla activa o una versión de seguridad aprobada, **EL SISTEMA DEBE**
   lanzar `MM010`, como lo afirman esos archivos.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/templates.spec.ts tests/e2e/safety.spec.ts
```

## Épica 5 — Órdenes

1. **CUANDO** se ejecutan `pnpm db:reset` y `pnpm db:test`, **EL SISTEMA DEBE** salir con 0 y pasar los
   archivos pgTAP de órdenes, snapshot, máquina de estados, preventivos y reportes de falla.
2. **CUANDO** se intenta una transición inválida, o iniciar con pasos críticos de seguridad pendientes,
   **EL SISTEMA DEBE** rechazarla (`MM001` / `MM002`), como lo afirman el archivo de la máquina de estados
   y el spec de transiciones.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/orders-create.spec.ts tests/e2e/order-transitions.spec.ts tests/e2e/preventive.spec.ts tests/e2e/portal-fault.spec.ts
```

## Épica 6 — App del técnico

1. **CUANDO** una orden pasa de iniciada a recibida a través de los specs del técnico y de recepción,
   **EL SISTEMA DEBE** terminar en el estado "Recibida" con un informe `final` guardado.
2. **CUANDO** faltan pasos críticos de seguridad, resultados obligatorios o fotos obligatorias, **EL
   SISTEMA DEBE** mantener deshabilitados "Iniciar trabajo" o "Finalizar trabajo", y la base de datos
   **DEBE** rechazar la transición con `MM002`.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/tech-safety.spec.ts tests/e2e/tech-photos.spec.ts tests/e2e/tech-close.spec.ts tests/e2e/reception.spec.ts
```

## Épica 7 — Comercial

1. **CUANDO** una orden correctiva recibe una cotización enviada y el cliente la aprueba en el portal,
   **EL SISTEMA DEBE** dejar en aprobada tanto la cotización como la orden, como lo afirma el spec de
   aprobación de cotizaciones.
2. **CUANDO** un usuario sin `costs.view` lee cualquier tabla o vista de costos, **EL SISTEMA DEBE**
   devolver 0 filas, como lo afirman los archivos pgTAP de repuestos y costos.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/tech-parts.spec.ts tests/e2e/quotes.spec.ts tests/e2e/quote-approval.spec.ts
```

## Épica 8 — Extensiones

1. **CUANDO** el viático de un técnico se rechaza, se corrige y se aprueba, **EL SISTEMA DEBE** mostrarle
   cada estado a su autor, como lo afirma el spec de viáticos.
2. **CUANDO** un cliente califica una orden recibida y presenta un reclamo, **EL SISTEMA DEBE** guardar
   ambos y mostrar el reclamo en la lista interna, como lo afirma el spec de calidad.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e tests/e2e/expenses.spec.ts tests/e2e/components.spec.ts tests/e2e/quality.spec.ts
```

## Épica 9 — Analítica y puesta en marcha

1. **CUANDO** el gate global (abajo) se ejecuta sobre un checkout limpio, **EL SISTEMA DEBE** salir con 0
   en cada comando.
2. **CUANDO** se ejecuta `pnpm db:test`, **EL SISTEMA DEBE** probar la RLS de cada tabla pública, el
   aislamiento entre organizaciones y la confidencialidad de costos con los archivos pgTAP 90, 91 y 92.

```bash
pnpm install --frozen-lockfile
pnpm typecheck && pnpm lint && pnpm test
pnpm db:reset && pnpm db:test
pnpm test:e2e
pnpm build && pnpm smoke /api/health=200 /=307
```

### Gate global

El proyecto está terminado cuando cada comando sale con 0 en un checkout limpio, con Docker en ejecución
y el bundle presente en `blueprints/`. Es el mismo conjunto que corre CI.

```bash
pnpm install --frozen-lockfile           # exit 0
pnpm typecheck                           # exit 0, cero errores
pnpm lint                                # exit 0, cero errores
pnpm test                                # exit 0, 0 fallas, 0 omitidas
pnpm db:reset                            # exit 0: migraciones + seed
pnpm db:test                             # exit 0: incluye la matriz RLS 90, 91 y 92
pnpm test:e2e                            # exit 0, 0 fallas: construye y sirve en :3100
pnpm build                               # exit 0
pnpm smoke /api/health=200 /=307         # exit 0: el build arranca y responde
pnpm test:e2e tests/e2e/a11y.spec.ts     # exit 0: 0 fallas de accesibilidad
```

## Lista previa al lanzamiento

Revisión manual. Cada punto se marca una vez antes del lanzamiento.

- [ ] Cada paso del plan tiene su tag: `git tag -l 'step-*' | wc -l` imprime `72`.
- [ ] Cada archivo que debe estar comprometido está rastreado, una ruta por invocación:
      `missing=0; for f in .env.example .gitignore package.json pnpm-lock.yaml pnpm-workspace.yaml .nvmrc biome.json tsconfig.json next.config.ts postcss.config.mjs vitest.config.ts playwright.config.ts components.json vercel.json CLAUDE.md AGENTS.md .claude/settings.json scripts/smoke.mjs scripts/write-env-local.mjs scripts/require-docker.mjs tests/setup.ts tests/e2e/helpers.ts supabase/config.jsonc supabase/.gitignore supabase/seed.sql src/lib/supabase/database.types.ts src/app/fonts/Manrope.ttf public/brand/simbolo.png; do git ls-files --error-unmatch "$f" >/dev/null 2>&1 || missing=1; done; test "$missing" -eq 0`
      sale con 0.
- [ ] Ninguno de esos archivos está ignorado (1 = no ignorado; 128 = uso incorrecto, y eso falla):
      `bad=0; for f in .env.example CLAUDE.md AGENTS.md .claude/settings.json tests/setup.ts tests/e2e/helpers.ts scripts/smoke.mjs supabase/config.jsonc src/lib/supabase/database.types.ts; do rc=0; git check-ignore -q "$f" || rc=$?; test "$rc" -eq 1 || bad=1; done; test "$bad" -eq 0`
      sale con 0.
- [ ] El archivo de ignorados llegó en el commit de Bootstrap:
      `test "$(git log --diff-filter=A --format=%s -- .gitignore | tail -n 1)" = "chore: bootstrap"` sale
      con 0.
- [ ] El Bootstrap del blueprint (§10) se volvió a ejecutar completo sobre el árbol construido, salió con 0
      y no cambió nada que importe: `package.json` conserva sus dependencias, `pnpm typecheck` y
      `pnpm lint` siguen en 0 y no se creó un commit nuevo (`git diff --cached --quiet` es verdadero).
- [ ] Cada fila de *Cross-artifact value reconciliation* (§19.6 del blueprint) dice `Compared: yes`, y los
      gates corrieron desde la raíz con el bundle presente.
- [ ] La paridad y migración desde un sistema anterior (§9.1) no aplica: el proyecto es nuevo.
- [ ] Ningún punto de "Fuera de alcance" de `docs/PRD.md` quedó construido.
- [ ] Vercel: proyecto creado, Node.js 24.x, región `iad1`, todas las variables por entorno
      (`EMAIL_TRANSPORT=resend`, `CRON_SECRET` generado con `openssl rand -hex 32`), y Settings → Cron Jobs
      muestra `/api/cron/daily` con su primera invocación en 200.
- [ ] Supabase: proyectos de staging y producción en `us-east-1`, producción en plan Pro con PITR;
      `pnpm exec supabase link --project-ref <ref>` y `pnpm exec supabase db push` aplicados en ambos;
      `site_url` y las redirect URLs de Auth apuntan al dominio final; límites de Auth revisados (el
      `"sign_in_sign_ups": 1000` de `supabase/config.jsonc` es solo local);
      `allow_example_procedures = false` en cada organización de producción.
- [ ] Resend: dominio verificado con SPF y DKIM para cada organización con remitente propio; un aviso real
      (por ejemplo, una invitación) llega a una bandeja externa con `EMAIL_TRANSPORT=resend`.
- [ ] Procedimientos de seguridad reales aprobados por personal competente del cliente
      (`docs/SAFETY_GOVERNANCE.md`); ningún procedimiento "EJEMPLO – NO APROBADO" se puede usar en
      producción.
- [ ] Revisión legal del cliente sobre la Ley 8968 (aviso de privacidad y consentimiento de GPS)
      completada.
- [ ] Los flujos críticos se recorren a mano en staging con usuarios reales de prueba, sin el seed de demo.
- [ ] Piloto en campo con 1 jefatura, 1 líder, 2 técnicos, 1 cliente y 3 a 5 equipos durante al menos una
      semana; las fallas de conectividad se registran contra la métrica de `docs/PRD.md`.
- [ ] Un PDF de informe y uno de cotización generados en producción muestran la fuente Manrope, no la de
      respaldo.
- [ ] `pnpm audit --prod` sin vulnerabilidades altas ni críticas sin plan.
- [ ] Versiones de GitHub Actions: la versión mayor de `actions/checkout` y `actions/setup-node` en
      `.github/workflows/ci.yml` (`@v4`) se contrasta con
      `https://github.com/actions/checkout/releases` y `https://github.com/actions/setup-node/releases`, y
      se actualiza si hay una mayor estable; el primer push a `main` deja los tres jobs de CI en verde.
- [ ] Monitor externo de disponibilidad sobre `GET /api/health` cada 5 minutos, con alerta al responsable
      técnico.
- [ ] Recorrido solo con teclado de los flujos críticos, una pasada con VoiceOver sobre el wizard y el
      portal, y una pasada al 200 % de zoom a 375 px.
- [ ] Un error provocado a propósito en preview aparece en Vercel Runtime Logs como `request.error` con
      `digest` y sin datos personales.
- [ ] Una reversión hecha a propósito en preview ("Promote to Production" sobre el deploy anterior).
- [ ] Cada variable de entorno está definida en producción y ausente del repositorio.
