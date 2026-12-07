# Despliegue de My Maintenance Intelligence

Guía para poner en marcha y operar los entornos de staging y producción. El desarrollo local no necesita nada de esto: corre con Supabase local (`pnpm db:start`) y correo en modo `log`.

| Entorno    | Rama          | Base de datos                                | Correo                                 |
| ---------- | ------------- | -------------------------------------------- | -------------------------------------- |
| Local      | —             | Supabase local (Docker) con `supabase/seed.sql` | `EMAIL_TRANSPORT=log`, no envía nada |
| Preview    | cualquier PR  | proyecto Supabase **staging**, sin datos de demo | Resend con dominio de pruebas       |
| Producción | `main`        | proyecto Supabase **producción**             | Resend con dominios verificados        |

El orden de una primera puesta en marcha es: Supabase → variables → Vercel → cron → correo. Después, cada release sigue la sección de migraciones.

## Variables de entorno

Las variables se definen en Vercel → Project Settings → Environment Variables, una vez por entorno. Ninguna variable con valor real se guarda en el repositorio; `.env.example` solo documenta los nombres. La app lee todas a través de `src/lib/env.ts`.

| Variable                        | Para qué                                              | Preview                         | Producción                           | Secreta |
| ------------------------------- | ----------------------------------------------------- | ------------------------------- | ------------------------------------ | ------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL de la API de Supabase                             | URL del proyecto staging        | URL del proyecto producción          | no      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave pública para el cliente con RLS                 | clave anon de staging           | clave anon de producción             | no      |
| `SUPABASE_SERVICE_ROLE_KEY`     | cliente admin del servidor (invitaciones, cron, PDF, correo, rate limit) | service_role de staging | service_role de producción | sí      |
| `NEXT_PUBLIC_SITE_URL`          | URL pública para los enlaces de los correos           | URL de preview o de staging     | dominio final, con `https://`        | no      |
| `EMAIL_TRANSPORT`               | `log` o `resend`                                      | `resend`                        | `resend`                             | no      |
| `RESEND_API_KEY`                | API de Resend; solo con `EMAIL_TRANSPORT=resend`      | clave de pruebas                | clave de producción                  | sí      |
| `RESEND_DEFAULT_FROM`           | remitente si la organización no tiene uno propio      | dirección del dominio de pruebas | dirección del dominio verificado    | no      |
| `CRON_SECRET`                   | autoriza el cron diario (Vercel lo envía como `Bearer`) | `openssl rand -hex 32`        | `openssl rand -hex 32`, distinto al de preview | sí |
| `LOG_LEVEL`                     | nivel mínimo de log: `debug`, `info`, `warn`, `error` | opcional, `info` por defecto    | opcional, `info` por defecto         | no      |
| `VERCEL_ENV`                    | distingue producción en `isProduction()`              | la fija Vercel (`preview`)      | la fija Vercel (`production`)        | no      |

`VERCEL_ENV` no se define a mano. Las claves de Supabase están en Project Settings → API y Project Settings → API Keys. Si falta una variable obligatoria, la función que la necesita falla con un error que nombra la variable, sin mostrar su valor.

## Supabase

1. Cree dos proyectos en la región **us-east-1**: uno para staging y otro para producción. Producción va en plan **Pro** con **PITR** (Point-in-Time Recovery) activado; es la única forma de revertir datos.
2. Vincule y aplique las migraciones en cada proyecto, desde la raíz del repositorio:

   ```bash
   pnpm exec supabase link --project-ref <ref-del-proyecto>
   pnpm exec supabase db push
   ```

   `db push` aplica solo `supabase/migrations/`. **Nunca** corra `supabase/seed.sql` fuera de local: crea usuarios de demo con una contraseña conocida.
3. En Authentication → URL Configuration, apunte `site_url` y las redirect URLs al dominio final (y a las URLs de preview en staging).
4. Revise los límites de Authentication → Rate Limits del proyecto. Los valores de `supabase/config.jsonc` solo aplican en local.
5. En producción, cada organización debe tener `allow_example_procedures = false`. Los procedimientos "EJEMPLO – NO APROBADO" no se usan con personas reales; antes del primer trabajo de campo se aprueban procedimientos reales (`docs/SAFETY_GOVERNANCE.md`).

## Vercel

1. Importe el repositorio de GitHub como proyecto de Vercel con el preset **Next.js**.
2. En Project Settings → Build & Development:
   - Install command: `pnpm install --frozen-lockfile`
   - Build command: `pnpm build`
   - Node.js Version: **24.x**
3. En Project Settings → Functions, fije la región **iad1** (Washington D.C.), la más cercana a Supabase us-east-1.
4. Cargue las variables de la tabla de arriba, separadas por entorno (Preview y Production).
5. Con la integración de GitHub, cada PR genera un Preview y cada merge a `main` despliega a producción. Haga merge solo con CI en verde.
6. Apunte el dominio del cliente a Vercel según el panel (registro `A` del apex o `CNAME` de `www` a `cname.vercel-dns.com`). Vercel emite el certificado TLS.

`next.config.ts` agrega a toda respuesta las cabeceras `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` y `Strict-Transport-Security`, y quita `X-Powered-By`. HSTS obliga a HTTPS durante dos años: confirme que el dominio y sus subdominios sirven HTTPS antes del primer despliegue a producción.

Los logs salen en Vercel → Logs como líneas JSON. Un error de servidor aparece con `event: "request.error"`, la ruta sin query string y el `digest` que la persona ve en la pantalla de error. Next.js también imprime su propia línea con el mensaje del error; evite poner datos personales en los mensajes de error.

## Cron

`vercel.json` programa `GET /api/cron/daily` todos los días a las **12:00 UTC (06:00 en Costa Rica)**. La ruta:

- genera las sugerencias de preventivo de los equipos que están por vencer,
- marca como vencidas las cotizaciones que pasaron su fecha de validez,
- reintenta los correos que quedaron pendientes.

Vercel envía `Authorization: Bearer <CRON_SECRET>` cuando la variable existe en el proyecto; sin el encabezado correcto la ruta responde 401. Los cron jobs solo corren en el deploy de producción. Para comprobarlo, abra Settings → Cron Jobs: debe aparecer `/api/cron/daily` y su primera ejecución debe responder 200. Cada paso es idempotente, así que ejecutarlo dos veces el mismo día no duplica nada.

## Correo

1. En Resend, agregue y verifique el dominio remitente con sus registros **SPF** y **DKIM** en el DNS. Haga lo mismo con el dominio propio de cada organización que quiera enviar con su nombre.
2. Defina `EMAIL_TRANSPORT=resend`, `RESEND_API_KEY` y `RESEND_DEFAULT_FROM` en Vercel.
3. El superadmin de la plataforma configura el remitente de cada organización en Plataforma → Organizaciones (nombre, dirección y reply-to). Use solo direcciones de un dominio ya verificado en Resend. Si la organización no tiene remitente propio, los correos salen con `RESEND_DEFAULT_FROM`.
4. Pruebe con un aviso real, por ejemplo una invitación, que llegue a una bandeja externa.

Los límites de envío de los correos de Auth (recuperación de contraseña) los fija Supabase en cada proyecto, no la app.

## Migraciones

Toda migración se escribe en local con `pnpm exec supabase migration new <nombre>`, se prueba con `pnpm db:reset && pnpm db:test` y llega a `main` por PR con CI en verde. Una migración ya aplicada en `main` no se edita.

Cada cambio de esquema sigue **expandir → desplegar → contraer**:

1. **Expandir:** aplique con `pnpm exec supabase db push`, primero en staging y luego en producción, una migración solo aditiva (columnas o tablas nuevas, con valores por defecto). El código desplegado sigue funcionando con ella.
2. **Desplegar:** haga merge del código que usa el esquema nuevo. Las migraciones se aplican **antes** de promover el código que las necesita.
3. **Contraer:** en un release posterior, cuando ningún deploy activo usa lo viejo, aplique la migración que lo borra.

Nunca vaya una migración destructiva en el mismo release que el código que deja de usar lo borrado. Así la reversión de código siempre es segura.

## Reversión

- **Código:** en Vercel → Deployments, elija el deploy anterior y use **Promote to Production**. Es instantáneo y no recompila. Como las migraciones son aditivas, el código anterior funciona con el esquema nuevo.
- **Datos:** restaure con el **PITR** de Supabase en producción al minuto anterior al problema. Restaurar reemplaza la base completa: coordínelo con el cliente y avise que se pierden los cambios posteriores a ese punto.
- **Esquema:** no se revierte una migración aplicada. Se corrige con una migración nueva hacia adelante, siguiendo expandir → desplegar → contraer.

Haga una reversión de práctica en preview antes del lanzamiento, para conocer el procedimiento antes de necesitarlo.
