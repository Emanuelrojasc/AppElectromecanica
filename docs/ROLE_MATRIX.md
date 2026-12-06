# Matriz de roles y permisos

Permisos de los seis roles de sistema que cada organización recibe al crearse. La fuente de verdad es la
función `private.seed_system_roles()` de la migración `permissions_roles` (paso 10); esta tabla es una copia
para leer. Si cambia la semilla, actualice este documento en el mismo commit.

## Roles de sistema

| `system_key` | Nombre | Alcance | Permisos |
| --- | --- | --- | --- |
| `admin` | Administrador / Jefatura | interno | 27 |
| `leader` | Líder de mantenimiento | interno | 17 |
| `control` | Control de cuadrillas y cotizaciones | interno | 6 |
| `technician` | Técnico | interno | 2 |
| `client_manager` | Jefe del cliente | cliente | 6 |
| `client_responsible` | Responsable designado del cliente | cliente | 5 |

## Matriz

✓ = el rol de sistema tiene el permiso al crearse la organización.

| Código | Descripción | Alcance | `admin` | `leader` | `control` | `technician` | `client_manager` | `client_responsible` |
| --- | --- | --- | :-: | :-: | :-: | :-: | :-: | :-: |
| `users.manage` | Invitar y administrar usuarios y sus roles | interno | ✓ |  |  |  |  |  |
| `roles.manage` | Editar los permisos de los roles | interno | ✓ |  |  |  |  |  |
| `org.settings` | Configurar la organización (GPS, umbrales, logo, avisos) | interno | ✓ |  |  |  |  |  |
| `preventive.settings` | Editar los días de anticipación de preventivos | interno | ✓ | ✓ |  |  |  |  |
| `clients.view` | Ver clientes, sedes y contactos | interno | ✓ | ✓ | ✓ |  |  |  |
| `clients.edit` | Crear y editar clientes, sedes y contactos | interno | ✓ | ✓ |  |  |  |  |
| `equipment.view` | Ver todos los equipos de la organización | interno | ✓ | ✓ | ✓ |  |  |  |
| `equipment.edit` | Crear y editar equipos y componentes | interno | ✓ | ✓ |  |  |  |  |
| `templates.edit` | Editar catálogos, plantillas y procedimientos (borradores) | interno | ✓ | ✓ |  |  |  |  |
| `safety.approve` | Aprobar versiones de procedimientos de seguridad | interno | ✓ |  |  |  |  |  |
| `orders.create` | Crear y cancelar órdenes | interno | ✓ | ✓ |  |  |  |  |
| `orders.assign` | Asignar cuadrillas y programar órdenes | interno | ✓ | ✓ | ✓ |  |  |  |
| `orders.execute` | Ejecutar las órdenes asignadas | interno | ✓ | ✓ |  | ✓ |  |  |
| `orders.view_all` | Ver todas las órdenes de la organización | interno | ✓ | ✓ | ✓ |  |  |  |
| `corrective.create` | Crear órdenes correctivas | interno | ✓ | ✓ |  |  |  |  |
| `quotes.create` | Crear cotizaciones | interno | ✓ | ✓ | ✓ |  |  |  |
| `quotes.send` | Enviar cotizaciones al cliente | interno | ✓ | ✓ | ✓ |  |  |  |
| `fault_reports.manage` | Gestionar y convertir reportes de falla | interno | ✓ | ✓ |  |  |  |  |
| `costs.view` | Ver costos internos y márgenes | interno | ✓ |  |  |  |  |  |
| `parts.view_cost` | Ver el costo unitario de repuestos | interno | ✓ |  |  |  |  |  |
| `expenses.create` | Registrar viáticos propios | interno | ✓ | ✓ |  | ✓ |  |  |
| `expenses.approve` | Aprobar o rechazar viáticos | interno | ✓ | ✓ |  |  |  |  |
| `expenses.export` | Exportar viáticos | interno | ✓ |  |  |  |  |  |
| `complaints.manage` | Gestionar reclamos | interno | ✓ |  |  |  |  |  |
| `reports.view_all` | Ver todos los informes de la organización | interno | ✓ | ✓ |  |  |  |  |
| `analytics.export` | Ver dashboards y exportar analítica | interno | ✓ |  |  |  |  |  |
| `imports.run` | Importar clientes, sedes, contactos y equipos | interno | ✓ |  |  |  |  |  |
| `portal.view` | Ver equipos, historial e informes del propio cliente | cliente |  |  |  |  | ✓ | ✓ |
| `portal.quotes` | Ver las cotizaciones del propio cliente | cliente |  |  |  |  | ✓ |  |
| `quotes.approve` | Aprobar o rechazar cotizaciones del propio cliente | cliente |  |  |  |  | ✓ |  |
| `work.accept` | Dar el recibido de trabajos | cliente |  |  |  |  |  | ✓ |
| `fault_reports.create` | Reportar fallas | cliente |  |  |  |  | ✓ | ✓ |
| `ratings.create` | Calificar servicios | cliente |  |  |  |  | ✓ | ✓ |
| `complaints.create` | Presentar reclamos | cliente |  |  |  |  | ✓ | ✓ |

## Cómo se cambia

- **Pantalla:** `/settings/roles`, solo para quien tiene `roles.manage` en la organización activa. Ahí se crean
  roles propios (nombre y alcance) y se marcan o desmarcan permisos con "Guardar permisos".
- **Alcance:** un rol `interno` solo recibe permisos internos y un rol `cliente` solo permisos de cliente. La
  pantalla filtra la lista por el alcance del rol y la base lo exige con el trigger `check_role_scope`
  (`MM006`, se muestra como conflicto).
- **Roles de sistema:** se pueden ajustar sus permisos, pero no desactivar ni renombrar (`MM010`). Los roles
  propios sí se pueden desactivar.
- **Efecto inmediato:** `has_permission()` y las políticas RLS leen `role_permissions` en cada consulta; un
  permiso desmarcado deja de valer en la siguiente solicitud del usuario.
- **Auditoría:** cada alta, cambio o desactivación en `roles`, `role_permissions` y `user_roles` queda en
  `audit_logs` (trigger `audit_row_change`), visible para quien tiene `users.manage`.
- **Organizaciones nuevas:** reciben siempre la semilla de esta tabla, sin importar los cambios hechos en otras
  organizaciones.
