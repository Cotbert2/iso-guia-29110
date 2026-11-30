# Modelo de datos de ISO-Guía 29110

Una evaluación registra cómo una organización o proyecto aplica una edición de una norma en una fecha determinada. Al abrirla, el sistema copia la lista vigente y deja sus respuestas pendientes. Así, la lista, el tablero y los reportes comparten el mismo conjunto de ítems, incluso si el administrador modifica después el catálogo.

![Diagrama entidad-relación del catálogo, las evaluaciones, las sesiones y los envíos de reportes](png/modelo-de-datos.png)

La propuesta usa PostgreSQL y las nueve entidades de la Tabla 5 de la *Guía de actividad proyecto final parcial 2*, sección 4.6, p. 7. Cuatro tablas adicionales representan las relaciones entre normas, las sesiones de usuario, el documento generado y el resultado del envío a cada destinatario. [Fuente editable del diagrama](puml/modelo-de-datos.puml)

## Convenciones comunes a las trece tablas

| Columna | Tipo en PostgreSQL | Regla |
| --- | --- | --- |
| `id` | `uuid PRIMARY KEY` | Identifica la fila también después de su baja. Todas las claves foráneas (FK) usan UUID. |
| `created_at` | `timestamp NOT NULL` | Fecha y hora de creación en UTC. |
| `updated_at` | `timestamp NOT NULL` | Comienza con la fecha de creación. La base lo actualiza en toda modificación, incluida la baja. |
| `deleted_at` | `timestamp NULL` | Comienza en `NULL`. Dar de baja una fila registra aquí el instante de eliminación lógica. |

Se usa el tipo SQL `timestamp` solicitado. En PostgreSQL equivale a `timestamp without time zone`. La base escribe los instantes como UTC con `statement_timestamp() AT TIME ZONE 'UTC'`. La API los serializa con el sufijo `Z` y la interfaz los presenta en la zona del usuario. La misma convención aplica a las fechas de sesión, respuesta, evaluación y envío. [Tipos de fecha y hora de PostgreSQL](https://www.postgresql.org/docs/current/datatype-datetime.html)

Las lecturas operativas aplican `deleted_at IS NULL` a cada tabla. Al asociar un hijo, el servicio comprueba los padres activos en la misma transacción y bloquea los que puedan darse de baja de forma concurrente. La baja de contenido marca su árbol y sus vínculos en lotes. La baja de una cuenta revoca sus sesiones. La baja de un sujeto oculta todas sus evaluaciones, reportes, respuestas y evidencias por la comprobación del sujeto, sin modificar los datos históricos. La baja de una evaluación oculta sus propios descendientes por la misma regla.

## Diccionario

Las tablas siguientes describen los campos de dominio además de las cuatro columnas comunes. En las claves compuestas se repite `standard_id` para que la base pueda comprobar que el apartado, el ítem y la evaluación pertenecen a la misma edición.

| Catálogo y acceso | Campos y restricciones |
| --- | --- |
| `standard_families` | `name`, `description`. El nombre identifica la familia en el catálogo activo. |
| `standards` | `family_id` → `standard_families`, `code`, `title`, `edition` de tipo texto para admitir enmiendas, `is_current`, `type`, `audience`, `purpose`, `introduction`, `profiles` (lista de textos), `main_content`, `sources` (lista JSONB de título y URL), `official_url`, `access_type` (gratuito, de pago o institucional). El tipo agrupa las partes en visión general, perfiles, evaluación y certificación, y guías. Una sola edición activa por combinación de familia, código y edición. A lo sumo una edición vigente por familia y código. |
| `standard_links` | `source_standard_id`, `target_standard_id` → `standards`. El par dirigido activo es único y sus extremos deben ser distintos. Permite navegar desde la ficha al mapa y a las partes relacionadas. |
| `sections` | `standard_id` → `standards`, `parent_id` opcional → `sections`, `type` (proceso, actividad, tarea o sección), `code`, `name`, `sort_order`. FK `(standard_id, parent_id)` → `sections` `(standard_id, id)`. El servicio valida que el árbol carezca de ciclos al mover un apartado. Código activo único por norma. |
| `items` | `standard_id`, `section_id`, `code`, `statement`, `expected_work_product`, `responsible_roles` (lista de roles de la práctica, p. ej., GP o LT), `sort_order`. FK `(standard_id, section_id)` → `sections` `(standard_id, id)`. Código activo único por norma. |
| `users` | `name`, `email`, `role` (Administrador, Evaluador o Consultor), `password_hash`. Correo normalizado único entre usuarios activos. La contraseña se verifica mediante un hash con sal y coste de cálculo. |
| `sessions` | `user_id` → `users`, `expires_at`. El ID identifica la sesión a revocar. El cierre actualiza `deleted_at`. |

| Evaluación e historial | Campos y restricciones |
| --- | --- |
| `assessment_subjects` | `type` (organización o proyecto), `name`, `team_size` entero positivo, `target_profile`. Cada sujeto puede tener evaluaciones sucesivas de una o varias normas. |
| `assessments` | `subject_id` → `assessment_subjects`, `standard_id` → `standards`, `evaluator_id` → `users`, `assessed_at`, `closed_at` opcional, `header_snapshot` JSONB (nombre y perfil del sujeto, identificador de familia (`family_id`), código (`standard_code`), edición y título de la norma, nombre del evaluador), `compliance_percentage` numérico entre 0 y 100 y `implementation_status`. Ambos resultados admiten `NULL` para el caso sin ítems aplicables. `evidence_complete` es un booleano obligatorio que indica si todos los ítems aplicables tienen respaldo y hay al menos un ítem aplicable. |
| `responses` | `assessment_id`, `standard_id`, `item_id`, `process_id` opcional, `position`, `item_snapshot` JSONB (código, enunciado, producto esperado, roles y ruta ordenada del apartado con sus nombres y códigos), `value` opcional, `notes`, `assignee_id` opcional → `users`, `assignee_name` copiado al responder, `answered_at`, `improvement_action`. Una fila por `(assessment_id, item_id)`. Las FK `(standard_id, assessment_id)`, `(standard_id, item_id)` y `(standard_id, process_id)` referencian `(standard_id, id)` en `assessments`, `items` y `sections` respectivamente. |
| `evidence` | `response_id` → `responses`, `type` (archivo o enlace), `description`. Para un archivo se guardan `s3_key`, `file_name`, `mime_type` y `size_bytes`. Para un enlace se guarda `external_url`. Un `CHECK` exige una sola ubicación del tipo correspondiente. Una respuesta admite varias evidencias. |

| Exportación y envío | Campos y restricciones |
| --- | --- |
| `reports` | `assessment_id` → `assessments`, `generated_by` → `users`, `format` (PDF o XLSX), `generated_at`, `report_data` JSONB. Se guarda el contenido que se exportó, incluidos fecha y responsable, para regenerar el adjunto de ese reporte. `request_key` UUID, única por usuario generador, identifica los reintentos de una misma operación. |
| `report_deliveries` | `report_id` → `reports`, `recipient_id` → `users`, `recipient_email` usado en ese envío, `status`, `attempt_count`, `attempted_at` opcional, `details` opcional. `lease_token` UUID y `lease_expires_at` timestamp identifican al emisor que tiene el envío reservado y el vencimiento de la reserva. Una fila por `(report_id, recipient_id)`. Una descarga directa puede tener cero envíos. |

Los pares `(standard_id, id)` referenciados se declaran `UNIQUE` sobre todas las filas para admitir FK compuestas. Los índices de unicidad del catálogo activo y del correo se aplican con `WHERE deleted_at IS NULL`. La unicidad de las respuestas, de la solicitud de reporte y de sus destinatarios abarca el historial completo.

## Lista, filtros e indicadores

1. Al iniciar una evaluación, una transacción `REPEATABLE READ` carga los apartados y los ítems activos de la edición en dos consultas, después de validar sujeto, edición y evaluador. El servicio recorre el árbol en memoria, fija el proceso y orden de cada ítem e inserta la evaluación y sus respuestas en bloque. Una norma organizada por secciones puede tener ítems cuyo `process_id` es nulo.
2. El valor inicial `NULL` significa «Pendiente de responder». Los valores registrados son C (Cumple), P (Cumple parcialmente), NC (No cumple) y NA (No aplica). Al responder se guardan responsable y fecha. RF-16 admite filtro por proceso, por respuesta o ambos, y mantiene el orden de la lista. RF-12 selecciona las filas P y NC con su acción de mejora. Quitar una respuesta en una evaluación abierta restablece su `value`, observación, responsable, fecha y acción a `NULL`, y da de baja sus evidencias en lote. La fila del ítem permanece activa. Se prohíbe su baja individual mientras la evaluación esté activa, para conservar T.
3. El cierre y las mutaciones de respuestas y evidencias toman primero el mismo bloqueo de la evaluación (`FOR UPDATE`), verifican que esté activa, abierta y que el sujeto esté activo, y recalculan los indicadores en la misma transacción. El cálculo usa **100 × (C + 0,5 × P) / (T − NA)**. T cuenta todos los ítems de la lista congelada, incluidos los pendientes. Los filtros nunca cambian T. Para un proceso se cuentan sus ítems. Para una organización se suman los conteos de la evaluación más reciente de cada parte antes de aplicar la fórmula.
4. La clasificación usa el valor sin redondear. Sin respuestas se presenta **No iniciado**, 0 %. Con respuestas y denominador positivo, los tramos son **En inicio** para valores menores que 40, **En progreso** desde 40 hasta menos de 80, **Casi conforme** desde 80 hasta menos de 100 y **Conforme** al alcanzar 100. La guía deja dos límites abiertos. Se propone **En inicio** si ya se respondió y el resultado es 0 %, y porcentaje y estado nulos, presentados como «Sin ítems aplicables», si todos los ítems se marcaron NA.
5. El tablero y el reporte muestran también `evidence_complete`. El servicio recoge los ID de las respuestas a ítems aplicables (incluye pendientes) y consulta en lote los `response_id` distintos con evidencia activa. Con 100 % y respaldo incompleto el resultado se muestra como **100 % · Conforme por porcentaje · Evidencia pendiente**. Solo 100 % con evidencia completa se presenta como listo para evaluación o auditoría, según la interpretación de la Tabla 4.
6. Cada medición posterior crea otra evaluación. El cierre protege sus respuestas, evidencias y resultados frente a edición. La cabecera y las fichas copiadas preservan la medición aunque el administrador dé de baja un apartado, la norma o su autor.

## Acceso por lotes sin JOIN SQL

Cada sentencia sobre los datos de la aplicación opera sobre **una tabla**, tanto en lecturas como en escrituras. La regla cubre SQL explícito, SQL generado por el ORM y las rutas administrativas y de trabajo en segundo plano. NestJS pagina primero las filas raíz según el orden de la vista, reúne sus identificadores distintos y consulta cada colección con `WHERE ... = ANY($1::uuid[])`. Asocia los resultados mediante mapas por ID. Las inserciones de múltiples filas usan `VALUES` y las bajas o actualizaciones comunes usan listas de ID. Se omiten lotes vacíos y relaciones que la vista no usa. Se dividen los conjuntos grandes en lotes acotados. Se deshabilitan la expansión automática de relaciones, la carga diferida y las cascadas del ORM que consulten o escriban registro por registro.

| Operación | Lecturas de dominio por página o lote |
| --- | --- |
| Catálogo y mapa (RF-01 a RF-04) | Familias activas, normas vigentes de las familias y, para el mapa, vínculos de las partes seleccionadas. La ficha lee sus fuentes y enlace de la misma fila. Los títulos de normas relacionadas que falten se recuperan en un único lote. |
| Lista y brechas (RF-06, RF-08, RF-12, RF-16) | Un sujeto y una evaluación activos y accesibles, una página de respuestas filtradas y, si la pantalla las muestra, un lote de evidencias para toda la página. Los nombres y enunciados provienen de los datos congelados. |
| Tablero e historial (RF-09 a RF-11, RF-14) | Se resuelven los sujetos activos autorizados en lote. El historial pagina sus evaluaciones activas por `(assessed_at DESC, id DESC)`. El tablero toma **primero** la última evaluación activa de cada `(subject_id, `family_id` y `standard_code` de `header_snapshot`)` mediante `DISTINCT ON` en `assessments`, con `assessed_at DESC, id DESC` como desempate dentro de cada grupo. Se pagina ese conjunto antes de cargar sus respuestas. El total general recorre todos los grupos seleccionados por lotes, con una misma instantánea `REPEATABLE READ`, y suma los conteos agrupados en `responses` por `assessment_id`, `process_id` y `value`. |
| Exportación y correo (RF-13, RF-17) | Se comprueban sujeto y evaluación activos y autorización. Se cargan respuestas y evidencias en lotes dentro de una misma instantánea. Para descargar o reenviar un reporte existente, o consultar sus resultados, se comprueba además que el reporte esté activo y pertenezca a esa evaluación. Una sola consulta a usuarios resuelve los destinatarios seleccionados. El resultado por usuario se lee de envios_reporte por `report_id`. |

Para pedir los pendientes de un proceso y sus evidencias, la segunda sentencia recibe los ID devueltos por la primera. El tamaño de la página cambia la cantidad de filas, mientras que se mantienen dos lecturas de detalle.

```sql
SELECT id, position, item_snapshot, value, improvement_action
FROM responses
WHERE assessment_id = $1 AND process_id = $2
  AND value IS NULL AND deleted_at IS NULL
ORDER BY position, id
LIMIT $3;

SELECT id, response_id, type, description, file_name, external_url
FROM evidence
WHERE response_id = ANY($1::uuid[]) AND deleted_at IS NULL
ORDER BY response_id, created_at, id;
```

Para un valor registrado se usa `value = $n`. «Todos» omite ese predicado. Las páginas siguientes añaden un cursor `(position, id)`. Se proponen índices activos en respuestas `(assessment_id, position, id)` y `(assessment_id, process_id, value, position, id)`, evidencias `(response_id)`, evaluaciones `(subject_id, assessed_at DESC, id DESC)`, apartados e items `(standard_id, sort_order)` y envios_reporte `(report_id)`.

**Criterio de verificación.** En las pruebas de integración se captura el SQL emitido por el servicio y el ORM al consultar, guardar, dar de baja, exportar y procesar envíos. Se comprueba que cada sentencia acceda a una tabla y carezca de uniones explícitas o implícitas, incluso en actualizaciones. Para una misma página con uno y con cincuenta ítems o destinatarios dentro del límite de lote debe mantenerse el número de lecturas por colección. El tiempo objetivo de RNF-04 se mide en el equipo de laboratorio.

## Sesiones, evidencias y entrega de reportes

**JWT Bearer.** Tras verificar la contraseña, la API crea la sesión y firma un JWT con `sub` (usuario), `sid` (sesión), `iss`, `aud`, `iat` y `exp`. El cliente lo presenta por HTTPS mediante `Authorization: Bearer <JWT>`. La API verifica la firma con un algoritmo configurado, emisor, audiencia y expiración. A continuación comprueba la sesión activa, su vencimiento y su correspondencia con `sub`, y lee el rol vigente del usuario activo. Son dos consultas puntuales independientes del número de objetos solicitados. El administrador gestiona contenido y usuarios, el evaluador registra evaluaciones y exporta o envía sus reportes, y el consultor accede a la biblioteca. Para operaciones sobre una evaluación se valida el permiso del actor. La consulta del historial y de reportes usa la cabecera y los nombres conservados, con independencia del estado actual de la norma y del autor histórico. [RFC 6750](https://www.rfc-editor.org/rfc/rfc6750) · [RFC 8725](https://www.rfc-editor.org/rfc/rfc8725)

**Evidencias en Amazon S3.** El bucket privado del despliegue contiene los archivos de evidencia. Cada archivo usa una clave estable generada por la aplicación. Antes de cargar o descargar, la API comprueba permiso sobre el sujeto y la evaluación activos, valida que la respuesta activa pertenece a esa evaluación y, al descargar, que la evidencia activa pertenece a esa respuesta. La confirmación de una carga vuelve a comprobar estas condiciones y el estado abierto bajo el bloqueo de la evaluación. El objeto debe estar cargado antes de confirmar su fila. Una carga provisional que quede sin fila se limpia tras expirar. El listado lee los metadatos en PostgreSQL y el acceso autorizado al archivo puede usar una URL temporal. Los enlaces a documentos de la biblioteca permanecen en la ficha de la norma.

**Un correo por destinatario.** El evaluador selecciona uno o más usuarios registrados y el formato. La API comprueba sus permisos y la vigencia del sujeto y la evaluación, deduplica los ID y valida en lote la selección completa. En una transacción guarda el contenido del reporte y una fila pendiente por destinatario. Una repetición con la misma clave, evaluación, formato y selección recupera el resultado anterior. Cambiar alguno de esos datos con la misma clave genera un conflicto.

El emisor reserva filas pendientes en lotes con `FOR UPDATE SKIP LOCKED`. En la misma transacción las cambia a «En proceso», incrementa `attempt_count` y asigna `lease_token` y `lease_expires_at`. Antes de enviar, vuelve a verificar por lotes que el reporte, la evaluación y el sujeto sigan activos, que el solicitante conserve el permiso de envío y que cada destinatario siga activo con la dirección seleccionada. Si falla una validación, registra el motivo y detiene el envío afectado. Genera un adjunto por reporte para el lote y envía un mensaje individual a cada dirección.

El resultado se escribe solo si la fila sigue «En proceso» con el token de reserva de ese emisor y la reserva vigente (actualización condicional o CAS). Los estados finales son «Enviado» cuando SMTP acepta el mensaje, «Fallido» ante un fallo confirmado e «Indeterminado» ante una confirmación perdida. Un proceso de recuperación marca «Indeterminado» en reservas vencidas con la misma comprobación de estado, token y vencimiento. Un reintento puede reclamar fallos confirmados con una nueva reserva. Los casos indeterminados quedan para revisión y así se evita repetir un correo que SMTP pudo haber aceptado.
