# Modelo de datos y transiciones — Slice 2

Diseño sobre `apps/api/migrations/0001_initial.sql` y 0002–0005. No se aplicó SQL durante
la planificación. Las ampliaciones se materializarán en 0006, conforme a
[migration-0006.md](contracts/migration-0006.md). Identificadores UUID, tiempos Unix UTC
en SQL e ISO8601 en HTTP; moneda PEN e importes enteros de céntimos (1..100000000).
`dueAt` admite ISO con zona explícita; UI presenta America/Lima. No genera vencimientos automáticos.

## Propiedad y relaciones

```mermaid
erDiagram
  REQUEST ||--o| AGREEMENT : origina
  AGREEMENT ||--|{ AGREEMENT_VERSION : conserva
  AGREEMENT_VERSION ||--o{ ACCEPTANCE : recibe
  AGREEMENT ||--|| DELIVERY : seguimiento
  AGREEMENT ||--|| PAYMENT : seguimiento
  AGREEMENT ||--o{ CANCELLATION : decisiones
  PAYMENT ||--o{ PAYMENT_REPORT : revisiones
  PAYMENT_REPORT ||--o{ PAYMENT_EVENT : historial
  PAYMENT ||--o| REFUND : devolucion_total
  MEDIA ||--|| FINANCIAL_MEDIA_LINK : contexto_privado
  PAYMENT_REPORT }o--|| MEDIA : comprobante
  REFUND }o--|| MEDIA : comprobante
  PAYMENT_DETAILS }o--o| MEDIA : qr
```

`agreements` posee solicitudes/acuerdos/versiones/aceptaciones/entrega/cancelación.
`payments` posee instrucciones/pagos/reportes/eventos/reembolso y relaciones financieras de
medios. Infraestructura común posee metadata/objetos. Trust posee incidentes y permisos;
notifications avisos/outbox; administration auditoría/idempotencia. Coordinación mediante
puertos, no repositorios privados ajenos.

## Tablas reutilizadas de M04

| Tabla                    | Campos e invariantes relevantes                                                                                                                    | Ampliación necesaria                                                                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| agreements_requests      | id, listing_id, buyer_id, seller_id, status PENDING/CONTINUE/REJECTED, created_at/resolved_at; participantes distintos                             | lock_version default1; nuevos índices buyer/seller por fecha; checks de actor/oferta/elegibilidad transaccionales                                                                                                        |
| agreements_agreements    | id, request_id UNIQUE, listing_id, buyer_id/seller_id, status, current_version, lock_version, created_at/updated_at; FK diferida a versión vigente | Sin renombrar ni rehacer. Cerrojo común para cualquier cambio de los tres ejes y devolución                                                                                                                              |
| agreements_versions      | PK agreement_id/version, amount_cents, currency, conditions, due_at, created_by/created_at; inmutable                                              | Validaciones longitud/importe/autor en guardas y triggers; nuevas versiones solo PENDING_ACCEPTANCE                                                                                                                      |
| agreements_acceptances   | PK agreement_id/version/user_id, accepted_at; solo participante y vigente; inmutable                                                               | Idempotencia + rechazo de aceptación sobre versión sustituida                                                                                                                                                            |
| agreements_deliveries    | PK agreement_id, fulfilled_by/at, received_by/at; recepción exige cumplimiento                                                                     | Estado derivado de timestamps. Mutaciones incrementan lock del acuerdo; actores vendedor/comprador respectivos                                                                                                           |
| agreements_cancellations | id, agreement_id, requested_by, reason, status REQUESTED/ACCEPTED/REJECTED, resolved_by/at, created_at                                             | mode UNILATERAL/MUTUAL, lock_version, agreement_version, agreement_lock_snapshot, payment_lock_snapshot, payment_status_snapshot, source_report_version y source_amount_cents nullable; índice único propuesta pendiente |

Primera versión se crea con acuerdo+entrega PENDING+registro pago UNREPORTED en una unidad
de operación con FK diferida. CONTINUE no crea un acuerdo sin condiciones. La disponibilidad
se verifica en solicitar, resolver CONTINUE y crear primeras condiciones; una oferta retirada
después no invalida historia existente.

Datos estructurados de solicitud: listingId e identidad derivada, sin mensajes encadenados.
El importe propuesto pertenece a primera versión, no a una conversación libre.

## Tablas reutilizadas de M05

| Tabla            | Campos actuales                                                                                                                           | Ampliación / semántica                                                                                                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| payments_details | id, owner_id, method YAPE/PLIN/TRANSFER, holder_name, destination_encrypted, key_version, active, created_at                              | qr_media_id nullable FK media_objects, lock_version default1, updated_at backfill created_at. Edición con CAS; destino se cifra; DELETE HTTP desactiva, no borra                                           |
| payments_records | id, agreement_id UNIQUE, receiver_id, status UNREPORTED/REPORTED/OBSERVED/RECEIVED, received_by/at, lock_version, created_at              | confirmed_report_version nullable, validado contra reporte del mismo pago por trigger. Sin cambiar CHECK de status                                                                                         |
| payments_reports | PK payment_id/report_version, reporter_id, amount_cents, method, paid_at, reference, evidence_id, created_at; inmutable                   | payment_details_id nullable para legado, details_version, details_snapshot_encrypted, snapshot_key_version, clarification nullable. Nuevos reportes exigen snapshot completo y evidencia propia/contextual |
| payments_events  | id, payment_id, event_type REPORTED/OBSERVED/RECEIVED/CLARIFIED, actor_id, report_version, reason, created_at; inmutable                  | Nuevos triggers actor/revisión/motivo; no agregar eventos de devolución aquí ni renombrar RECEIVED                                                                                                         |
| payments_refunds | id, payment_id, amount_cents, reason, status REPORTED/CONFIRMED/DISPUTED, evidence_id, reported_by, confirmed_by, created_at/confirmed_at | lock_version, source_report_version, source_payment_status y cancelled_agreement_version. UNIQUE payment_id para un reembolso total por operación; nuevos reportes exigen evidencia no nula                |

### Proyecciones del dominio/HTTP

- Pago: SQL `RECEIVED` ↔ `CONFIRMED`. El resto de valores coinciden. `received_by/at`
  conserva al receptor real y `confirmed_report_version` fija la revisión reconocida.
- Devolución: ausencia → `NONE`; SQL `REPORTED` → `REPORTED`, SQL `CONFIRMED` → `REFUNDED`.
  `DISPUTED` legado se expone como `DISPUTED` de solo lectura, nunca como REFUNDED; no se
  crean ni resuelven esos estados por automatismo en este corte.
- Entrega: sin fulfilled_at →PENDING; fulfilled_at y no received_at →FULFILLMENT_REPORTED;
  ambos →RECEIPT_CONFIRMED. No se añade columna redundante de estado.
- Fin de operación y fin financiero son distintos: CANCELLED + pago REPORTED + devolución
  REFUNDED es combinación válida y no se transforma en pago CONFIRMED ni acuerdo COMPLETED.

El reporte confirmado se obtiene de `confirmed_report_version`, no max() a posteriori.
Para datos anteriores a 0006, backfill desde evento RECEIVED relacionado; si falta o hay
ambigüedad, la migración exige revisión de datos, nunca inventa una confirmación.
Nuevas operaciones siempre generan referencias completas. No hay datos M04/M05 de prueba
en las semillas base; la migración no debe asumir que una base real está vacía.

## Relaciones nuevas mínimas

### payments_media_links

`media_id` PK/FK media_objects; `purpose` PAYMENT_PROOF/REFUND_PROOF/PAYMENT_QR;
`agreement_id` FK nullable, `payment_details_id` FK nullable, `created_at`.

- PROOF: agreement_id obligatorio desde staging; detalle null. Owner comprador para
  PAYMENT_PROOF y vendedor para REFUND_PROOF. Referencia misma operación en claim.
- QR: agreement_id null; owner receptor; payment_details_id se vincula al crear/editar medio.
  Claim no autoriza lectura de QR por el endpoint genérico de evidencias.
- `media_objects.context='PAYMENT'`, `visibility='PRIVATE'`, state STAGED/CLAIMED/ABANDONED.
  El objeto R2 es privado incluso en los casos PROFILE/LISTING servidos públicamente por
  vínculos contextuales; visibility expresa almacenamiento, no sustituye política de entrega.
- Pjpeg se normaliza a image/jpeg. MIME almacenado JPEG/PNG/WebP/PDF; QR excluye PDF.
  Size 1..5000000 y hash SHA256. Sin objectKey en DTO ni ACL enviada por cliente.

### payments_refund_events

`id` UUID PK, `refund_id` FK, `event_type` REPORTED/REFUNDED, `actor_id` FK,
`created_at`; append-only, índice (refund_id,created_at,id). Motivo y comprobante inicial
se preservan en refunds; el evento no contiene destino de cobro ni bytes.

### agreements_operation_guards

Registro persistente de precondiciones usado por el coordinador: `operation_id` UUID PK,
`agreement_id` FK nullable durante primer acuerdo, `request_id` FK nullable, `actor_id` FK,
`actor_session_id` FK users_sessions, `actor_auth_version` INTEGER NOT NULL,
`action` allowlist, `expected_agreement_version`, `expected_request_version`,
`expected_payment_version`, `expected_report_version`, `target_version`,
`target_id`, `created_at`; nulos solo según acción. Triggers validan combinaciones y abortan
con códigos estables; no es una simple tabla que se inserta sin verificar.

La guarda es propiedad de agreements como contexto raíz; el módulo payments aporta
mediante su contrato público las precondiciones/fragmentos de guardas financieras y mutaciones.
No se amplía el CHECK de `administration_mutation_guards` del Slice1.

## Privacidad ADMIN sin nueva tabla

Se reutilizan `trust_incidents.target_agreement_id` y `trust_incident_access`, cuya asignación
debe estar vigente, justificada y corresponder al actor ADMIN con MFA. El lector público
de trust resuelve esta autorización en cada descarga; no se le da acceso a QR o destino.
El corte no implementa un panel de asignación ni admite autovinculación. Índice adicional
de incidentes por target_agreement_id facilita la consulta sin abrir una API pública.

## Estados y transiciones con precondiciones

| Acción                       | Actor / origen                                                             | Resultado atómico                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Continuar/rechazar solicitud | seller, PENDING, request CAS                                               | CONTINUE/REJECTED, auditoría/aviso; no aceptar acuerdo                                                            |
| Crear condiciones            | participante, solicitud CONTINUE sin acuerdo                               | Acuerdo PENDING_ACCEPTANCE v1 + versión/entrega/pago; FK diferida y unicidad                                      |
| Versionar                    | participante, PENDING_ACCEPTANCE, lock vigente                             | Versión N+1, current_version nuevo, sin trasladar aceptaciones                                                    |
| Aceptar                      | participante, versión vigente pendiente                                    | Inserta aceptación única; segunda sobre misma versión →ACCEPTED                                                   |
| Reportar/aclarar pago        | buyer, ACCEPTED, UNREPORTED/OBSERVED                                       | Report N+1, snapshot/claim, evento, REPORTED; no confirmar dinero                                                 |
| Observar                     | seller, ACCEPTED, REPORTED y revisión vigente                              | OBSERVED con motivo, sin alterar entrega                                                                          |
| Confirmar dinero             | seller, ACCEPTED, REPORTED y revisión vigente                              | SQL RECEIVED, actor/fecha/revisión, sin marcar entrega                                                            |
| Cumplimiento                 | seller, ACCEPTED, entrega PENDING                                          | FULFILLMENT_REPORTED, no recepción automática                                                                     |
| Recepción                    | buyer, ACCEPTED, cumplimiento previo                                       | RECEIPT_CONFIRMED, sin confirmar dinero                                                                           |
| Completar                    | participante, ACCEPTED+CONFIRMED+RECEIPT_CONFIRMED                         | COMPLETED; nunca si cancelado                                                                                     |
| Cancelar unilateral          | participante, PENDING_ACCEPTANCE/ACCEPTED, pago≠CONFIRMED, entrega=PENDING | cancellation ACCEPTED modeUNILATERAL, actor/fecha/motivo, CANCELLED; preserva pago                                |
| Proponer anulación           | participante, pending/accepted                                             | REQUESTED modeMUTUAL con snapshot, sin cambiar acuerdo; una pendiente por acuerdo                                 |
| Aceptar anulación            | contraparte, misma propuesta vigente sin cambios de snapshot               | cancellation ACCEPTED, CANCELLED aun con dinero confirmado/entrega informada; fija revisión/importe de referencia |
| Rechazar anulación           | contraparte, propuesta REQUESTED                                           | REJECTED sin cancelar; no borrar historia                                                                         |
| Reportar devolución total    | seller, CANCELLED, pago REPORTED/CONFIRMED                                 | Refund REPORTED + evidencia y referencia fijada al cancelar; pago intacto                                         |
| Confirmar devolución         | buyer, refund REPORTED, mismo pago/acuerdo                                 | SQL refund CONFIRMED / DTO REFUNDED, actor/fecha/evento; pago intacto                                             |

En cancelación unilateral con pago REPORTED se fija igualmente la revisión vigente como
referencia de devolución. Con UNREPORTED no se habilita devolución; con OBSERVED tampoco,
conforme al alcance aprobado. La anulación mutua no cambia dinero ni entrega y no permite
anular COMPLETED. El proponente consiente su propuesta por crearla; contraparte distinta
debe resolver. Cualquier cambio relevante del snapshot la invalida para ACCEPT (409).

## Validación y conflictos

Nombre titular 2..120, destino 3..160 sin HTML, condiciones 10..5000, motivo 1..1000,
referencia opcional ≤160; ids UUID. Una imagen QR por medio y un comprobante por revisión/
reembolso. Reporte requiere medio activo de seller y detailsVersion vigente.
Monto distinto del acordado queda explícito `amountMismatch=true`; solo revisión manual
confirma lo reportado, sin equiparar automáticamente importe acordado/reportado/recibido.

Se conservan PK/FK/índices actuales; falta de medio en un reporte legado se presenta como
snapshot no disponible, sin copiar instrucciones actuales. Campos nuevos son opcionales
solo al leer historia legado; toda escritura nueva debe cumplir restricciones de 0006.

## Lectura de historia legado

No asignar mode=MUTUAL a cancelaciones anteriores cuya modalidad no consta: mode y
snapshots nuevos permanecen null al leer legado, con acciones bloqueadas si no se pueden
revalidar. Nuevas escrituras exigen modalidad/snapshot completos mediante triggers.
En reembolsos históricos, evidencia o revisión de origen pueden faltar: DTO marca
legacyEvidenceUnavailable/legacySourceUnavailable y entrega null sin fabricar archivos,
consentimientos o recepción. No confirmar ese registro incompleto hasta una resolución
explícita y auditada fuera del corte. Preflight detiene datos con participantes/confirmaciones
incompatibles, no los corrige silenciosamente. Nuevos reportes siempre exigen todos los campos.

## Índice canónico de campos para implementación

<a id="campos-canonicos"></a>

Este índice explicita nombres `Entity.field` de las tablas anteriores y las primitivas
de paginación; no agrega políticas nuevas. Reutiliza 0001 y las ampliaciones de0006
definidas arriba. UUID y tiempos UTC/ISO siguen la regla general del documento. Campos
legado pueden conservar null según su definición; nuevas escrituras respetan gates.
Las referencias de tasks.md a este ancla y a cada campo resuelven a estas filas.

### Campos de agreements_requests

| Entity.field                       | Definición canónica                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------- |
| `agreements_requests.id`           | TEXT PRIMARY KEY                                                                    |
| `agreements_requests.listing_id`   | TEXT NOT NULL REFERENCES catalog_listings(id)                                       |
| `agreements_requests.buyer_id`     | TEXT NOT NULL REFERENCES users_accounts(id)                                         |
| `agreements_requests.seller_id`    | TEXT NOT NULL REFERENCES users_accounts(id)                                         |
| `agreements_requests.status`       | TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONTINUE','REJECTED')) |
| `agreements_requests.created_at`   | INTEGER NOT NULL                                                                    |
| `agreements_requests.resolved_at`  | INTEGER                                                                             |
| `agreements_requests.lock_version` | INTEGER NOT NULL DEFAULT 1; CAS de decisión de solicitud.                           |

### Campos de agreements_agreements

| Entity.field                            | Definición canónica                                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `agreements_agreements.id`              | TEXT PRIMARY KEY                                                                                                       |
| `agreements_agreements.request_id`      | TEXT NOT NULL UNIQUE REFERENCES agreements_requests(id)                                                                |
| `agreements_agreements.listing_id`      | TEXT NOT NULL REFERENCES catalog_listings(id)                                                                          |
| `agreements_agreements.buyer_id`        | TEXT NOT NULL REFERENCES users_accounts(id)                                                                            |
| `agreements_agreements.seller_id`       | TEXT NOT NULL REFERENCES users_accounts(id)                                                                            |
| `agreements_agreements.status`          | TEXT NOT NULL DEFAULT 'PENDING_ACCEPTANCE' CHECK (status IN ('PENDING_ACCEPTANCE','ACCEPTED','CANCELLED','COMPLETED')) |
| `agreements_agreements.current_version` | INTEGER NOT NULL DEFAULT 1 CHECK (current_version>=1)                                                                  |
| `agreements_agreements.lock_version`    | INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1)                                                                     |
| `agreements_agreements.created_at`      | INTEGER NOT NULL                                                                                                       |
| `agreements_agreements.updated_at`      | INTEGER NOT NULL                                                                                                       |

### Campos de agreements_versions

| Entity.field                       | Definición canónica                                                                                      |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `agreements_versions.agreement_id` | TEXT NOT NULL REFERENCES agreements_agreements(id)                                                       |
| `agreements_versions.version`      | INTEGER NOT NULL CHECK (version>=1)                                                                      |
| `agreements_versions.amount_cents` | INTEGER NOT NULL; 1..100000000 céntimos, sin redondear más de dos decimales.                             |
| `agreements_versions.currency`     | TEXT NOT NULL DEFAULT 'PEN' CHECK (currency='PEN')                                                       |
| `agreements_versions.conditions`   | TEXT NOT NULL; 10..5000; versión inmutable.                                                              |
| `agreements_versions.due_at`       | INTEGER NOT NULL UTC; Input.dueAt ISO8601 con zona explícita, UI America/Lima; no expiración automática. |
| `agreements_versions.created_by`   | TEXT NOT NULL REFERENCES users_accounts(id)                                                              |
| `agreements_versions.created_at`   | INTEGER NOT NULL                                                                                         |

### Campos de agreements_acceptances

| Entity.field                          | Definición canónica                         |
| ------------------------------------- | ------------------------------------------- |
| `agreements_acceptances.agreement_id` | TEXT NOT NULL                               |
| `agreements_acceptances.version`      | INTEGER NOT NULL                            |
| `agreements_acceptances.user_id`      | TEXT NOT NULL REFERENCES users_accounts(id) |
| `agreements_acceptances.accepted_at`  | INTEGER NOT NULL                            |

### Campos de agreements_deliveries

| Entity.field                         | Definición canónica                                   |
| ------------------------------------ | ----------------------------------------------------- |
| `agreements_deliveries.agreement_id` | TEXT PRIMARY KEY REFERENCES agreements_agreements(id) |
| `agreements_deliveries.fulfilled_by` | TEXT REFERENCES users_accounts(id)                    |
| `agreements_deliveries.fulfilled_at` | INTEGER                                               |
| `agreements_deliveries.received_by`  | TEXT REFERENCES users_accounts(id)                    |
| `agreements_deliveries.received_at`  | INTEGER                                               |

### Campos de agreements_cancellations

| Entity.field                                       | Definición canónica                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `agreements_cancellations.id`                      | TEXT PRIMARY KEY                                                                                  |
| `agreements_cancellations.agreement_id`            | TEXT NOT NULL REFERENCES agreements_agreements(id)                                                |
| `agreements_cancellations.requested_by`            | TEXT NOT NULL REFERENCES users_accounts(id)                                                       |
| `agreements_cancellations.reason`                  | TEXT NOT NULL; motivo 1..1000 cuando corresponde; obligatorio observar/cancelar/devolver.         |
| `agreements_cancellations.status`                  | TEXT NOT NULL CHECK (status IN ('REQUESTED','ACCEPTED','REJECTED'))                               |
| `agreements_cancellations.resolved_by`             | TEXT REFERENCES users_accounts(id)                                                                |
| `agreements_cancellations.created_at`              | INTEGER NOT NULL                                                                                  |
| `agreements_cancellations.resolved_at`             | INTEGER                                                                                           |
| `agreements_cancellations.mode`                    | TEXT nullable legado; nueva escritura UNILATERAL/MUTUAL; no fabricar modalidad histórica.         |
| `agreements_cancellations.lock_version`            | INTEGER NOT NULL DEFAULT 1; CAS de propuesta.                                                     |
| `agreements_cancellations.agreement_version`       | INTEGER nullable legado; número de condiciones fijado para propuesta.                             |
| `agreements_cancellations.agreement_lock_snapshot` | INTEGER nullable legado; lock del acuerdo al proponer.                                            |
| `agreements_cancellations.payment_lock_snapshot`   | INTEGER nullable legado; lock del pago al proponer.                                               |
| `agreements_cancellations.payment_status_snapshot` | TEXT nullable legado; status de pago fijado al cancelar sin convertir REPORTED en CONFIRMED.      |
| `agreements_cancellations.source_report_version`   | INTEGER nullable; revisión vigente si REPORTED, confirmada si CONFIRMED; necesaria para devolver. |
| `agreements_cancellations.source_amount_cents`     | INTEGER nullable; importe de revisión fijada al cancelar, no inventar importe si no corresponde.  |

### Campos de payments_details

| Entity.field                             | Definición canónica                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------- |
| `payments_details.id`                    | TEXT PRIMARY KEY                                                                      |
| `payments_details.owner_id`              | TEXT NOT NULL REFERENCES users_accounts(id)                                           |
| `payments_details.method`                | TEXT NOT NULL CHECK (method IN ('YAPE','PLIN','TRANSFER'))                            |
| `payments_details.holder_name`           | TEXT NOT NULL; Input.holderName 2..120.                                               |
| `payments_details.destination_encrypted` | TEXT NOT NULL; AES-GCM, no plaintext en SQL; Input.destination 3..160 sin HTML.       |
| `payments_details.key_version`           | TEXT NOT NULL                                                                         |
| `payments_details.active`                | INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))                                    |
| `payments_details.created_at`            | INTEGER NOT NULL                                                                      |
| `payments_details.qr_media_id`           | TEXT nullable FK media_objects; QR propio, purpose PAYMENT_QR y máximo uno por medio. |
| `payments_details.lock_version`          | INTEGER NOT NULL DEFAULT 1; CAS de edición/desactivación.                             |
| `payments_details.updated_at`            | INTEGER; backfill determinista created_at; obligatorio en escritura nueva.            |

### Campos de payments_records

| Entity.field                                | Definición canónica                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `payments_records.id`                       | TEXT PRIMARY KEY                                                                                     |
| `payments_records.agreement_id`             | TEXT NOT NULL UNIQUE REFERENCES agreements_agreements(id)                                            |
| `payments_records.receiver_id`              | TEXT NOT NULL REFERENCES users_accounts(id)                                                          |
| `payments_records.status`                   | TEXT NOT NULL DEFAULT 'UNREPORTED' CHECK (status IN ('UNREPORTED','REPORTED','OBSERVED','RECEIVED')) |
| `payments_records.received_by`              | TEXT REFERENCES users_accounts(id)                                                                   |
| `payments_records.received_at`              | INTEGER                                                                                              |
| `payments_records.lock_version`             | INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1)                                                   |
| `payments_records.created_at`               | INTEGER NOT NULL                                                                                     |
| `payments_records.confirmed_report_version` | INTEGER nullable; FK lógica al reporte de ese pago; fijar al confirmar, no usar max posterior.       |

### Campos de payments_reports

| Entity.field                                  | Definición canónica                                                                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `payments_reports.payment_id`                 | TEXT NOT NULL REFERENCES payments_records(id)                                                 |
| `payments_reports.report_version`             | INTEGER NOT NULL CHECK (report_version>=1)                                                    |
| `payments_reports.reporter_id`                | TEXT NOT NULL REFERENCES users_accounts(id)                                                   |
| `payments_reports.amount_cents`               | INTEGER NOT NULL; 1..100000000 céntimos, discrepancia visible, sin conciliación automática.   |
| `payments_reports.method`                     | TEXT NOT NULL CHECK (method IN ('YAPE','PLIN','TRANSFER'))                                    |
| `payments_reports.paid_at`                    | INTEGER NOT NULL                                                                              |
| `payments_reports.reference`                  | TEXT nullable; Input.reference máximo 160.                                                    |
| `payments_reports.evidence_id`                | TEXT NOT NULL REFERENCES media_objects(id)                                                    |
| `payments_reports.created_at`                 | INTEGER NOT NULL                                                                              |
| `payments_reports.payment_details_id`         | TEXT nullable FK payments_details para legado; obligatorio nuevo reporte y receptor correcto. |
| `payments_reports.details_version`            | INTEGER nullable legado; lock vigente del medio al reportar.                                  |
| `payments_reports.details_snapshot_encrypted` | TEXT nullable legado; snapshot cifrado inmutable obligatorio en nuevo reporte.                |
| `payments_reports.snapshot_key_version`       | TEXT nullable legado; versión de clave del snapshot.                                          |
| `payments_reports.clarification`              | TEXT nullable; 1..1000 y obligatoria para aclarar OBSERVED; no borrar revisión anterior.      |

### Campos de payments_events

| Entity.field                     | Definición canónica                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `payments_events.id`             | TEXT PRIMARY KEY                                                                   |
| `payments_events.payment_id`     | TEXT NOT NULL REFERENCES payments_records(id)                                      |
| `payments_events.event_type`     | TEXT NOT NULL CHECK (event_type IN ('REPORTED','OBSERVED','RECEIVED','CLARIFIED')) |
| `payments_events.actor_id`       | TEXT NOT NULL REFERENCES users_accounts(id)                                        |
| `payments_events.report_version` | INTEGER                                                                            |
| `payments_events.reason`         | TEXT; motivo 1..1000 cuando corresponde; obligatorio observar/cancelar/devolver.   |
| `payments_events.created_at`     | INTEGER NOT NULL                                                                   |

### Campos de payments_refunds

| Entity.field                                   | Definición canónica                                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `payments_refunds.id`                          | TEXT PRIMARY KEY                                                                                  |
| `payments_refunds.payment_id`                  | TEXT NOT NULL FK payments_records; UNIQUE por pago tras preflight, una devolución total.          |
| `payments_refunds.amount_cents`                | INTEGER NOT NULL; devolución TOTAL igual al importe de referencia fijado, no cuotas/parciales.    |
| `payments_refunds.reason`                      | TEXT NOT NULL; motivo 1..1000 cuando corresponde; obligatorio observar/cancelar/devolver.         |
| `payments_refunds.status`                      | TEXT NOT NULL CHECK (status IN ('REPORTED','CONFIRMED','DISPUTED'))                               |
| `payments_refunds.evidence_id`                 | TEXT FK media_objects; nullable legado, obligatoria nueva escritura PRIVATE purpose REFUND_PROOF. |
| `payments_refunds.reported_by`                 | TEXT NOT NULL REFERENCES users_accounts(id)                                                       |
| `payments_refunds.confirmed_by`                | TEXT REFERENCES users_accounts(id)                                                                |
| `payments_refunds.created_at`                  | INTEGER NOT NULL                                                                                  |
| `payments_refunds.confirmed_at`                | INTEGER                                                                                           |
| `payments_refunds.lock_version`                | INTEGER NOT NULL DEFAULT 1.                                                                       |
| `payments_refunds.source_report_version`       | INTEGER nullable legado; nueva escritura referencia exacta fijada al cancelar.                    |
| `payments_refunds.source_payment_status`       | TEXT nullable legado; nuevo reporte REPORTED/CONFIRMED sin cambiar pago original.                 |
| `payments_refunds.cancelled_agreement_version` | INTEGER nullable legado; lock del acuerdo cancelado al informar devolución.                       |

### Campos de media_objects

| Entity.field                      | Definición canónica                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `media_objects.id`                | TEXT PRIMARY KEY                                                                                                |
| `media_objects.owner_id`          | TEXT NOT NULL REFERENCES users_accounts(id)                                                                     |
| `media_objects.object_key`        | TEXT NOT NULL UNIQUE                                                                                            |
| `media_objects.context`           | TEXT NOT NULL; mantener CHECK PROFILE/LISTING/PAYMENT/INCIDENT; finanzas PAYMENT, sin ampliar endpoint público. |
| `media_objects.content_type`      | TEXT NOT NULL; finanzas JPEG/PNG/WebP/PDF; normalizar pjpeg; QR sin PDF; validar bytes en infraestructura.      |
| `media_objects.size_bytes`        | INTEGER NOT NULL; finanzas 1..5000000 inclusive.                                                                |
| `media_objects.state`             | TEXT NOT NULL DEFAULT 'STAGED' CHECK (state IN ('STAGED','CLAIMED','ABANDONED'))                                |
| `media_objects.claimed_entity_id` | TEXT                                                                                                            |
| `media_objects.claimed_at`        | INTEGER                                                                                                         |
| `media_objects.abandoned_at`      | INTEGER                                                                                                         |
| `media_objects.created_at`        | INTEGER NOT NULL                                                                                                |
| `media_objects.visibility`        | TEXT NOT NULL DEFAULT 'PRIVATE' CHECK visibility='PRIVATE'; visibilidad almacenamiento, no ACL de entrega.      |
| `media_objects.sha256`            | TEXT NOT NULL; SHA-256 real de bytes validados, infraestructura.                                                |

### Campos de administration_idempotency_keys

| Entity.field                                    | Definición canónica                                      |
| ----------------------------------------------- | -------------------------------------------------------- |
| `administration_idempotency_keys.actor_id`      | TEXT NOT NULL REFERENCES users_accounts(id)              |
| `administration_idempotency_keys.operation`     | TEXT NOT NULL                                            |
| `administration_idempotency_keys.request_key`   | TEXT NOT NULL                                            |
| `administration_idempotency_keys.request_hash`  | TEXT NOT NULL                                            |
| `administration_idempotency_keys.status_code`   | INTEGER NOT NULL CHECK (status_code BETWEEN 200 AND 599) |
| `administration_idempotency_keys.response_json` | TEXT NOT NULL CHECK (json_valid(response_json))          |
| `administration_idempotency_keys.created_at`    | INTEGER NOT NULL                                         |

### Campos de notifications_events

| Entity.field                          | Definición canónica                            |
| ------------------------------------- | ---------------------------------------------- |
| `notifications_events.id`             | TEXT PRIMARY KEY                               |
| `notifications_events.event_type`     | TEXT NOT NULL                                  |
| `notifications_events.aggregate_type` | TEXT NOT NULL                                  |
| `notifications_events.aggregate_id`   | TEXT NOT NULL                                  |
| `notifications_events.payload_json`   | TEXT NOT NULL CHECK (json_valid(payload_json)) |
| `notifications_events.created_at`     | INTEGER NOT NULL                               |
| `notifications_events.published_at`   | INTEGER                                        |

### Campos de notifications_notifications

| Entity.field                              | Definición canónica                               |
| ----------------------------------------- | ------------------------------------------------- |
| `notifications_notifications.id`          | TEXT PRIMARY KEY                                  |
| `notifications_notifications.event_id`    | TEXT NOT NULL REFERENCES notifications_events(id) |
| `notifications_notifications.user_id`     | TEXT NOT NULL REFERENCES users_accounts(id)       |
| `notifications_notifications.type`        | TEXT NOT NULL                                     |
| `notifications_notifications.target_path` | TEXT NOT NULL                                     |
| `notifications_notifications.created_at`  | INTEGER NOT NULL                                  |
| `notifications_notifications.read_at`     | INTEGER                                           |

### Campos de administration_audit_entries

| Entity.field                                 | Definición canónica                                          |
| -------------------------------------------- | ------------------------------------------------------------ |
| `administration_audit_entries.id`            | TEXT PRIMARY KEY                                             |
| `administration_audit_entries.actor_id`      | TEXT REFERENCES users_accounts(id)                           |
| `administration_audit_entries.action`        | TEXT NOT NULL                                                |
| `administration_audit_entries.entity_type`   | TEXT NOT NULL                                                |
| `administration_audit_entries.entity_id`     | TEXT NOT NULL                                                |
| `administration_audit_entries.metadata_json` | TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)) |
| `administration_audit_entries.created_at`    | INTEGER NOT NULL                                             |

### Campos de trust_incidents

| Entity.field                          | Definición canónica                       |
| ------------------------------------- | ----------------------------------------- |
| `trust_incidents.id`                  | TEXT PRIMARY KEY                          |
| `trust_incidents.target_agreement_id` | TEXT REFERENCES agreements_agreements(id) |

### Campos de trust_incident_access

| Entity.field                          | Definición canónica                                                |
| ------------------------------------- | ------------------------------------------------------------------ |
| `trust_incident_access.incident_id`   | TEXT NOT NULL REFERENCES trust_incidents(id)                       |
| `trust_incident_access.user_id`       | TEXT NOT NULL REFERENCES users_accounts(id)                        |
| `trust_incident_access.granted_by`    | TEXT NOT NULL REFERENCES users_accounts(id)                        |
| `trust_incident_access.justification` | TEXT NOT NULL; permiso contextual justificado, no autovinculación. |
| `trust_incident_access.granted_at`    | INTEGER NOT NULL                                                   |
| `trust_incident_access.revoked_at`    | INTEGER                                                            |

### Campos de payments_media_links

| Entity.field                              | Definición canónica                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `payments_media_links.media_id`           | TEXT PK FK media_objects; una clasificación contextual por objeto.                |
| `payments_media_links.purpose`            | TEXT NOT NULL enum PAYMENT_PROOF/REFUND_PROOF/PAYMENT_QR.                         |
| `payments_media_links.agreement_id`       | TEXT FK agreements_agreements nullable; PROOF obligatorio desde staging, QR null. |
| `payments_media_links.payment_details_id` | TEXT FK payments_details nullable; QR se vincula al claim, PROOF null.            |
| `payments_media_links.created_at`         | INTEGER NOT NULL UTC.                                                             |

### Campos de payments_refund_events

| Entity.field                        | Definición canónica                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `payments_refund_events.id`         | TEXT UUID PK.                                                          |
| `payments_refund_events.refund_id`  | TEXT FK payments_refunds NOT NULL.                                     |
| `payments_refund_events.event_type` | TEXT NOT NULL enum REPORTED/REFUNDED; append-only.                     |
| `payments_refund_events.actor_id`   | TEXT FK users_accounts NOT NULL; vendedor reporta, comprador confirma. |
| `payments_refund_events.created_at` | INTEGER NOT NULL UTC; inmutable.                                       |

### Campos de agreements_operation_guards

| Entity.field                                             | Definición canónica                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `agreements_operation_guards.operation_id`               | TEXT UUID PK.                                                                                                                   |
| `agreements_operation_guards.agreement_id`               | TEXT FK agreements_agreements nullable según acción: solicitud previa/primer acuerdo o gestión propia de medios/QR sin acuerdo. |
| `agreements_operation_guards.request_id`                 | TEXT FK agreements_requests nullable según acción.                                                                              |
| `agreements_operation_guards.actor_id`                   | TEXT FK users_accounts NOT NULL; actor autenticado.                                                                             |
| `agreements_operation_guards.actor_session_id`           | TEXT FK users_sessions NOT NULL; activa y perteneciente al actor.                                                               |
| `agreements_operation_guards.actor_auth_version`         | INTEGER NOT NULL; coincide con cuenta y sesión.                                                                                 |
| `agreements_operation_guards.action`                     | TEXT NOT NULL allowlist de comandos mutantes del contrato; nunca libre del cliente.                                             |
| `agreements_operation_guards.expected_agreement_version` | INTEGER nullable según acción; lock común CAS.                                                                                  |
| `agreements_operation_guards.expected_request_version`   | INTEGER nullable según acción; CAS solicitud.                                                                                   |
| `agreements_operation_guards.expected_payment_version`   | INTEGER nullable según acción; CAS pago.                                                                                        |
| `agreements_operation_guards.expected_report_version`    | INTEGER nullable según acción; vigente para revisar.                                                                            |
| `agreements_operation_guards.target_version`             | INTEGER nullable según acción; versión nueva/vigente de destino.                                                                |
| `agreements_operation_guards.target_id`                  | TEXT UUID nullable según acción; recurso destino.                                                                               |
| `agreements_operation_guards.created_at`                 | INTEGER NOT NULL UTC; reloj inyectado, sesión vigente a este instante.                                                          |

### Campos de Pagination

| Entity.field            | Definición canónica                        |
| ----------------------- | ------------------------------------------ |
| `Pagination.page`       | INTEGER >=1, default1.                     |
| `Pagination.pageSize`   | INTEGER 1..50, default20.                  |
| `Pagination.total`      | INTEGER >=0.                               |
| `Pagination.totalPages` | INTEGER >=0; coherente con total/pageSize. |
