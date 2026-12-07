# My Maintenance Intelligence — Documento de requisitos del producto (PRD)

Versión 1 · diciembre de 2026 · fuente: `blueprints/my-maintenance-intelligence/blueprint.md` §1 y los
documentos originales en `docs/source/`.

## Visión

My Maintenance Intelligence (MMI) es una plataforma web *mobile-first* y multiempresa para empresas de
mantenimiento electromecánico de Costa Rica. Cada empresa administra a sus clientes finales, sus sedes y
sus equipos: primero transformadores de media tensión y después UPS, plantas eléctricas, aires
acondicionados y chillers.

En campo, la cuadrilla ejecuta órdenes preventivas y correctivas desde el teléfono:

1. Sigue un procedimiento de seguridad versionado y bloqueante.
2. Completa el checklist con mediciones validadas por rango.
3. Toma fotos con GPS según la política de la empresa.
4. Registra repuestos, viáticos y observaciones.
5. Cierra la orden y recoge la firma del cliente.

El sistema genera un informe PDF inmutable con el logo de la empresa y se lo envía al cliente.

El cliente final tiene un portal propio en el que solo ve los datos de su `client_id`: historial y
tendencias de sus equipos, cotizaciones por aprobar, trabajos por recibir, reportes de falla,
calificaciones y reclamos.

La jefatura ve costos internos y márgenes que ningún otro rol puede leer, ni por la interfaz ni por una
llamada directa a la base de datos. También controla la vida útil de componentes y exporta vistas en
español para Power BI.

El superadministrador de plataforma vende MMI como SaaS y da de alta cada empresa con su propio remitente
de correo. La primera empresa cliente atiende a unos 110 clientes finales.

## Usuarios

| Persona                                     | Qué viene a hacer                                                                                   | Frecuencia                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------- |
| Superadministrador de plataforma            | Crear organizaciones y configurar su remitente de correo                                            | Al dar de alta una empresa |
| Administrador / Jefatura                    | Configurar la organización, usuarios y roles; revisar costos, gastos, vida útil, reclamos y analítica | Diaria                     |
| Líder de mantenimiento / Jefe de cuadrilla  | Plantillas, órdenes, correctivos, cotizaciones, aprobación de gastos y preventivos sugeridos        | Diaria                     |
| Control de cuadrillas y cotizaciones        | Asignar cuadrillas, cotizar y pedir aprobación, sin ver costos                                      | Diaria                     |
| Técnico                                     | Ejecutar sus órdenes: seguridad, checklist, fotos, repuestos, viáticos, cierre y firma              | Diaria, en campo           |
| Jefe del cliente                            | Ver equipos e informes de su empresa, aprobar cotizaciones, reportar fallas y calificar             | Semanal                    |
| Responsable designado del cliente           | Dar el recibido de trabajos, reportar fallas y calificar                                            | En cada visita             |

Los permisos de cada rol de sistema están en `docs/ROLE_MATRIX.md`. Cada organización puede editar sus
roles, pero el catálogo de permisos es fijo.

## Alcance v1

1. **Aislamiento.** Separación por organización y por cliente aplicada con RLS en Postgres y probada con
   pgTAP en cada tabla.
2. **Permisos granulares.** Catálogo fijo de permisos, roles editables por organización y una sola
   función `has_permission`.
3. **Clientes y equipos.** Clientes, sedes, contactos y equipos con datos de placa, que se pueden cargar
   desde Excel o CSV con validación fila por fila.
4. **Plantillas versionadas.** Plantillas de checklist y procedimientos de seguridad con versiones. Cada
   orden guarda una copia (snapshot) inmutable.
5. **Órdenes.** Órdenes multiequipo de una misma sede, con una máquina de estados validada en la base de
   datos.
6. **App del técnico.** Seguridad previa bloqueante, checklist con validación de rango, fotos comprimidas
   con GPS, borrador local, firma y cierre validado.
7. **Informe PDF.** Un informe inmutable por orden, en el idioma del contacto principal, enviado por
   correo y descargable en el portal.
8. **Comercial.** Cotizaciones con PDF y aprobación del cliente, autorización directa, repuestos y mano de
   obra. Los costos solo se ven con `costs.view`.
9. **Extensiones.** Viáticos vinculados a la orden con aprobación (nadie aprueba lo propio), vida útil de
   componentes, calificaciones y reclamos.
10. **Analítica.** Dashboards, vistas `analytics_*` en español para Power BI y exportaciones CSV y XLSX que
    respetan la organización y los permisos.

## Fuera de alcance

| No se construye                                  | Por qué no ahora                                                                         | Revisar cuando                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| App nativa (App Store / Play Store)              | La PWA instalable cubre cámara, GPS y pantalla de inicio                                 | El piloto pida una capacidad que la PWA no puede dar                  |
| Modo offline completo con sincronización         | Resolver conflictos multiusuario es un subsistema propio; v1 trae borrador local y reintento de fotos | Más del 20 % de las órdenes del piloto queden sin enviar por conectividad |
| QR por equipo                                    | `equipment.internal_code` ya existe; la impresión y lectura no se validaron con usuarios | La empresa etiquete físicamente sus equipos                           |
| OCR de facturas de viáticos                      | Precisión variable y costo por documento                                                 | El volumen supere lo que la jefatura revisa a mano                    |
| Factura electrónica de Hacienda o contabilidad   | Requiere certificación y un proveedor fiscal; `billing_records` es un registro no fiscal | La empresa pida emitir comprobantes desde MMI                         |
| Firma digital certificada                        | La firma en pantalla es una imagen y la interfaz lo dice                                 | Un cliente exija firma con validez legal reforzada                    |
| WhatsApp / YCloud                                | `notifications.channel` está preparado, pero el canal no se implementa                   | El correo deje de bastar para avisos urgentes                         |
| Inventario y existencias                         | El catálogo de repuestos no lleva stock                                                  | La empresa necesite controlar bodega                                  |
| IA predictiva o voz a texto propio               | No hay datos históricos suficientes; el dictado lo da el teclado del teléfono            | Haya 12 meses de mediciones en producción                             |
| Cobro de suscripción de la plataforma            | El desarrollador factura por fuera; `organizations.plan` es solo texto                   | Haya más de 5 organizaciones pagando                                  |
| Landing de marketing                             | `/` redirige a `/login` o al panel                                                       | Se lance una campaña comercial pública                                |
| Asesoría legal o de seguridad ocupacional        | El software documenta y aplica un flujo; no sustituye la evaluación de riesgos, el LOTO físico ni la supervisión SST | Nunca dentro del producto (ver `docs/SAFETY_GOVERNANCE.md`) |

## Métricas

| Métrica                                                                  | Meta                                                   | Cómo se mide                                                                                                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fugas entre organizaciones o clientes                                    | 0 filas en toda la matriz pgTAP                        | `pnpm db:test` (archivos `supabase/tests/database/*.test.sql`, sobre todo 90, 91 y 92)                                                                                        |
| Órdenes del piloto cerradas en la app con informe PDF                    | 100 % de las órdenes del piloto                        | `select count(*) filter (where report_pdf_path is not null)::numeric / count(*) from work_orders where status in ('pending_acceptance','accepted')`                           |
| Pasos críticos de seguridad omitidos                                     | 0 órdenes `in_progress` con pasos críticos sin respuesta | Prueba pgTAP `13_state_machine.test.sql` y consulta de auditoría sobre `work_order_status_history`                                                                          |
| Fotos con `gps_status <> 'ok'` en organizaciones con política `required` | 0                                                      | `select count(*) from work_order_photos p join organizations o on o.id = p.organization_id where o.gps_policy = 'required' and p.gps_status <> 'ok'`                         |
| Cotizaciones aprobadas en el portal, sin papel                           | Al menos 80 % de las cotizaciones aprobadas del piloto | `quote_approvals` con `decision = 'approved'` frente a `quotes.status = 'approved'`                                                                                           |

No hay fechas comprometidas. La prioridad declarada del dueño es la calidad antes que la velocidad; el
orden de construcción sigue las dependencias.
