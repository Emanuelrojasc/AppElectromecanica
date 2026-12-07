# Gobierno de los procedimientos de seguridad

Este documento explica cómo se redactan, aprueban y usan los procedimientos de seguridad en My Maintenance Intelligence. Va dirigido a las jefaturas, a las personas que aprueban procedimientos y a quien administra la organización en el sistema.

El sistema guía y registra. No decide si un trabajo es seguro.

## Roles

- **Redacción.** Quien tiene el permiso `templates.edit` (por defecto, los roles administrador y líder) crea procedimientos y borradores de versión: riesgos declarados y pasos con su tipo, si son críticos, si piden evidencia y qué respuesta esperan.
- **Aprobación.** Solo quien tiene el permiso `safety.approve` (por defecto, el rol administrador) aprueba una versión. La empresa debe asignar este permiso únicamente a una persona competente que ella misma designe para esa responsabilidad.
- **Ejecución.** El técnico ve y responde los pasos de la versión aprobada que se copió a su orden. No puede cambiarlos.
- La base de datos aplica estas reglas: un usuario sin `safety.approve` que intenta aprobar recibe un error (`MM012`), aunque use la API directamente.

## Versionado

- Cada procedimiento tiene versiones numeradas. Una versión nace como **borrador** y solo así se puede editar.
- Al aprobar un borrador, el sistema registra quién lo aprobó y cuándo, y retira automáticamente la versión aprobada anterior. Solo hay una versión aprobada por procedimiento.
- Una versión aprobada o retirada no se edita: ni sus pasos, ni sus riesgos, ni su número (`MM010`). Para cambiarla, cree un borrador nuevo y apruébelo.
- Cada orden de trabajo guarda una copia de los pasos que estaban vigentes al crearla. Cambiar el procedimiento después no altera las órdenes ya creadas.

## Procedimientos de ejemplo

- El sistema incluye procedimientos de ejemplo marcados con el texto **"EJEMPLO – NO APROBADO"**. Sirven como punto de partida para redactar los propios, no como procedimientos listos para usar.
- Un ejemplo solo se puede usar en órdenes si la organización tiene activada la opción `allow_example_procedures`. Si está desactivada, el sistema nunca lo ofrece, aunque esté aprobado.
- En producción esa opción debe estar desactivada. Antes de trabajar con clientes reales, la empresa debe aprobar sus propias versiones, revisadas por su persona competente.

## Pasos críticos

- Un paso marcado como **crítico** bloquea el avance: la orden no puede iniciarse hasta que ese paso esté respondido, con su evidencia si la pide (por ejemplo, la foto del bloqueo y etiquetado).
- Use pasos críticos para los controles sin los cuales no se debe trabajar: bloqueo y etiquetado (LOTO), verificación de ausencia de tensión, permisos de trabajo.
- El trabajo en equipos energizados solo procede con la autorización de una persona calificada designada por la empresa. El procedimiento debe exigir esa autorización como paso crítico con evidencia.

## Detener trabajo

- Cualquier técnico puede y debe **detener el trabajo** si encuentra una condición insegura, si un control crítico no se puede cumplir o si el sitio no coincide con lo que dice el procedimiento.
- Al detener, el técnico registra el motivo en la orden y avisa a su líder. La orden queda detenida hasta que una persona responsable revise la situación y decida cómo seguir.
- Si el riesgo no se puede controlar en el sitio, el caso se escala a la jefatura y al cliente. Ninguna meta de tiempo justifica continuar.

## Responsabilidad

El software no certifica la seguridad; la empresa es responsable de sus procedimientos.

Cada empresa debe redactar, revisar y aprobar sus procedimientos según su análisis de riesgos y la normativa aplicable, capacitar a su personal y supervisar que se cumplan. My Maintenance Intelligence solo registra lo que la empresa define y lo que el personal responde.
