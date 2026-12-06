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
