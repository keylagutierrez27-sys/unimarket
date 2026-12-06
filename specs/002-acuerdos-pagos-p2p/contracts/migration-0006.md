# Contrato de migración incremental 0006

Destino de implementación: `apps/api/migrations/0006_slice2_operations.sql`.
Este documento especifica el cambio; no es una migración aplicada. 0001–0005 se conservan
byte a byte. La petición menciona0002 como incremento, pero ese número ya pertenece a caché
del Slice1; usar0006 evita colisión en el historial de Wrangler.

## Inspección previa y compatibilidad

1. Ejecutar sobre copia local todos los 0001–0005 y comparar PRAGMA table_info/index_list
   de tablas afectadas antes de redactar0006. Nunca asumir que no hay operaciones previas.
2. Conservar PK/FK/checks/inmutabilidad/triggers de acuerdos, pagos y tutorías. No cambiar
   status RECEIVED ni introducir REFUNDED en payments_records. Etiquetas se mapean en adaptador.
3. Preflight de datos: identificar pagos RECEIVED sin evento RECEIVED unívoco/revisión válida,
   reembolsos duplicados por payment_id o medios PAYMENT no compatibles. Si hay conflicto,
   detener con informe de ids sin datos financieros; no borrar/renombrar registros para pasar.
4. Backfill solo datos deterministas; no sustituir snapshots históricos inexistentes por
   instrucciones actuales ni crear una revisión financiera confirmada ficticia.

## Cambios aditivos exactos previstos

Todos los nombres de tablas existentes son los de0001; INTEGER timestamps Unix UTC.
Estas columnas se añaden por ALTER TABLE ADD COLUMN, con validación adicional de nuevas
escrituras mediante triggers cuando un campo nullable debe permitir historia legado.

| Tabla                    | Columnas nuevas                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agreements_requests      | lock_version INTEGER NOT NULL DEFAULT1 CHECK>=1                                                                                                                                                                                                                                 |
| agreements_cancellations | mode TEXT nullable CHECK IN('UNILATERAL','MUTUAL'); lock_version INTEGER NOT NULL DEFAULT1; agreement_version INTEGER; agreement_lock_snapshot INTEGER; payment_lock_snapshot INTEGER; payment_status_snapshot TEXT; source_report_version INTEGER; source_amount_cents INTEGER |
| payments_details         | qr_media_id TEXT REFERENCES media_objects(id); lock_version INTEGER NOT NULL DEFAULT1; updated_at INTEGER (backfill created_at)                                                                                                                                                 |
| payments_records         | confirmed_report_version INTEGER nullable, backfill determinista desde evento RECEIVED; trigger valida FK lógica (id,report_version)                                                                                                                                            |
| payments_reports         | payment_details_id TEXT REFERENCES payments_details(id); details_version INTEGER; details_snapshot_encrypted TEXT; snapshot_key_version TEXT; clarification TEXT nullable                                                                                                       |
| payments_refunds         | lock_version INTEGER NOT NULL DEFAULT1; source_report_version INTEGER; source_payment_status TEXT; cancelled_agreement_version INTEGER                                                                                                                                          |
| media_objects            | visibility TEXT NOT NULL DEFAULT'PRIVATE' CHECK(visibility='PRIVATE')                                                                                                                                                                                                           |

La constante visibility describe almacenamiento R2 privado. No cambia el enlace público
contextual de PROFILE/LISTING ni amplía `/media/:id`. Pago/refund/QR usan context PAYMENT;
no modificar el CHECK existente para agregar nombres de contexto incompatibles.

### Tablas nuevas necesarias

- `payments_media_links`: media_id TEXT PK REFERENCES media_objects(id), purpose CHECK
  PAYMENT_PROOF/REFUND_PROOF/PAYMENT_QR, agreement_id FK agreements_agreements nullable,
  payment_details_id FK payments_details nullable, created_at NOT NULL. CHECK QR sin
  agreement_id; PROOF con agreement_id y sin payment_details_id. Staging QR permite detalle
  null antes de crear medio; claim exige vincular el medio propio en el mismo batch.
- `payments_refund_events`: id PK, refund_id FK payments_refunds, event_type REPORTED/REFUNDED,
  actor_id FK users_accounts, created_at. Inmutabilidad UPDATE/DELETE por triggers.
- `agreements_operation_guards`: esquema y nullability por acción de [data-model](../data-model.md).
  FK a request/acuerdo/actor/sesión y CHECK acción allowlist. Trigger BEFORE INSERT debe repetir
  comprobaciones y RAISE(ABORT) ante conflicto; insertar en una tabla sin validación no sirve.

No duplicar tablas de eventos/auditoría/notificaciones/idempotencia ni crear una nueva tabla
ADMIN: `trust_incident_access` y vínculo de incidente a acuerdo ya satisfacen asignación.

### Índices

- agreements_requests(buyer_id,created_at DESC,id).
- agreements_requests(seller_id,status,created_at DESC,id); el índice actual empieza por buyer.
- UNIQUE agreements_cancellations(agreement_id) WHERE status='REQUESTED'.
- payments_media_links(agreement_id,purpose,media_id); media_id PK impide recontextualización.
- payments_media_links(payment_details_id,purpose) para lookup de QR vinculado.
- UNIQUE payments_refunds(payment_id), tras preflight que pruebe ausencia de duplicados.
- payments_refund_events(refund_id,created_at,id).
- trust_incidents(target_agreement_id,id) WHERE target_agreement_id IS NOT NULL.

Se reutilizan PK de reportes y aceptaciones, e índices de acuerdos por comprador/vendedor,
pagos/reembolsos/eventos y permisos de incidente. No crear índices redundantes de max(version).

## Contrato obligatorio de triggers/guardas

| Invariante             | Comprobación en transacción                                                                                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Actor                  | Cuenta habilitada, verificada; actor_session_id pertenece a actor_id, no revocada y vigente a created_at, y actor_auth_version coincide con cuenta/sesión; identidad derivada de sesión. Escribir no confía en solo lectura previa |
| Solicitud/oferta       | Comprador≠propietario, seller real, oferta disponible y no restringida al solicitar/continuar/crear acuerdo; request CAS al decidir                                                                                                |
| Participantes          | No UPDATE de buyer/seller/listing/request del acuerdo ni cambio de relación pago-receptor                                                                                                                                          |
| Condiciones            | Autor participante, importe/campos válidos; insertar versión/current_version solo mientras PENDING_ACCEPTANCE; impedir cambiar vigente de ACCEPTED sin tocar status                                                                |
| Consentimiento         | Solo vigente y participante, unicidad; ambas aceptaciones vigentes para ACCEPTED/COMPLETED; cambios de versión no trasladan consentimientos                                                                                        |
| Pago/reporte           | Comprador y ACCEPTED; estado UNREPORTED para primera revisión, OBSERVED para aclarar; N+1 consecutivo; medio activo seller y detailsVersion vigente; snapshot completo cifrado                                                     |
| Evidencia              | Metadata PRIVATE, context PAYMENT, MIME/tamaño según purpose; owner/operación/purpose correcto, STAGED al claim; nunca reutilizar QR como comprobante                                                                              |
| Decisión financiera    | Receptor y REPORTED, expectedReportVersion=max actual; observación motivo, confirmación actor/fecha/revisión; confirmed_report_version referencia reporte del mismo pago                                                           |
| Entrega                | Cumplimiento seller, recepción buyer y cumplimiento previo; lock común y acuerdo ACCEPTED                                                                                                                                          |
| Cancelación UNILATERAL | PENDING_ACCEPTANCE/ACCEPTED, pago<>RECEIVED, entrega sin fulfilled_at, motivo no vacío; misma operación escribe resolución ACCEPTED+CANCELLED                                                                                      |
| Anulación MUTUAL       | REQUESTED, contraparte distinta al autor; snapshots/versiones vigentes al aceptar; no COMPLETED/CANCELLED; rechazo no cambia acuerdo                                                                                               |
| Referencia al cancelar | Fijar status pago y revisión/importe de origen: confirmed_report_version si RECEIVED, vigente si REPORTED; no inventar importe si UNREPORTED/OBSERVED                                                                              |
| Devolución             | Solo seller reporta una total tras CANCELLED y pago REPORTED/RECEIVED; evidencia propia obligatoria, importe igual referencia fijada; solo buyer confirma REPORTED                                                                 |
| Historia               | Inmutabilidad reportes/eventos/versiones/aceptaciones; no editar monto, motivo o archivo inicial del refund al confirmar; no borrar cancelaciones/resoluciones                                                                     |
| Cierre                 | Mantener gates originales; adicionalmente transición solo ACCEPTED→COMPLETED, pago recibido y entrega confirmada; nunca CANCELLED→COMPLETED                                                                                        |

Las guardas deben comprobar expected locks y abortar, antes de cualquier escritura económica;
las validaciones de relaciones e inmutabilidad deben aplicarse también a SQL directo que
intente saltarse los cambios autorizados. Los builders del UoW producen todas las escrituras
con clausulas CAS y guardas; no exponer repositorios raw fuera de composición.

No crear trigger que exija una tabla de guardas mutable como único permiso de acceso:
el backend sigue autenticando y seleccionando el actor, y la base valida invariantes.
Errores estables `OPERATION_CONFLICT`, `REPORT_VERSION_CONFLICT`, `CANCELLATION_BLOCKED`,
`EVIDENCE_CONTEXT_INVALID`, `REFUND_CONDITIONS_INVALID`; traducción HTTP en presentación.

## Orden de la migración y pruebas requeridas

1. Columnas compatibles/defaults; nuevas tablas e índices no únicos; backfill determinista.
2. Comprobar invariantes legado y duplicados; índices únicos y triggers nuevos.
3. PRAGMA foreign_key_check sin filas y quick_check=ok; conteos e ids existentes conservados.
4. Ejecutar0001–0006 en D1 local desde limpio y en fixture con historia M04/M05 anterior;
   validar también que0002 sigue invalidando catálogo y no cachea nuevos datos privados.
5. Probar rechazos SQL/endpoint, rollback después de primera sentencia, doble aceptación,
   cancelar vs confirmar/entregar, devolución reportada y confirmada sin alterar pago.

No se requiere desactivar foreign_keys ni reconstruir tablas padre. Si en implementación
la inspección de datos obliga a otro incremento, documentarlo y validarlo antes de aplicar;
no editar0001–0005 ni hacer limpieza destructiva silenciosa.

## Lectura de historia legado

No asignar mode=MUTUAL a cancelaciones anteriores cuya modalidad no consta: mode y
snapshots nuevos permanecen null al leer legado, con acciones bloqueadas si no se pueden
revalidar. Nuevas escrituras exigen modalidad/snapshot completos mediante triggers.
En reembolsos históricos, evidencia o revisión de origen pueden faltar: DTO marca
legacyEvidenceUnavailable/legacySourceUnavailable y entrega null sin fabricar archivos,
consentimientos o recepción. No confirmar ese registro incompleto hasta una resolución
explícita y auditada fuera del corte. Preflight detiene datos con participantes/confirmaciones
incompatibles, no los corrige silenciosamente. Nuevos reportes siempre exigen todos los campos.
