# Contrato HTTP — Slice 2

Base `/api/v1`, JSON UTF-8; OpenAPI normativo de forma en [openapi.json](openapi.json).
Reglas/estados de [modelo](../data-model.md) complementan el esquema, no se reducen a tipos.
Todas las rutas son privadas y `Cache-Control: no-store`, incluidos binarios/errores.
Las 31 operaciones están implementadas en el backend y contrastadas con OpenAPI en Vitest.

## Autenticación, autorización y reintentos

- Cookie `um_session` HttpOnly validada por users; cuenta habilitada/verificada y rol desde
  sesión. ADMIN usa MFA. Middleware común montado en /me, /requests, /agreements y /payments.
- Toda mutación exige Origin exacto, X-CSRF-Token válido e Idempotency-Key UUID, incluso
  uploads. Campos inesperados rechazados, nunca buyerId/sellerId/receptor enviados por cliente.
- expectedVersion es lock del agregado, distinto de versionNumber de condiciones y
  expectedReportVersion. first report usa expectedReportVersion=0; aclaración usa vigente.
- Mismo actor/operación/key y mismo payload → mismo resource original con snapshot actual
  reautorizado; no duplicar hechos ni devolver copia de datos privados obsoletos. Misma
  key con payload diferente →409 IDEMPOTENCY_CONFLICT. Cliente debe reutilizar key tras
  fallo de red del mismo envío, cambiarla al cambiar contenido/versión conscientemente.
- Mutación devuelve `MutationResult`: resource `{type,id}`, `replayed` y lock actual
  `currentVersion`. Para ver detalle se hace GET. No persistir cuerpos financieros en
  tabla idempotency; status/referencia original y hash bastan.
- 401 sin sesión; 403 actor conocido sin permiso/CSRF/Origin; 404 recursos ajenos o
  inexistentes; 409 conflicto de versión/estado/condición; 422 datos inválidos;
  413 >5MB, 415 formato, 429 límites, 503 dependencia no disponible. ErrorEnvelope del
  Slice1 con requestId y campos permitidos, nunca SQL, clave R2 o datos bancarios.

## Rutas y casos de uso

| Método/ruta                                                            | Entrada / resultado                                                                                                                                                       | Permiso y regla                                                                                          |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| POST /requests                                                         | listingId →201 resource REQUEST                                                                                                                                           | STUDENT habilitado, oferta ajena disponible                                                              |
| GET /requests                                                          | role=buyer/seller, status, page/pageSize →RequestPage                                                                                                                     | Solo propias                                                                                             |
| GET /requests/{requestId}                                              | Request                                                                                                                                                                   | Participante                                                                                             |
| POST /requests/{requestId}/decision                                    | expectedVersion, decision CONTINUE/REJECT →200                                                                                                                            | Propietario, pendiente y disponibilidad para CONTINUE                                                    |
| POST /requests/{requestId}/agreements                                  | expectedRequestVersion, amountCents, conditions, dueAt →201 AGREEMENT                                                                                                     | Participante de CONTINUE; crear v1+entrega+pago atómicos                                                 |
| GET /agreements                                                        | role,status,page/pageSize →AgreementPage                                                                                                                                  | Participante, sin datos bancarios ni comprobantes                                                        |
| GET /agreements/{agreementId}                                          | Agreement                                                                                                                                                                 | Participante; allowedActions ayuda UI, no autorización alternativa                                       |
| GET /agreements/{agreementId}/versions                                 | VersionList                                                                                                                                                               | Participante, versiones/aceptaciones inmutables                                                          |
| POST /agreements/{agreementId}/versions                                | expectedVersion,amountCents,conditions,dueAt →201 AGREEMENT                                                                                                               | Participante, PENDING_ACCEPTANCE; no hereda consentimientos                                              |
| POST /agreements/{agreementId}/acceptances                             | expectedVersion,versionNumber →200                                                                                                                                        | Participante; solo vigente, segunda acepta acuerdo                                                       |
| POST /agreements/{agreementId}/fulfillment                             | expectedVersion →200                                                                                                                                                      | Seller, ACCEPTED y entrega PENDING                                                                       |
| POST /agreements/{agreementId}/receipt                                 | expectedVersion →200                                                                                                                                                      | Buyer, ACCEPTED y cumplimiento previo                                                                    |
| POST /agreements/{agreementId}/completion                              | expectedVersion →200                                                                                                                                                      | Participante, las tres condiciones                                                                       |
| GET /agreements/{agreementId}/history                                  | page/pageSize →HistoryPage                                                                                                                                                | Participante; evento allowlist sin destino/bytes                                                         |
| POST /agreements/{agreementId}/cancellations                           | expectedVersion,mode UNILATERAL/MUTUAL,reason →201 CANCELLATION                                                                                                           | Participante; unilateral cancela solo con pago≠CONFIRMED y entregaPENDING; MUTUAL registra propuesta     |
| POST /agreements/{agreementId}/cancellations/{cancellationId}/decision | expectedVersion,expectedCancellationVersion,decision ACCEPT/REJECT →200                                                                                                   | Solo contraparte, propuesta vigente; ACCEPT revalida snapshot y cancela                                  |
| GET /me/payment-details                                                | PaymentDetailsList                                                                                                                                                        | Solo dueño, datos actuales completos                                                                     |
| POST /me/payment-details                                               | method,holderName,destination,qrMediaId nullable →201 PAYMENT_DETAILS                                                                                                     | Dueño; QR propio STAGED purposePAYMENT_QR                                                                |
| PATCH /me/payment-details/{detailsId}                                  | expectedVersion,method,holderName,destination,qrMediaId nullable →200                                                                                                     | Solo dueño; entrada completa, no parches bancarios ambiguos                                              |
| DELETE /me/payment-details/{detailsId}                                 | expectedVersion →200                                                                                                                                                      | Desactivar, conservar historia y snapshots; sin borrar                                                   |
| GET /agreements/{agreementId}/payment-details                          | PaymentDetailsList                                                                                                                                                        | Solo buyer y ACCEPTED; medios activos de seller                                                          |
| GET /agreements/{agreementId}/payment-details/{detailsId}/qr           | binario imagen                                                                                                                                                            | Solo buyer y ACCEPTED, medio activo seller y QR exacto                                                   |
| GET /agreements/{agreementId}/payment                                  | PaymentDetail con revisiones/refund                                                                                                                                       | Participantes, historia propia; no asigna acceso a ADMIN                                                 |
| POST /agreements/{agreementId}/payment-reports                         | expectedVersion,expectedPaymentVersion,expectedReportVersion,paymentDetailsId,expectedDetailsVersion,amountCents,paidAt,reference?,evidenceId,clarification? →201 PAYMENT | Buyer, ACCEPTED y UNREPORTED/OBSERVED; aclaración obligatoria al OBSERVED; medio deriva method           |
| POST /payments/{paymentId}/confirmation                                | expectedVersion (acuerdo),expectedPaymentVersion,expectedReportVersion →200                                                                                               | Solo seller/receptor, reporte vigente REPORTED                                                           |
| POST /payments/{paymentId}/observation                                 | mismo CAS + reason →200                                                                                                                                                   | Solo receptor; no cancelar acuerdo ni declarar fraude                                                    |
| POST /agreements/{agreementId}/refunds                                 | expectedVersion,expectedPaymentVersion,amountCents,reason,evidenceId →201 REFUND                                                                                          | Seller, CANCELLED, pago REPORTED/CONFIRMED, total fijado al cancelar, único                              |
| POST /payments/refunds/{refundId}/confirmation                         | expectedVersion (acuerdo),expectedRefundVersion →200                                                                                                                      | Solo buyer, refund REPORTED; estado devolución REFUNDED, pago intacto                                    |
| POST /payments/media                                                   | multipart file,purpose,agreementId según purpose →201 FinancialMedia                                                                                                      | PROOF: comprador/vendedor correctos, contexto desde staging. QR: receptor sin agreementId                |
| GET /me/payment-media/{mediaId}                                        | binario                                                                                                                                                                   | Solo owner para preview de objetos propios STAGED o CLAIMED; no ABANDONED. Admite QR; no acceso delegado |
| GET /agreements/{agreementId}/evidence/{mediaId}                       | binario                                                                                                                                                                   | Solo proof CLAIMED de esa operación: buyer/seller o ADMIN MFA+grant activo incidente                     |

## DTO y límites

- Request: id,listingId,listingTitle,buyerId,sellerId,status,version,createdAt,resolvedAt,
  agreementId nullable,allowedActions. No cuerpo de chat.
- Agreement: id,requestId,listingId,listingTitle,buyerId,sellerId,status,version (lock),
  currentVersionNumber,amountCents,currency=PEN,dueAt,deliveryStatus,payment summary,
  refund summary,cancellation summary,allowedActions,createdAt,updatedAt.
- Version: versionNumber,amountCents,currency,conditions,dueAt,createdBy,createdAt,
  acceptances[{userId,acceptedAt}]. Comparador nunca modifica una versión vieja.
- PaymentDetail: id,status DTO,version,currentReportVersion,confirmedReportVersion,
  reportedAmountCents,confirmedAmountCents,reports[] y refund nullable. Report preserva
  reference,method,paidAt,evidenceId,clarification y snapshot de instrucciones cifrado en
  SQL y solo descifrado para participantes; API histórico marca legacySnapshotUnavailable
  si faltaba, sin copiar destino actual. Nunca contiene objectKey.
- PaymentDetails: id,method,holderName,destination,qrMediaId,active,version,updatedAt;
  medios solo se entregan a owner o buyer de ACCEPTED. GETpayment histórico no habilita
  QR después de cancelar: el endpoint QR reautoriza por estado actual.
- FinancialMedia: mediaId,purpose,visibility=PRIVATE,mime,sizeBytes,state,previewUrl relativa.
  Tipos JPG/JFIF/pjpeg→JPEG, PNG/WebP/PDF en proofs, sin PDF enQR. Un archivo por petición,
  máximo5MB decimales; no acepta visibility/owner/objectKey desde cliente.
- Pagination: page≥1,pageSize1..50 default20,total,totalPages. Orden descendente createdAt,
  id como desempate. Historial orden ascendente secuencia/fecha dentro de página documentada.

## Descarga y reglas particulares

Binary GET no devuelve URL R2. Respuesta 200 con MIME almacenado canónico, no-store,
nosniff y Referrer-Policy:no-referrer; PDF Content-Disposition:attachment con nombre
generado seguro; imágenes pueden inline en Blob de UI. No exponer nombres originales
arbitrarios como cabecera ni permitir traversal de claves. Si falta acceso contextual,404.

ADMIN debe tener acceso no revocado en trust_incident_access de una incidencia con
target_agreement_id coincidente, justificación y MFA actual; la lectura genera auditoría.
No se crea permiso mediante request body, query, role o cabecera extra. No obtiene acceso
a detalle financiero completo, QR/instrucciones o decisiones de las partes.

La confirmación de dinero se prohíbe tras CANCELLED aun si un reporte previo quedó REPORTED.
La devolución en ese caso puede cerrarse como REFUNDED por buyer sin confirmar el pago original.
Con CONFIRMED, el hecho original y su revisión permanecen inmutables tras devolución.

Los uploads no son reporte/consentimiento. Claim de archivo solo al confirmar la escritura
del contexto correspondiente. Error no presenta operación como hecha ni publica el objeto.
Abandono/retención física no se automatizan sin política; objetos huérfanos siguen privados.
