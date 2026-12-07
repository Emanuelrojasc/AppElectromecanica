# Diccionario de datos

Esquema `public` de My Maintenance Intelligence, escrito a partir de las migraciones de
`supabase/migrations/`. Si una migración nueva crea una tabla o vista, agregue aquí su sección:
`tests/unit/docs.test.ts` falla si falta alguna.

## Convenciones

- **Columnas estándar.** Las tablas marcadas con *estándar* reciben de `private.apply_standard` las columnas
  `created_by`, `created_at`, `updated_by`, `updated_at` e `is_active`, los triggers de auditoría
  (`audit_logs`), RLS activada, `revoke all … from anon` y un índice sobre `organization_id`.
- **Aislamiento.** Toda tabla con `organization_id` usa FK compuestas `(organization_id, <padre>_id)`: una
  fila nunca apunta a un padre de otra organización.
- **Patrones de política RLS** (todas para el rol `authenticated`):
  - **P1** interno con permiso: `organization_id in (select auth_orgs_with('<permiso>'))`.
  - **P2** miembro de la organización: `organization_id in (select auth_org_ids())`.
  - **P3** usuario del cliente: `client_id = auth_client_id()` y `portal.view` (o `portal.quotes`).
  - **P4** técnico asignado: `work_order_id in (select auth_assigned_order_ids())`.
- Una fila que la RLS oculta es invisible: la aplicación responde 404, nunca 403 con datos.
- Los costos (`part_costs`, `work_order_part_costs`, `work_order_labor_costs`, `user_cost_rates`,
  `billing_records`, `order_cost_summary`, `analytics_costos`) exigen `costs.view` (o `parts.view_cost`
  para los de repuestos).

## Tablas

### profiles

Perfil de cada usuario de Auth. Se crea con un trigger al registrarse. *Estándar.*

Migración: `20261206193124_foundation.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Mismo id que `auth.users`. (PK; FK → `auth.users`) |
| `email` | `text` | no | Correo en minúsculas; solo lo cambian funciones del sistema. |
| `full_name` | `text` | no | Nombre completo. (por defecto `''`) |
| `phone` | `text` | sí | Teléfono. |
| `user_type` | `user_type` | no | `internal` (personal) o `client` (usuario del portal). (por defecto `'internal'`) |
| `client_id` | `uuid` | sí | Cliente al que pertenece un usuario de portal; nulo para el personal interno. |
| `locale` | `app_locale` | no | Idioma preferido (`es` o `en`). (por defecto `'es'`) |
| `is_platform_admin` | `boolean` | no | Superadministrador de plataforma. (por defecto `false`) |
| `gps_consent_at` | `timestamptz` | sí | Momento en que el usuario aceptó el uso de GPS. |
| `last_sign_in_at` | `timestamptz` | sí | Último inicio de sesión. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**RLS:** Cada usuario lee y edita su propio perfil. El personal interno lee los perfiles de los miembros de sus organizaciones. Las columnas protegidas (`email`, `user_type`, `client_id`, `is_platform_admin`) solo cambian por funciones del sistema (`MM011`).
Políticas: `profiles_select_self` (select), `profiles_update_self` (update), `profiles_select_org` (select).

### audit_logs

Bitácora de cada INSERT, UPDATE y DELETE en las tablas con estándar. La escribe el trigger `private.audit_row_change`.

Migración: `20261206193124_foundation.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `bigint` | no | Identificador secuencial. (PK) |
| `organization_id` | `uuid` | sí | Organización de la fila auditada. |
| `user_id` | `uuid` | sí | Usuario que hizo el cambio (`auth.uid()`). |
| `action` | `text` | no | `INSERT`, `UPDATE` o `DELETE`. |
| `table_name` | `text` | no | Tabla modificada. |
| `record_id` | `text` | sí | Id de la fila modificada. |
| `old_data` | `jsonb` | sí | Fila antes del cambio, en JSON. |
| `new_data` | `jsonb` | sí | Fila después del cambio, en JSON. |
| `created_at` | `timestamptz` | no | Momento del cambio. (por defecto `now()`) |

**RLS:** Solo lectura, con `users.manage`. Las filas de tablas de costos exigen además `costs.view`. Nadie inserta, edita ni borra desde la API.
Políticas: `audit_logs_select` (select).

### organizations

Empresa de mantenimiento (tenant) y su configuración. *Estándar.*

Migración: `20261206193124_foundation.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `name` | `text` | no | Nombre comercial de la empresa de mantenimiento. |
| `slug` | `text` | no | Identificador corto para URLs (kebab-case). (único) |
| `legal_name` | `text` | sí | Razón social. |
| `tax_id` | `text` | sí | Cédula jurídica. |
| `logo_path` | `text` | sí | Logo en el bucket `org-assets`; se usa en los PDF. |
| `plan` | `text` | no | Plan comercial (solo texto, sin cobro en v1). (por defecto `'standard'`) |
| `tax_rate` | `numeric(5, 2)` | no | Tasa de IVA en porcentaje (13 por defecto). (por defecto `13.00`) |
| `default_currency` | `char(3)` | no | Moneda por defecto. (por defecto `'CRC'`) |
| `gps_policy` | `gps_policy` | no | `required` u `optional` para las fotos. (por defecto `'optional'`) |
| `preventive_lookahead_days` | `int` | no | Días de anticipación para sugerir preventivos. (por defecto `30`) |
| `lifespan_warn_pct` | `int` | no | Porcentaje de vida útil que pasa a amarillo. (por defecto `70`) |
| `lifespan_critical_pct` | `int` | no | Porcentaje de vida útil que pasa a rojo. (por defecto `90`) |
| `complaint_target_hours` | `int` | no | Horas objetivo para atender un reclamo. (por defecto `72`) |
| `email_from_name` | `text` | sí | Nombre del remitente de correo (solo superadmin). |
| `email_from_address` | `text` | sí | Dirección del remitente de correo (solo superadmin). |
| `email_reply_to` | `text` | sí | Dirección de respuesta (solo superadmin). |
| `notify_management_on_fault_report` | `boolean` | no | Avisar a la jefatura cuando entra un reporte de falla. (por defecto `true`) |
| `allow_example_procedures` | `boolean` | no | Permite usar procedimientos de ejemplo no aprobados (falso en producción). (por defecto `false`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `check (lifespan_warn_pct < lifespan_critical_pct)`

**RLS:** Los miembros leen su organización. Solo el superadmin crea organizaciones. Edita quien tiene `org.settings`; con solo `preventive.settings` se cambian únicamente los días de anticipación. El remitente de correo, `slug` y `plan` son exclusivos del superadmin.
Políticas: `organizations_select` (select), `organizations_insert` (insert), `organizations_update` (update).

### organization_memberships

Pertenencia de un usuario a una organización. *Estándar.*

Migración: `20261206193124_foundation.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `user_id` | `uuid` | no | Usuario (perfil). (FK → `profiles`) |
| `status` | `membership_status` | no | `active` o `suspended`. (por defecto `'active'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, user_id)`

**RLS:** Cada usuario ve sus membresías. `users.manage` (o el superadmin) lee y administra las de su organización.
Políticas: `memberships_select_self` (select), `memberships_select_admin` (select), `memberships_write` (all).

### permissions

Catálogo fijo de permisos. Se siembra en la migración.

Migración: `20261206193534_permissions_roles.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `code` | `text` | no | Código del permiso (`dominio.accion`). (PK) |
| `description` | `text` | no | Descripción en español. |
| `scope` | `user_type` | no | `internal` o `client`: a qué tipo de rol puede asignarse. |

**RLS:** Lectura para cualquier usuario autenticado. Sin escritura desde la API.
Políticas: `permissions_read` (select).

### roles

Roles por organización. Seis roles de sistema se siembran al crear cada organización. *Estándar.*

Migración: `20261206193534_permissions_roles.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `name` | `text` | no | Nombre del rol. |
| `scope` | `user_type` | no | `internal` o `client`. |
| `is_system` | `boolean` | no | Rol sembrado por el sistema; no se renombra ni se desactiva. (por defecto `false`) |
| `system_key` | `text` | sí | Clave del rol de sistema (`admin`, `leader`, `control`, `technician`, `client_manager`, `client_responsible`). |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, name)`
- `unique (organization_id, system_key)`
- `unique (organization_id, id)`

**RLS:** Los miembros leen los roles. `roles.manage` los administra. Un rol de sistema no se renombra ni se desactiva (`MM010`).
Políticas: `roles_select` (select), `roles_write` (all).

### role_permissions

Permisos otorgados a cada rol. *Estándar.*

Migración: `20261206193534_permissions_roles.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `role_id` | `uuid` | no | Rol. |
| `permission_code` | `text` | no | Permiso otorgado. (FK → `permissions`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade`
- `unique (role_id, permission_code)`

**RLS:** Los miembros leen. `roles.manage` escribe. Un permiso de cliente solo va en roles de cliente (`MM006`).
Políticas: `role_permissions_select` (select), `role_permissions_write` (all).

### user_roles

Roles asignados a cada usuario dentro de una organización. *Estándar.*

Migración: `20261206193534_permissions_roles.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `user_id` | `uuid` | no | Usuario (perfil). (FK → `profiles`) |
| `role_id` | `uuid` | no | Rol asignado. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, role_id) references public.roles (organization_id, id) on delete cascade`
- `foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id) on delete cascade`
- `unique (user_id, role_id)`

**RLS:** Cada usuario ve sus roles. `users.manage` lee y administra todos.
Políticas: `user_roles_select` (select), `user_roles_write` (all).

### invitations

Invitaciones por correo para unirse a una organización o al portal de un cliente. *Estándar.*

Migración: `20261206200933_invitations.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `email` | `text` | no | Correo invitado, en minúsculas. |
| `role_ids` | `uuid[]` | no | Roles que recibirá al aceptar. |
| `client_id` | `uuid` | sí | Cliente, si la invitación es para el portal. |
| `token_hash` | `text` | no | SHA-256 del token; el token en claro nunca se guarda. (único) |
| `expires_at` | `timestamptz` | no | Vence a los 7 días. (por defecto `now() + interval '7 days'`) |
| `accepted_at` | `timestamptz` | sí | Momento de aceptación. |
| `accepted_by` | `uuid` | sí | Usuario que aceptó. (FK → `profiles`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**RLS:** Todo con `users.manage`. La aceptación pasa por la función `accept_invitation` (`MM007` si no es válida).
Políticas: `invitations_rw` (all).

### clients

Clientes finales de la empresa de mantenimiento. *Estándar.*

Migración: `20261206203604_clients.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `trade_name` | `text` | no | Nombre comercial. |
| `legal_name` | `text` | sí | Razón social. |
| `id_type` | `id_type` | no | Tipo de identificación (`fisica`, `juridica`, `dimex`, `nite`). |
| `id_number` | `text` | no | Número de identificación; único en la organización. |
| `economic_activity_code` | `text` | sí | Código de actividad económica de Hacienda. |
| `phone` | `text` | sí | Teléfono. |
| `billing_email` | `text` | sí | Correo de facturación. |
| `preferred_locale` | `app_locale` | no | Idioma preferido del cliente. (por defecto `'es'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, id_number)`
- `unique (organization_id, id)`

**RLS:** P1 `clients.view` para leer y `clients.edit` para escribir. P3: el usuario del portal ve solo su cliente.
Políticas: `clients_select` (select), `clients_select_portal` (select), `clients_insert` (insert), `clients_update` (update).

### client_sites

Sedes de cada cliente, con ubicación en Costa Rica. *Estándar.*

Migración: `20261206203604_clients.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `client_id` | `uuid` | no | Cliente final. |
| `name` | `text` | no | Nombre de la sede. |
| `province` | `cr_province` | no | Provincia de Costa Rica. |
| `canton` | `text` | no | Cantón. |
| `district` | `text` | no | Distrito. |
| `address` | `text` | sí | Otras señas. |
| `latitude` | `numeric(9, 6)` | sí | Latitud en grados decimales. |
| `longitude` | `numeric(9, 6)` | sí | Longitud en grados decimales. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id) references public.clients (organization_id, id)`
- `unique (organization_id, id)`
- `unique (organization_id, client_id, id)`

**RLS:** Igual que `clients`: P1 `clients.view` / `clients.edit` y P3 para el portal.
Políticas: `client_sites_select` (select), `client_sites_select_portal` (select), `client_sites_insert` (insert), `client_sites_update` (update).

### client_contacts

Contactos de cada cliente; el principal define el idioma del informe. *Estándar.*

Migración: `20261206203604_clients.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `client_id` | `uuid` | no | Cliente final. |
| `site_id` | `uuid` | sí | Sede del contacto, si aplica. |
| `name` | `text` | no | Nombre del contacto. |
| `position` | `text` | sí | Puesto. |
| `email` | `text` | sí | Correo electrónico. |
| `phone` | `text` | sí | Teléfono. |
| `is_primary` | `boolean` | no | Contacto principal (define el idioma del informe). (por defecto `false`) |
| `receives_reports` | `boolean` | no | Recibe los informes por correo; exige correo. (por defecto `false`) |
| `locale` | `app_locale` | no | Idioma del contacto. (por defecto `'es'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id) references public.clients (organization_id, id)`
- `foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id)`
- `check (not receives_reports or email is not null)`

**RLS:** P1 `clients.view` para leer y `clients.edit` para escribir. El portal no los ve.
Políticas: `client_contacts_select` (select), `client_contacts_insert` (insert), `client_contacts_update` (update).

### equipment_types

Catálogo de tipos de equipo (transformador, UPS, etc.). *Estándar.*

Migración: `20261206232953_equipment.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `name` | `text` | no | Nombre del tipo (p. ej. transformador). |
| `code` | `text` | no | Código en snake_case. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, code)`
- `unique (organization_id, id)`

**RLS:** P2: lo leen los miembros. `templates.edit` escribe.
Políticas: `equipment_types_select` (select), `equipment_types_insert` (insert), `equipment_types_update` (update).

### control_points

Catálogo de puntos de control: mediciones y verificaciones con su rango válido. *Estándar.*

Migración: `20261206232953_equipment.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `name` | `text` | no | Nombre de la medición o verificación. |
| `data_type` | `control_data_type` | no | `number`, `boolean`, `text`, `option` o `photo`. |
| `unit` | `text` | sí | Unidad de medida. |
| `min_value` | `numeric` | sí | Mínimo aceptable; fuera de rango si es menor. |
| `max_value` | `numeric` | sí | Máximo aceptable; fuera de rango si es mayor. |
| `options` | `jsonb` | sí | Opciones válidas (arreglo JSON) cuando el tipo es `option`. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `check (min_value is null or max_value is null or min_value < max_value)`
- `check (data_type <> 'option' or (jsonb_typeof(options) = 'array' and jsonb_array_length(options) > 0))`
- `unique (organization_id, id)`

**RLS:** P2 para leer. `templates.edit` escribe.
Políticas: `control_points_select` (select), `control_points_insert` (insert), `control_points_update` (update).

### equipment_type_control_points

Puntos de control que aplican a cada tipo de equipo, incluidos los datos de placa. *Estándar.*

Migración: `20261206232953_equipment.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_type_id` | `uuid` | no | Tipo de equipo. |
| `control_point_id` | `uuid` | no | Punto de control del catálogo. |
| `is_nameplate` | `boolean` | no | `true` = dato de placa del equipo. (por defecto `false`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id)`
- `foreign key (organization_id, control_point_id) references public.control_points (organization_id, id)`
- `unique (equipment_type_id, control_point_id)`

**RLS:** P2 para leer. `templates.edit` escribe.
Políticas: `equipment_type_control_points_select` (select), `equipment_type_control_points_insert` (insert), `equipment_type_control_points_update` (update).

### equipment

Equipos instalados en las sedes de los clientes. *Estándar.*

Migración: `20261206232953_equipment.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `client_id` | `uuid` | no | Cliente final. |
| `site_id` | `uuid` | no | Sede del cliente. |
| `equipment_type_id` | `uuid` | no | Tipo de equipo. |
| `internal_code` | `text` | no | Código interno; único en la organización. |
| `location_detail` | `text` | sí | Ubicación dentro de la sede. |
| `brand` | `text` | sí | Marca. |
| `model` | `text` | sí | Modelo. |
| `serial_number` | `text` | sí | Número de serie. |
| `installed_on` | `date` | sí | Fecha de instalación. |
| `last_maintenance_on` | `date` | sí | Fecha del último mantenimiento. |
| `preventive_frequency_days` | `int` | sí | Cada cuántos días toca preventivo. |
| `status` | `equipment_status` | no | `operational`, `faulty` u `out_of_service`. (por defecto `'operational'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id)`
- `foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id)`
- `unique (organization_id, internal_code)`
- `unique (organization_id, id)`

**RLS:** P1 `equipment.view` / `equipment.edit`. P3: el portal ve los equipos de su cliente. P4: el técnico asignado ve los equipos de sus órdenes.
Políticas: `equipment_select` (select), `equipment_select_portal` (select), `equipment_insert` (insert), `equipment_update` (update), `equipment_select_assigned` (select).

### equipment_attributes

Valores de placa de cada equipo. *Estándar.*

Migración: `20261206232953_equipment.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_id` | `uuid` | no | Equipo. |
| `control_point_id` | `uuid` | no | Punto de control del catálogo. |
| `value` | `text` | no | Valor del dato de placa, como texto. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `foreign key (organization_id, control_point_id) references public.control_points (organization_id, id)`
- `unique (equipment_id, control_point_id)`

**RLS:** P1 `equipment.view` / `equipment.edit`. P3 para el portal.
Políticas: `equipment_attributes_select` (select), `equipment_attributes_select_portal` (select), `equipment_attributes_insert` (insert), `equipment_attributes_update` (update).

### maintenance_templates

Plantillas de checklist versionadas por tipo de equipo. Solo `draft` → `active` → `retired`. *Estándar.*

Migración: `20261207000548_templates.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_type_id` | `uuid` | no | Tipo de equipo. |
| `family_id` | `uuid` | no | Todas las versiones de una plantilla comparten este id. |
| `name` | `text` | no | Nombre de la plantilla. |
| `version` | `int` | no | Número de versión (desde 1). (por defecto `1`) |
| `status` | `template_status` | no | `draft`, `active` o `retired`. (por defecto `'draft'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id)`
- `unique (family_id, version)`
- `unique (organization_id, id)`

**RLS:** P2 para leer. `templates.edit` escribe. Una plantilla activa no se edita (`MM010`).
Políticas: `maintenance_templates_select` (select), `maintenance_templates_insert` (insert), `maintenance_templates_update` (update).

### maintenance_template_steps

Pasos de cada versión de plantilla. *Estándar.*

Migración: `20261207000548_templates.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `template_id` | `uuid` | no | Versión de plantilla. |
| `position` | `int` | no | Orden del paso (empieza en 1). |
| `control_point_id` | `uuid` | no | Punto de control del catálogo. |
| `instruction` | `text` | no | Instrucción que ve el técnico. |
| `is_required` | `boolean` | no | El paso es obligatorio para cerrar. (por defecto `true`) |
| `requires_photo` | `boolean` | no | El paso exige al menos una foto. (por defecto `false`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, template_id) references public.maintenance_templates (organization_id, id) on delete cascade`
- `foreign key (organization_id, control_point_id) references public.control_points (organization_id, id)`
- `unique (template_id, position)`

**RLS:** P2 para leer. `templates.edit` escribe, solo mientras la plantilla está en `draft`.
Políticas: `maintenance_template_steps_select` (select), `maintenance_template_steps_insert` (insert), `maintenance_template_steps_update` (update).

### safety_procedure_templates

Procedimientos de seguridad por tipo de equipo y tipo de mantenimiento. *Estándar.*

Migración: `20261207004131_safety.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `equipment_type_id` | `uuid` | sí | Tipo de equipo; nulo = aplica a todos. |
| `maintenance_kind` | `maintenance_kind` | no | `preventive`, `corrective` o `any`. (por defecto `'any'`) |
| `name` | `text` | no | Nombre del procedimiento. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P2 para leer. `templates.edit` escribe.
Políticas: `safety_templates_select` (select), `safety_templates_insert` (insert), `safety_templates_update` (update).

### safety_procedure_versions

Versiones de cada procedimiento de seguridad. Aprobar retira la versión aprobada anterior. *Estándar.*

Migración: `20261207004131_safety.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `template_id` | `uuid` | no | Plantilla o procedimiento padre. |
| `version` | `int` | no | Número de versión (desde 1). |
| `status` | `safety_version_status` | no | `draft`, `approved` o `retired`. (por defecto `'draft'`) |
| `is_example` | `boolean` | no | Procedimiento de ejemplo, no aprobado por personal competente. (por defecto `false`) |
| `declared_risks` | `risk_kind[]` | no | Riesgos que cubre (altura, energía eléctrica, etc.). (por defecto `'{}'`) |
| `approved_by` | `uuid` | sí | Quién aprobó (con `safety.approve`). (FK → `profiles`) |
| `approved_at` | `timestamptz` | sí | Momento de aprobación. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, template_id) references public.safety_procedure_templates (organization_id, id)`
- `unique (template_id, version)`
- `unique (organization_id, id)`
- `check ((status = 'draft') or (approved_by is not null and approved_at is not null))`

**RLS:** P2 para leer. `templates.edit` escribe borradores. Aprobar exige `safety.approve`. Una versión aprobada no se edita (`MM010`).
Políticas: `safety_versions_select` (select), `safety_versions_insert` (insert), `safety_versions_update` (update), `safety_versions_update_approver` (update).

### safety_procedure_steps

Pasos de cada versión de procedimiento de seguridad. *Estándar.*

Migración: `20261207004131_safety.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `version_id` | `uuid` | no | Versión del procedimiento de seguridad. |
| `position` | `int` | no | Orden del paso (empieza en 1). |
| `kind` | `safety_step_kind` | no | `risk_assessment`, `loto`, `verification`, `permit`, `ppe` u `other`. |
| `instruction` | `text` | no | Instrucción que ve el técnico. |
| `requires_evidence` | `boolean` | no | El paso exige evidencia (foto). (por defecto `false`) |
| `is_critical` | `boolean` | no | Paso crítico: bloquea el inicio del trabajo si no tiene respuesta. (por defecto `false`) |
| `response_type` | `safety_response_type` | no | Tipo de respuesta: `confirm`, `yes_no`, `text` o `photo`. (por defecto `'confirm'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, version_id) references public.safety_procedure_versions (organization_id, id) on delete cascade`
- `unique (version_id, position)`

**RLS:** P2 para leer. `templates.edit` escribe, solo con la versión en `draft`.
Políticas: `safety_steps_select` (select), `safety_steps_insert` (insert), `safety_steps_update` (update).

### component_templates

Componentes tipo por tipo de equipo, con su vida útil sugerida. *Estándar.*

Migración: `20261207005455_components.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_type_id` | `uuid` | no | Tipo de equipo. |
| `name` | `text` | no | Nombre del componente tipo. |
| `default_life_years` | `numeric(5, 2)` | sí | Vida útil sugerida en años. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_type_id) references public.equipment_types (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P2 para leer. `templates.edit` escribe.
Políticas: `component_templates_select` (select), `component_templates_insert` (insert), `component_templates_update` (update).

### equipment_components

Componentes instalados en cada equipo, para controlar su vida útil. *Estándar.*

Migración: `20261207005455_components.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_id` | `uuid` | no | Equipo. |
| `component_template_id` | `uuid` | sí | Plantilla de origen, si hay. |
| `name` | `text` | no | Nombre del componente. |
| `manufacturer` | `text` | sí | Fabricante. |
| `model` | `text` | sí | Modelo. |
| `installed_on` | `date` | sí | Fecha de instalación. |
| `expected_life_years` | `numeric(5, 2)` | sí | Vida útil esperada en años. |
| `life_source` | `life_source` | sí | Fuente de la vida útil: `manufacturer`, `internal_policy` o `client`. |
| `life_reference_date` | `date` | sí | Fecha desde la que se cuenta la vida útil (si no, `installed_on`). |
| `replaced_at` | `date` | sí | Fecha del último reemplazo. |
| `cycle` | `int` | no | Número de ciclo de vida (sube con cada reemplazo). (por defecto `1`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `foreign key (organization_id, component_template_id) references public.component_templates (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P1 `equipment.view` / `equipment.edit`. P3 para el portal.
Políticas: `equipment_components_select` (select), `equipment_components_select_portal` (select), `equipment_components_insert` (insert), `equipment_components_update` (update).

### component_replacements

Historial de reemplazos de componentes. *Estándar.*

Migración: `20261207005455_components.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `component_id` | `uuid` | no | Componente reemplazado. |
| `replaced_on` | `date` | no | Fecha del reemplazo. |
| `reason` | `text` | no | Motivo del reemplazo. |
| `evidence_path` | `text` | sí | Ruta en Storage de la evidencia, si hay. |
| `replaced_by` | `uuid` | sí | Quién registró el reemplazo. (FK → `profiles`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, component_id) references public.equipment_components (organization_id, id)`

**RLS:** P1 `equipment.view` / `equipment.edit`. P3 para el portal.
Políticas: `component_replacements_select` (select), `component_replacements_select_portal` (select), `component_replacements_insert` (insert), `component_replacements_update` (update).

### org_counters

Consecutivos por organización, tipo y año (órdenes, cotizaciones y reclamos).

Migración: `20261207010405_work_orders.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `organization_id` | `uuid` | no | Organización del contador. (FK → `organizations`) |
| `kind` | `text` | no | `work_order`, `quote` o `complaint`. |
| `year` | `int` | no | Año del consecutivo. |
| `last_value` | `int` | no | Último número entregado. (por defecto `0`) |

**Restricciones:**

- `primary key (organization_id, kind, year)`

**RLS:** Sin acceso para `anon` ni `authenticated`. Solo lo usan funciones `security definer`.

### work_orders

Órdenes de trabajo preventivas y correctivas de una sede. El estado sigue `private.order_transitions`. *Estándar.*

Migración: `20261207010405_work_orders.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `number` | `text` | no | Consecutivo visible por organización y año. |
| `kind` | `order_kind` | no | `preventive` o `corrective`. |
| `client_id` | `uuid` | no | Cliente final. |
| `site_id` | `uuid` | no | Sede del cliente. |
| `priority` | `order_priority` | no | `low`, `medium`, `high` o `urgent`. (por defecto `'medium'`) |
| `reason` | `text` | sí | Motivo; obligatorio en correctivas. |
| `fault_report_id` | `uuid` | sí | Reporte de falla de origen. |
| `quote_id` | `uuid` | sí | Cotización aprobada que la respalda. |
| `authorization_id` | `uuid` | sí | Autorización directa del cliente. |
| `safety_version_id` | `uuid` | sí | Versión del procedimiento de seguridad aplicada. |
| `scheduled_at` | `timestamptz` | sí | Fecha y hora programada. |
| `started_at` | `timestamptz` | sí | Inicio real del trabajo. |
| `finished_at` | `timestamptz` | sí | Fin real del trabajo. |
| `status` | `order_status` | no | Estado de la máquina de estados (`diagnosis` … `cancelled`). |
| `general_notes` | `text` | sí | Observaciones generales del cierre. |
| `cancel_reason` | `text` | sí | Motivo de cancelación; obligatorio al cancelar. |
| `report_pdf_path` | `text` | sí | Ruta del PDF del informe en Storage. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id)`
- `foreign key (organization_id, safety_version_id) references public.safety_procedure_versions (organization_id, id)`
- `unique (organization_id, number)`
- `unique (organization_id, id)`
- `check (kind = 'preventive' or length(trim(coalesce(reason, ''))) > 0)`
- `check (status <> 'cancelled' or length(trim(coalesce(cancel_reason, ''))) > 0)`

**RLS:** P1 `orders.view_all`, P4 técnico asignado y P3 portal para leer. Se crean solo con `create_work_order`. Edita `orders.assign` o el técnico asignado; las transiciones inválidas fallan con `MM001` / `MM002`.
Políticas: `work_orders_select` (select), `work_orders_select_assigned` (select), `work_orders_select_portal` (select), `work_orders_update` (update), `work_orders_update_assigned` (update).

### work_order_equipment

Equipos incluidos en una orden. *Estándar.*

Migración: `20261207010405_work_orders.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `equipment_id` | `uuid` | no | Equipo. |
| `maintenance_template_version_id` | `uuid` | sí | Versión de plantilla aplicada al equipo. |
| `status` | `woe_status` | no | `pending`, `in_progress`, `done` o `not_done`. (por defecto `'pending'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `foreign key (organization_id, maintenance_template_version_id) references public.maintenance_templates (organization_id, id)`
- `unique (work_order_id, equipment_id)`
- `unique (organization_id, id)`

**RLS:** P1 `orders.view_all`, P4 y P3 para leer. Se escribe solo desde funciones.
Políticas: `work_order_equipment_select` (select), `work_order_equipment_select_assigned` (select), `work_order_equipment_select_portal` (select).

### work_order_assignments

Cuadrilla asignada a cada orden. *Estándar.*

Migración: `20261207010405_work_orders.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `user_id` | `uuid` | no | Técnico asignado. |
| `is_lead` | `boolean` | no | Indica el técnico líder de la cuadrilla. (por defecto `false`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id)`
- `unique (work_order_id, user_id)`

**RLS:** P1 `orders.view_all` o las propias para leer. `orders.assign` escribe.
Políticas: `work_order_assignments_select` (select), `work_order_assignments_select_own` (select), `work_order_assignments_insert` (insert), `work_order_assignments_update` (update).

### work_order_checklist_steps

Copia inmutable (snapshot) del checklist, por equipo de la orden. *Estándar.*

Migración: `20261207011121_order_snapshot.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `work_order_equipment_id` | `uuid` | no | Equipo de la orden. |
| `position` | `int` | no | Orden del paso (empieza en 1). |
| `control_point_id` | `uuid` | sí | Punto de control de origen (referencia). |
| `cp_name` | `text` | no | Nombre del punto de control (copia). |
| `cp_data_type` | `control_data_type` | no | Tipo de dato (copia). |
| `cp_unit` | `text` | sí | Unidad (copia). |
| `cp_min` | `numeric` | sí | Mínimo aceptable (copia). |
| `cp_max` | `numeric` | sí | Máximo aceptable (copia). |
| `cp_options` | `jsonb` | sí | Opciones válidas (copia). |
| `instruction` | `text` | no | Instrucción que ve el técnico. |
| `is_required` | `boolean` | no | El paso es obligatorio para cerrar. |
| `requires_photo` | `boolean` | no | El paso exige al menos una foto. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id)`
- `unique (work_order_equipment_id, position)`
- `unique (organization_id, id)`

**RLS:** P1 `orders.view_all`, P4 y P3 para leer. Lo escribe solo la función que crea la orden.
Políticas: `work_order_checklist_steps_select` (select), `work_order_checklist_steps_select_assigned` (select), `work_order_checklist_steps_select_portal` (select).

### work_order_safety_steps

Copia inmutable (snapshot) del procedimiento de seguridad, por orden. *Estándar.*

Migración: `20261207011121_order_snapshot.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `safety_version_id` | `uuid` | no | Versión copiada. |
| `position` | `int` | no | Orden del paso (empieza en 1). |
| `kind` | `safety_step_kind` | no | Tipo de paso (copia). |
| `instruction` | `text` | no | Instrucción que ve el técnico. |
| `requires_evidence` | `boolean` | no | El paso exige evidencia (foto). |
| `is_critical` | `boolean` | no | Paso crítico: bloquea el inicio del trabajo si no tiene respuesta. |
| `response_type` | `safety_response_type` | no | Tipo de respuesta: `confirm`, `yes_no`, `text` o `photo`. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `unique (work_order_id, position)`
- `unique (organization_id, id)`

**RLS:** P1 `orders.view_all`, P4 y P3 para leer. Sin escritura desde la API.
Políticas: `work_order_safety_steps_select` (select), `work_order_safety_steps_select_assigned` (select), `work_order_safety_steps_select_portal` (select).

### work_order_status_history

Línea de tiempo de los cambios de estado de cada orden. *Estándar.*

Migración: `20261207011801_state_machine.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `from_status` | `order_status` | sí | Estado anterior. |
| `to_status` | `order_status` | no | Estado nuevo. |
| `note` | `text` | sí | Nota del cambio (p. ej. motivo). |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`

**RLS:** P1 `orders.view_all`, P4 y P3 para leer. La escribe solo un trigger.
Políticas: `work_order_status_history_select` (select), `work_order_status_history_select_assigned` (select), `work_order_status_history_select_portal` (select).

### work_order_results

Resultados del checklist, uno por paso. *Estándar.*

Migración: `20261207011801_state_machine.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `step_id` | `uuid` | no | Paso del checklist (snapshot). (único) |
| `value_number` | `numeric` | sí | Valor numérico medido. |
| `value_text` | `text` | sí | Valor de texto u opción. |
| `value_boolean` | `boolean` | sí | Valor sí/no. |
| `is_out_of_range` | `boolean` | no | Calculado por trigger con `cp_min` / `cp_max` del snapshot. (por defecto `false`) |
| `comment` | `text` | sí | Observación del técnico. |
| `recorded_by` | `uuid` | no | Técnico que registró. (FK → `profiles`; por defecto `auth.uid()`) |
| `recorded_at` | `timestamptz` | no | Momento del registro. (por defecto `now()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id)`

**RLS:** P1, P4 y P3 para leer. Escribe el técnico asignado con `orders.execute` mientras la orden está `in_progress`.
Políticas: `work_order_results_select` (select), `work_order_results_select_assigned` (select), `work_order_results_select_portal` (select), `work_order_results_insert` (insert), `work_order_results_update` (update).

### work_order_safety_results

Respuestas a los pasos de seguridad, una por paso. *Estándar.*

Migración: `20261207011801_state_machine.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `safety_step_id` | `uuid` | no | Paso de seguridad (snapshot). (único) |
| `response` | `text` | no | Respuesta del técnico. |
| `evidence_path` | `text` | sí | Ruta en Storage de la evidencia, si hay. |
| `responsible_id` | `uuid` | no | Técnico que respondió. (FK → `profiles`; por defecto `auth.uid()`) |
| `responded_at` | `timestamptz` | no | Momento de la respuesta. (por defecto `now()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, safety_step_id) references public.work_order_safety_steps (organization_id, id)`

**RLS:** P1, P4 y P3 para leer. Escribe el técnico asignado con `orders.execute` en `scheduled` o `in_progress`.
Políticas: `work_order_safety_results_select` (select), `work_order_safety_results_select_assigned` (select), `work_order_safety_results_select_portal` (select), `work_order_safety_results_insert` (insert), `work_order_safety_results_update` (update).

### work_order_activities

Actividades realizadas en la orden. *Estándar.*

Migración: `20261207011801_state_machine.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `description` | `text` | no | Actividad realizada. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`

**RLS:** P1, P4 y P3 para leer. Escribe el técnico asignado con `orders.execute`.
Políticas: `work_order_activities_select` (select), `work_order_activities_select_assigned` (select), `work_order_activities_select_portal` (select), `work_order_activities_insert` (insert), `work_order_activities_update` (update).

### work_order_stops

Paros del trabajo por condición insegura u otro motivo. *Estándar.*

Migración: `20261207011801_state_machine.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `reason` | `text` | no | Motivo del paro. |
| `unsafe_condition` | `text` | sí | Condición insegura detectada. |
| `escalated_to` | `uuid` | sí | A quién se escaló. (FK → `profiles`) |
| `stopped_at` | `timestamptz` | no | Inicio del paro. (por defecto `now()`) |
| `resumed_at` | `timestamptz` | sí | Reanudación. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`

**RLS:** P1 y P4 para leer; el cliente no ve los paros. Escribe el técnico asignado con `orders.execute`.
Políticas: `work_order_stops_select` (select), `work_order_stops_select_assigned` (select), `work_order_stops_insert` (insert), `work_order_stops_update` (update).

### preventive_suggestions

Preventivos sugeridos por el cron diario o pedidos por el cliente. *Estándar.*

Migración: `20261207014720_preventive_notifications.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `equipment_id` | `uuid` | no | Equipo. |
| `due_on` | `date` | no | Fecha en que vence el preventivo. |
| `source` | `text` | no | `cron` (cálculo diario) o `client_request`. (por defecto `'cron'`) |
| `status` | `text` | no | `open`, `converted` o `dismissed`. (por defecto `'open'`) |
| `work_order_id` | `uuid` | sí | Orden creada al convertirla. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`

**RLS:** P1 `orders.create` para todo. P3: el portal ve las solicitudes de sus equipos.
Políticas: `preventive_suggestions_select` (select), `preventive_suggestions_select_portal` (select), `preventive_suggestions_insert` (insert), `preventive_suggestions_update` (update).

### notifications

Avisos para cada usuario, dentro de la app o por correo. *Estándar.*

Migración: `20261207014720_preventive_notifications.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `user_id` | `uuid` | no | Destinatario. (FK → `profiles`) |
| `type` | `text` | no | Tipo de aviso (`quote_pending`, `work_ready`, `preventive_due`, etc.). |
| `reference_table` | `text` | sí | Tabla del registro relacionado. |
| `reference_id` | `uuid` | sí | Id del registro relacionado. |
| `payload` | `jsonb` | no | Datos para armar el texto. (por defecto `'{}'`) |
| `channel` | `text` | no | `in_app` o `email`. (por defecto `'in_app'`) |
| `delivery_status` | `text` | no | `pending`, `sent`, `failed` o `skipped`. (por defecto `'pending'`) |
| `delivery_attempts` | `int` | no | Intentos de envío. (por defecto `0`) |
| `read_at` | `timestamptz` | sí | Momento en que se leyó. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**RLS:** Cada usuario lee las suyas y solo puede marcar `read_at`. Las crean triggers o el servidor.
Políticas: `notifications_select_own` (select), `notifications_update_own` (update).

### fault_reports

Reportes de falla del cliente desde el portal. *Estándar.*

Migración: `20261207020143_fault_reports.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `client_id` | `uuid` | no | Cliente final. |
| `site_id` | `uuid` | no | Sede del cliente. |
| `equipment_id` | `uuid` | sí | Equipo afectado, si se conoce. |
| `description` | `text` | no | Descripción de la falla (mínimo 10 caracteres). |
| `urgency` | `urgency` | no | `low`, `medium`, `high` o `urgent`. (por defecto `'medium'`) |
| `photo_paths` | `text[]` | no | Fotos adjuntas en Storage. (por defecto `'{}'`) |
| `status` | `text` | no | `open`, `converted` o `dismissed`. (por defecto `'open'`) |
| `converted_work_order_id` | `uuid` | sí | Orden correctiva creada a partir del reporte. |
| `reported_by` | `uuid` | no | Usuario del cliente que reportó. (FK → `profiles`; por defecto `auth.uid()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id, site_id) references public.client_sites (organization_id, client_id, id)`
- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `foreign key (organization_id, converted_work_order_id) references public.work_orders (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P1 `fault_reports.manage` para leer y gestionar. P3 para leer. El portal inserta con `fault_reports.create` a nombre propio.
Políticas: `fault_reports_select` (select), `fault_reports_select_portal` (select), `fault_reports_insert_portal` (insert), `fault_reports_update` (update).

### work_order_photos

Fotos de la orden con su estado de GPS. *Estándar.*

Migración: `20261207030107_photos.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `work_order_equipment_id` | `uuid` | sí | Equipo de la orden. |
| `step_id` | `uuid` | sí | Paso del checklist de la foto, si aplica. |
| `storage_path` | `text` | no | Ruta del archivo en Storage; empieza con el `organization_id`. (único) |
| `moment` | `photo_moment` | no | `before`, `during` o `after`. |
| `description` | `text` | sí | Descripción de la foto. |
| `latitude` | `numeric(9, 6)` | sí | Latitud en grados decimales. |
| `longitude` | `numeric(9, 6)` | sí | Longitud en grados decimales. |
| `accuracy_m` | `numeric(8, 2)` | sí | Precisión del GPS en metros. |
| `gps_status` | `gps_status` | no | `ok`, `denied`, `unavailable` o `inaccurate`. |
| `taken_by` | `uuid` | no | Técnico que tomó la foto. (FK → `profiles`; por defecto `auth.uid()`) |
| `taken_at` | `timestamptz` | no | Momento de la toma. (por defecto `now()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, work_order_equipment_id) references public.work_order_equipment (organization_id, id)`
- `foreign key (organization_id, step_id) references public.work_order_checklist_steps (organization_id, id)`
- `check ((gps_status = 'ok') = (latitude is not null and longitude is not null and accuracy_m is not null and accuracy_m <= 100) or gps_status = 'inaccurate')`
- `check (storage_path like organization_id::text || '/' || work_order_id::text || '/%')`

**RLS:** P1, P4 y P3 para leer. Inserta el técnico asignado con `orders.execute`, a nombre propio. Sin edición ni borrado.
Políticas: `work_order_photos_select` (select), `work_order_photos_select_assigned` (select), `work_order_photos_select_portal` (select), `work_order_photos_insert` (insert).

### work_receptions

Recibido del trabajo por el cliente, en sitio o remoto, con firma. *Estándar.*

Migración: `20261207032959_receptions.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `channel` | `text` | no | `onsite` (firma en el teléfono del técnico) o `remote` (portal). |
| `client_user_id` | `uuid` | sí | Remota: usuario del cliente autenticado. (FK → `profiles`) |
| `signer_name` | `text` | sí | En sitio: nombre de quien firma. |
| `decision` | `reception_decision` | no | `accepted`, `accepted_with_notes` o `rejected`. |
| `comment` | `text` | sí | Observaciones; obligatorias si no es `accepted`. |
| `signature_path` | `text` | sí | Imagen de la firma en Storage. |
| `signed_at` | `timestamptz` | no | Momento de la firma. (por defecto `now()`) |
| `report_pdf_path` | `text` | sí | Informe final generado al recibir. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `check (decision = 'accepted' or length(trim(coalesce(comment, ''))) > 0)`
- `check ((channel = 'remote' and client_user_id is not null) or (channel = 'onsite' and length(trim(coalesce(signer_name, ''))) > 0 and signature_path is not null))`
- `check (signature_path is null or signature_path like organization_id::text || '/' || work_order_id::text || '/%')`

**RLS:** P1 `orders.view_all` y P3 para leer. Se escribe solo con `record_reception` o `record_onsite_reception`.
Políticas: `work_receptions_select` (select), `work_receptions_select_portal` (select).

### work_order_reports

Versiones inmutables del informe PDF de cada orden. *Estándar.*

Migración: `20261207032959_receptions.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `version` | `int` | no | Versión del informe (sube con cada regeneración). |
| `kind` | `text` | no | `draft` o `final`. |
| `locale` | `app_locale` | no | Idioma del informe. |
| `storage_path` | `text` | no | Ruta del archivo en Storage; empieza con el `organization_id`. (único) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `unique (work_order_id, version)`

**RLS:** P1 `orders.view_all`, P4 y P3 para leer. Sin escritura para `authenticated`: solo el servidor inserta (`MM010` ante UPDATE o DELETE).
Políticas: `work_order_reports_select` (select), `work_order_reports_select_assigned` (select), `work_order_reports_select_portal` (select).

### parts

Catálogo de repuestos con precio de venta. *Estándar.*

Migración: `20261207035549_parts.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `code` | `text` | no | Código del repuesto. |
| `name` | `text` | no | Nombre del repuesto. |
| `unit` | `text` | no | Unidad de venta. (por defecto `'unidad'`) |
| `sale_price` | `numeric(14, 2)` | no | Precio de venta. |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). (por defecto `'CRC'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, code)`
- `unique (organization_id, id)`

**RLS:** P2 interno: lo leen los miembros que no son usuarios del portal. `templates.edit` escribe.
Políticas: `parts_select` (select), `parts_insert` (insert), `parts_update` (update).

### part_costs

Costo unitario interno de cada repuesto, separado del catálogo. *Estándar.*

Migración: `20261207035549_parts.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `part_id` | `uuid` | no | Repuesto (uno a uno). (único) |
| `unit_cost` | `numeric(14, 2)` | no | Costo unitario interno. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, part_id) references public.parts (organization_id, id)`

**RLS:** Lectura con `costs.view` o `parts.view_cost`. Escritura con `costs.view`.
Políticas: `part_costs_select` (select), `part_costs_insert` (insert), `part_costs_update` (update).

### work_order_parts

Repuestos usados en una orden, con el precio congelado. *Estándar.*

Migración: `20261207035549_parts.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `part_id` | `uuid` | no | Repuesto del catálogo. |
| `quantity` | `numeric(10, 2)` | no | Cantidad. |
| `unit_price_at_time` | `numeric(14, 2)` | no | Precio de venta congelado al registrar. |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, part_id) references public.parts (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P1 `orders.view_all` y P4 para leer. Inserta y desactiva el técnico asignado con `orders.execute`.
Políticas: `work_order_parts_select` (select), `work_order_parts_select_assigned` (select), `work_order_parts_insert` (insert), `work_order_parts_update` (update).

### work_order_part_costs

Costo congelado de cada repuesto usado. *Estándar.*

Migración: `20261207035549_parts.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_part_id` | `uuid` | no | Repuesto usado (uno a uno). (único) |
| `unit_cost_at_time` | `numeric(14, 2)` | no | Costo unitario congelado por trigger. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_part_id) references public.work_order_parts (organization_id, id)`

**RLS:** Lectura con `costs.view` o `parts.view_cost`. La escribe solo un trigger.
Políticas: `work_order_part_costs_select` (select).

### quotes

Cotizaciones para el cliente, con totales calculados. *Estándar.*

Migración: `20261207052824_quotes.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `number` | `text` | no | Consecutivo visible. |
| `client_id` | `uuid` | no | Cliente final. |
| `work_order_id` | `uuid` | sí | Orden correctiva relacionada. |
| `equipment_id` | `uuid` | sí | Equipo relacionado. |
| `description` | `text` | no | Alcance cotizado. |
| `subtotal` | `numeric(14, 2)` | no | Subtotal (calculado de las líneas). (por defecto `0`) |
| `tax` | `numeric(14, 2)` | no | IVA (calculado). (por defecto `0`) |
| `total` | `numeric(14, 2)` | no | Total (calculado). (por defecto `0`) |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). |
| `valid_until` | `date` | no | Fecha de vencimiento. |
| `status` | `quote_status` | no | `draft`, `sent`, `approved`, `rejected` o `expired`. (por defecto `'draft'`) |
| `sent_at` | `timestamptz` | sí | Momento del envío al cliente. |
| `pdf_path` | `text` | sí | Ruta del PDF en Storage. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, client_id) references public.clients (organization_id, id)`
- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, equipment_id) references public.equipment (organization_id, id)`
- `unique (organization_id, number)`
- `unique (organization_id, id)`

**RLS:** P1 `quotes.create` para todo. P3 con `portal.quotes`, solo las que no están en `draft`.
Políticas: `quotes_select` (select), `quotes_select_portal` (select), `quotes_insert` (insert), `quotes_update` (update).

### quote_items

Líneas de cada cotización. *Estándar.*

Migración: `20261207052824_quotes.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `quote_id` | `uuid` | no | Cotización. |
| `kind` | `text` | no | `labor`, `part` u `other`. |
| `part_id` | `uuid` | sí | Repuesto, obligatorio si `kind = part`. |
| `description` | `text` | no | Descripción de la línea. |
| `quantity` | `numeric(10, 2)` | no | Cantidad. |
| `unit_price` | `numeric(14, 2)` | no | Precio unitario. |
| `is_tax_exempt` | `boolean` | no | Línea exenta de IVA. (por defecto `false`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, quote_id) references public.quotes (organization_id, id) on delete cascade`
- `foreign key (organization_id, part_id) references public.parts (organization_id, id)`
- `check (kind <> 'part' or part_id is not null)`

**RLS:** P1 `quotes.create` para todo, incluido el borrado. P3 de las cotizaciones visibles en el portal.
Políticas: `quote_items_select` (select), `quote_items_select_portal` (select), `quote_items_insert` (insert), `quote_items_update` (update), `quote_items_delete` (delete).

### quote_approvals

Decisión del cliente sobre una cotización. *Estándar.*

Migración: `20261207052824_quotes.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `quote_id` | `uuid` | no | Cotización. |
| `client_user_id` | `uuid` | no | Usuario del cliente que actuó. (FK → `profiles`; por defecto `auth.uid()`) |
| `decision` | `text` | no | `approved` o `rejected`. |
| `comment` | `text` | sí | Comentario opcional. |
| `decided_at` | `timestamptz` | no | Momento de la decisión. (por defecto `now()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, quote_id) references public.quotes (organization_id, id)`

**RLS:** P1 `quotes.create` y P3 para leer. Se escribe solo con `decide_quote`.
Políticas: `quote_approvals_select` (select), `quote_approvals_select_portal` (select).

### work_authorizations

Autorización directa del cliente, sin cotización. *Estándar.*

Migración: `20261207052824_quotes.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `client_actor_name` | `text` | no | Nombre de quien autorizó por el cliente. |
| `client_user_id` | `uuid` | sí | Usuario del cliente, si autorizó en el portal. (FK → `profiles`) |
| `authorized_at` | `timestamptz` | no | Momento de la autorización. |
| `accepted_text` | `text` | no | Texto que el cliente aceptó. |
| `evidence_path` | `text` | sí | Ruta en Storage de la evidencia, si hay. |
| `is_energized_work` | `boolean` | no | Trabajo con equipo energizado. (por defecto `false`) |
| `qualified_authorizer_name` | `text` | sí | Persona calificada que autoriza; obligatoria en trabajo energizado. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `unique (organization_id, id)`
- `check (not is_energized_work or length(trim(coalesce(qualified_authorizer_name, ''))) > 0)`

**RLS:** P1 `orders.view_all` y P3 para leer. Se escribe solo con `authorize_work`.
Políticas: `work_authorizations_select` (select), `work_authorizations_select_portal` (select).

### user_cost_rates

Costo por hora de cada técnico. *Estándar.*

Migración: `20261207060812_labor_costs.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `user_id` | `uuid` | no | Técnico. |
| `hourly_cost` | `numeric(14, 2)` | no | Costo por hora interno. |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). (por defecto `'CRC'`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, user_id) references public.organization_memberships (organization_id, user_id)`
- `unique (organization_id, user_id)`

**RLS:** Todo con `costs.view`.
Políticas: `user_cost_rates_select` (select), `user_cost_rates_insert` (insert), `user_cost_rates_update` (update).

### work_order_labor

Horas de mano de obra por técnico en cada orden. *Estándar.*

Migración: `20261207060812_labor_costs.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `user_id` | `uuid` | no | Técnico. (FK → `profiles`) |
| `hours` | `numeric(6, 2)` | no | Horas trabajadas. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `unique (organization_id, id)`

**RLS:** P1 `orders.view_all` y P4 para leer. `orders.assign` escribe.
Políticas: `work_order_labor_select` (select), `work_order_labor_select_assigned` (select), `work_order_labor_insert` (insert), `work_order_labor_update` (update).

### work_order_labor_costs

Costo congelado de cada registro de mano de obra. *Estándar.*

Migración: `20261207060812_labor_costs.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_labor_id` | `uuid` | no | Registro de mano de obra (uno a uno). (único) |
| `hourly_cost_at_time` | `numeric(14, 2)` | no | Costo por hora congelado por trigger. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_labor_id) references public.work_order_labor (organization_id, id)`

**RLS:** Lectura con `costs.view`. La escribe solo un trigger.
Políticas: `work_order_labor_costs_select` (select).

### billing_records

Registro no fiscal de lo facturado por orden. *Estándar.*

Migración: `20261207060812_labor_costs.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `amount` | `numeric(14, 2)` | no | Monto facturado. |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). |
| `external_invoice_ref` | `text` | no | Número de la factura emitida fuera de MMI. |
| `billed_on` | `date` | no | Fecha de facturación. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`

**RLS:** Todo con `costs.view`.
Políticas: `billing_records_select` (select), `billing_records_insert` (insert), `billing_records_update` (update).

### expense_categories

Categorías de viáticos. *Estándar.*

Migración: `20261207125857_expenses.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. (FK → `organizations`) |
| `name` | `text` | no | Nombre de la categoría. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `unique (organization_id, name)`
- `unique (organization_id, id)`

**RLS:** P2 interno para leer. `expenses.approve` escribe.
Políticas: `expense_categories_select` (select), `expense_categories_insert` (insert), `expense_categories_update` (update).

### expenses

Viáticos del técnico vinculados a una orden. *Estándar.*

Migración: `20261207125857_expenses.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `category_id` | `uuid` | no | Categoría del gasto. |
| `spent_on` | `date` | no | Fecha del gasto. |
| `vendor` | `text` | sí | Comercio o proveedor. |
| `amount` | `numeric(14, 2)` | no | Monto. |
| `currency` | `char(3)` | no | Moneda (`CRC` o `USD`). |
| `notes` | `text` | sí | Notas del técnico. |
| `reimbursable` | `boolean` | no | Se reembolsa al técnico. (por defecto `true`) |
| `billable` | `boolean` | no | Se cobra al cliente. (por defecto `false`) |
| `status` | `expense_status` | no | `draft`, `submitted`, `approved`, `rejected` o `corrected`. (por defecto `'draft'`) |
| `submitted_by` | `uuid` | no | Autor del viático. (FK → `profiles`; por defecto `auth.uid()`) |
| `client_request_id` | `uuid` | no | Id generado en el teléfono para no duplicar al reintentar. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, category_id) references public.expense_categories (organization_id, id)`
- `unique (submitted_by, client_request_id)`
- `unique (organization_id, id)`

**RLS:** Lo leen el autor y el líder de la orden o un administrador con `expenses.approve`. Inserta el técnico asignado con `expenses.create`. El autor edita solo en `draft` o `rejected`.
Políticas: `expenses_select` (select), `expenses_insert` (insert), `expenses_update` (update).

### expense_receipts

Comprobantes de cada viático. *Estándar.*

Migración: `20261207125857_expenses.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `expense_id` | `uuid` | no | Viático al que pertenece. |
| `storage_path` | `text` | no | Ruta del archivo en Storage; empieza con el `organization_id`. (único) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, expense_id) references public.expenses (organization_id, id)`

**RLS:** Se leen igual que su viático. El autor del viático escribe mientras está abierto.
Políticas: `expense_receipts_select` (select), `expense_receipts_insert` (insert), `expense_receipts_update` (update).

### expense_reviews

Aprobaciones y rechazos de viáticos. *Estándar.*

Migración: `20261207125857_expenses.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `expense_id` | `uuid` | no | Viático al que pertenece. |
| `reviewer_id` | `uuid` | no | Quién revisó (nunca el autor). (FK → `profiles`; por defecto `auth.uid()`) |
| `decision` | `text` | no | `approved` o `rejected`. |
| `reason` | `text` | sí | Motivo; obligatorio al rechazar. |
| `reviewed_at` | `timestamptz` | no | Momento de la revisión. (por defecto `now()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, expense_id) references public.expenses (organization_id, id)`
- `check (decision = 'approved' or length(trim(coalesce(reason, ''))) > 0)`

**RLS:** Se leen igual que su viático. Inserta quien tiene `expenses.approve`; un trigger impide revisar lo propio.
Políticas: `expense_reviews_select` (select), `expense_reviews_insert` (insert).

### service_ratings

Calificación del servicio por el cliente. *Estándar.*

Migración: `20261207132537_quality.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `client_user_id` | `uuid` | no | Usuario del cliente que actuó. (FK → `profiles`; por defecto `auth.uid()`) |
| `score` | `int` | no | Puntaje de 1 a 5. |
| `comment` | `text` | sí | Comentario del cliente. |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `unique (work_order_id, client_user_id)`

**RLS:** P1 `complaints.manage` o `reports.view_all` y P3 para leer. El portal inserta con `ratings.create` y edita o borra la suya.
Políticas: `service_ratings_select` (select), `service_ratings_select_portal` (select), `service_ratings_insert` (insert), `service_ratings_update_own` (update), `service_ratings_delete_own` (delete).

### service_complaints

Reclamos del cliente sobre una orden. *Estándar.*

Migración: `20261207132537_quality.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `folio` | `text` | no | Consecutivo visible del reclamo. |
| `work_order_id` | `uuid` | no | Orden de trabajo. |
| `client_id` | `uuid` | no | Cliente final. |
| `category` | `text` | no | `quality`, `timeliness`, `conduct`, `billing`, `safety` u `other`. |
| `description` | `text` | no | Descripción del reclamo. |
| `attachment_paths` | `text[]` | no | Adjuntos en Storage. (por defecto `'{}'`) |
| `status` | `complaint_status` | no | `open`, `in_review`, `resolved` o `closed`. (por defecto `'open'`) |
| `assigned_to` | `uuid` | sí | Responsable interno. (FK → `profiles`) |
| `due_at` | `timestamptz` | no | Fecha límite: `created_at` + `complaint_target_hours` (trigger). |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, work_order_id) references public.work_orders (organization_id, id)`
- `foreign key (organization_id, client_id) references public.clients (organization_id, id)`
- `unique (organization_id, folio)`
- `unique (organization_id, id)`

**RLS:** P1 `complaints.manage` para leer y gestionar. P3 para leer los de su cliente. El portal inserta con `complaints.create`.
Políticas: `service_complaints_select` (select), `service_complaints_select_portal` (select), `service_complaints_insert` (insert), `service_complaints_update` (update).

### complaint_events

Seguimiento y cambios de estado de cada reclamo. *Estándar.*

Migración: `20261207132537_quality.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `id` | `uuid` | no | Identificador de la fila. (PK) |
| `organization_id` | `uuid` | no | Organización dueña de la fila. |
| `complaint_id` | `uuid` | no | Reclamo al que pertenece. |
| `note` | `text` | sí | Nota de seguimiento. |
| `from_status` | `complaint_status` | sí | Estado anterior. |
| `to_status` | `complaint_status` | sí | Estado nuevo. |
| `actor_id` | `uuid` | no | Quién registró el evento. (FK → `profiles`; por defecto `auth.uid()`) |
| `created_by` | `uuid` | sí | Usuario que creó la fila (lo fija un trigger). |
| `created_at` | `timestamptz` | no | Fecha y hora de creación (lo fija un trigger). |
| `updated_by` | `uuid` | sí | Último usuario que la modificó (lo fija un trigger). |
| `updated_at` | `timestamptz` | no | Fecha y hora de la última modificación (lo fija un trigger). |
| `is_active` | `boolean` | no | Baja lógica: `false` la oculta de las listas sin borrarla. |

**Restricciones:**

- `foreign key (organization_id, complaint_id) references public.service_complaints (organization_id, id)`

**RLS:** Se leen igual que su reclamo. `complaints.manage` escribe.
Políticas: `complaint_events_select` (select), `complaint_events_select_portal` (select), `complaint_events_insert` (insert), `complaint_events_update` (update).

### rate_limits

Contadores de intentos por ventana de tiempo para el rate limit.

Migración: `20261207141349_rate_limits.sql`.

| Columna | Tipo | Nulo | Descripción |
| --- | --- | --- | --- |
| `key` | `text` | no | Clave limitada (acción + IP o usuario). |
| `window_start` | `timestamptz` | no | Inicio de la ventana de tiempo. |
| `hits` | `int` | no | Intentos dentro de la ventana. (por defecto `0`) |

**Restricciones:**

- `primary key (key, window_start)`

**RLS:** Sin acceso para `anon` ni `authenticated`. Solo el servidor con service role.

## Vistas

Todas las vistas usan `security_invoker = on`.

### order_cost_summary

Costos por orden: precio y costo de repuestos y costo de mano de obra. `security_invoker = on`.

Migración: `20261207060812_labor_costs.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organization_id` | `uuid` | Organización. |
| `work_order_id` | `uuid` | Orden. |
| `number` | `text` | Número de la orden. |
| `parts_price` | `numeric` | Suma de cantidad × precio congelado de los repuestos activos. |
| `parts_cost` | `numeric` | Suma de cantidad × costo congelado de los repuestos activos. |
| `labor_cost` | `numeric` | Suma de horas × costo por hora congelado. |

**RLS:** Pasa por la RLS de quien lee y además exige `costs.view`. Sin `costs.view` devuelve 0 filas.

### analytics_ordenes

Órdenes para dashboards y Power BI, con columnas en español.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Nombre de la organización. |
| `numero` | `text` | Número de la orden. |
| `tipo` | `text` | `preventive` o `corrective`. |
| `estado` | `text` | Código del estado. |
| `prioridad` | `text` | Código de la prioridad. |
| `cliente` | `text` | Nombre comercial del cliente. |
| `sede` | `text` | Nombre de la sede. |
| `provincia` | `text` | Código de la provincia. |
| `programada` | `timestamptz` | Fecha programada. |
| `inicio` | `timestamptz` | Inicio real. |
| `fin` | `timestamptz` | Fin real. |
| `tecnico_lider` | `text` | Nombre del técnico líder. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`.

### analytics_mediciones

Mediciones del checklist con su rango.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Organización. |
| `numero_orden` | `text` | Número de la orden. |
| `equipo` | `text` | Código interno del equipo. |
| `tipo_equipo` | `text` | Tipo de equipo. |
| `punto_control` | `text` | Punto de control. |
| `unidad` | `text` | Unidad. |
| `valor` | `numeric` | Valor medido. |
| `minimo` | `numeric` | Mínimo aceptable. |
| `maximo` | `numeric` | Máximo aceptable. |
| `fuera_de_rango` | `boolean` | Fuera de rango. |
| `registrado` | `timestamptz` | Momento del registro. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`.

### analytics_gastos

Viáticos por orden y técnico.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Organización. |
| `numero_orden` | `text` | Número de la orden. |
| `categoria` | `text` | Categoría. |
| `fecha` | `date` | Fecha del gasto. |
| `proveedor` | `text` | Comercio o proveedor. |
| `monto` | `numeric` | Monto. |
| `moneda` | `text` | Moneda. |
| `estado` | `text` | Código del estado. |
| `reembolsable` | `boolean` | Se reembolsa. |
| `facturable` | `boolean` | Se cobra al cliente. |
| `tecnico` | `text` | Nombre del autor. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`.

### analytics_vida_util

Vida útil de componentes con semáforo, igual que `src/lib/lifespan/compute.ts`.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Organización. |
| `equipo` | `text` | Código interno del equipo. |
| `componente` | `text` | Componente. |
| `instalado` | `date` | Fecha de instalación. |
| `vida_anios` | `numeric` | Vida útil esperada en años. |
| `porcentaje_consumido` | `numeric` | Porcentaje de vida consumido (hoy en Costa Rica), 1 decimal. |
| `fecha_reemplazo_estimada` | `date` | Fecha de referencia + vida útil. |
| `semaforo` | `text` | `green`, `yellow`, `red` o `unknown`. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`.

### analytics_calificaciones

Calificaciones del servicio.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Organización. |
| `numero_orden` | `text` | Número de la orden. |
| `cliente` | `text` | Cliente. |
| `puntaje` | `int` | Puntaje de 1 a 5. |
| `comentario` | `text` | Comentario. |
| `fecha` | `timestamptz` | Fecha de la calificación. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`.

### analytics_costos

Costos y margen por orden. Margen = precio de repuestos − costo de repuestos − costo de mano de obra.

Migración: `20261207134130_analytics.sql`.

| Columna | Tipo | Descripción |
| --- | --- | --- |
| `organizacion` | `text` | Organización. |
| `numero_orden` | `text` | Número de la orden. |
| `precio_repuestos` | `numeric` | Precio de repuestos. |
| `costo_repuestos` | `numeric` | Costo de repuestos. |
| `costo_mano_obra` | `numeric` | Costo de mano de obra. |
| `margen` | `numeric` | Margen. |

**RLS:** `security_invoker = on`: cada tabla base pasa por la RLS de quien lee, y el `where` exige además `analytics.export`. Sin acceso para `anon`. Exige `analytics.export` y lee de `order_cost_summary`, así que sin `costs.view` devuelve 0 filas.
