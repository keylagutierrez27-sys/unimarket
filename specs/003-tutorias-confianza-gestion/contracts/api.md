# Contrato HTTP — Slice 3

Base `/api/v1`. [OpenAPI](openapi.json) normativo para formas; [modelo](../data-model.md), [puertos](interfaces.md) y [eventos](events.md) para invariantes. Es diseño, no rutas ya montadas. Las operaciones existentes de S1/S2 no se duplican en este documento.

## Convenciones

Cookie um_session HttpOnly validada por users, sesión/cuenta elegibles y ADMIN/MFA actual en rutas /admin. Mutaciones requieren Origin exacto, X-CSRF-Token e Idempotency-Key UUID. Campos inesperados rechazados; actor/owner/receiver siempre de identidad y contexto, no de body. adminId de asignación identifica destinatario ADMIN, no actor ejecutante.

Todo endpoint nuevo devuelve no-store, incluidos públicos académicos/reseñas y errores; no ampliar Cache API. Solo GET /catalog conserva caché previa con invalidación transaccional. Binarios incluyen nosniff, PDF attachment y MIME real validado y declarado en OpenAPI como JPEG/PNG/WebP/PDF. XLSX MIME oficial y attachment filename unimarket-{kind}-{fecha}.xlsx.

Listas page>=1/pageSize1..50 default20, orden estable (created_at,id) descendente salvo versiones cronológicas. Disponibilidad from/to obligatorios, máximo31 días, devuelve intervalos libres sin identidad de reservas. Fechas ISO/RFC3339 con offset; el servidor decide now y plazo12h. expectedVersion es lock, no número de condiciones. PUT oferta usa0 para crear especialización, sesión usa0 si aún no hay acceso; actualizaciones requieren lock real.

400 cuerpo/JSON mal formado; 401 sesión inválida; 403 acción/rol/MFA no permitidos; 404 recurso ausente/ajeno (incluye evidencia y acceso de sesión denegados por contexto); 409 versión/idempotencia/estado/horario/reporte obsoleto; 413 archivo>5MB; 415 bytes/tipo no admitidos; 422 datos/límite exportación/filtros incompatibles; 429 rate limit; 503 infraestructura. Mensaje español, código estable y requestId, sin SQL/secretos/objetos ajenos.

Replay mismo actor/operación/key/hash devuelve referencia original y lock actual reautorizado; hash distinto409. Subida binaria incluye SHA de bytes en hash. Las respuestas especiales de upload/session/read-all se reconstruyen desde recurso autorizado, no desde un cuerpo privado persistido. GET export requiere fingerprint del preview; REPORT_CHANGED409 pide refrescar, EXPORT_TOO_LARGE422 pide acotar filtros sin truncar.

## Operaciones nuevas

| Módulo | Método | Ruta | operationId | Entrada | Salida |
| --- | --- | --- | --- | --- | --- |
| tutoring | GET | /tutoring/offers | listTutoringOffers | — | OffersPage |
| tutoring | GET | /tutoring/offers/{listingId} | getTutoringOffer | — | Offer |
| tutoring | PUT | /me/tutoring/offers/{listingId} | upsertTutoringOffer | UpsertOffer | Mutation |
| tutoring | GET | /tutoring/tutors/{tutorId}/availability | listPublicFreeAvailability | — | FreeAvailabilityList |
| tutoring | GET | /me/tutoring/availability | listOwnAvailability | — | AvailabilityPage |
| tutoring | POST | /me/tutoring/availability | createAvailability | CreateAvailability | Mutation |
| tutoring | PATCH | /me/tutoring/availability/{availabilityId} | updateAvailability | UpdateAvailability | Mutation |
| tutoring | DELETE | /me/tutoring/availability/{availabilityId} | deactivateAvailability | ExpectedVersion | Mutation |
| tutoring | POST | /tutoring/reservations | createAcceptedAgreementReservation | CreateReservation | Mutation |
| tutoring | GET | /me/tutoring/reservations | listOwnReservations | — | ReservationsPage |
| tutoring | GET | /tutoring/reservations/{reservationId} | getOwnReservation | — | Reservation |
| tutoring | POST | /tutoring/reservations/{reservationId}/confirmation | confirmPaidReservation | ExpectedVersion | Mutation |
| tutoring | GET | /tutoring/reservations/{reservationId}/session-access | getPaidSessionAccess | — | SessionAccess |
| tutoring | PUT | /tutoring/reservations/{reservationId}/session-access | setSessionAccess | SetSessionAccess | SessionAccessMeta |
| tutoring | GET | /tutoring/reservations/{reservationId}/reschedules | listReschedules | — | ReschedulesList |
| tutoring | POST | /tutoring/reservations/{reservationId}/reschedules | proposeReschedule | ProposeReschedule | Mutation |
| tutoring | POST | /tutoring/reservations/{reservationId}/reschedules/{proposalId}/decision | decideReschedule | DecideReschedule | Mutation |
| trust | GET | /users/{userId}/reviews | listPublicReviews | — | ReviewPage |
| trust | POST | /agreements/{agreementId}/reviews | submitCompletedAgreementReview | CreateReview | Mutation |
| trust | GET | /me/incidents | listOwnIncidents | — | IncidentsPage |
| trust | POST | /incidents | createIncident | CreateIncident | Mutation |
| trust | GET | /incidents/{incidentId} | getAuthorizedIncident | — | Incident |
| trust | POST | /incidents/{incidentId}/evidence | attachPrivateIncidentEvidence | EvidenceUpload | Evidence |
| trust | GET | /incidents/{incidentId}/evidence/{mediaId} | getPrivateIncidentEvidence | — | binary |
| trust | GET | /admin/incidents | listAdminIncidentMetadata | — | IncidentsPage |
| trust | GET | /admin/incidents/{incidentId} | getAssignedAdminIncident | — | AssignedAdminIncident |
| trust | POST | /admin/incidents/{incidentId}/assignments | assignIncidentReviewer | AssignReviewer | Assignment |
| trust | DELETE | /admin/incidents/{incidentId}/assignments/{adminId} | revokeIncidentReviewer | ReasonedVersion | Mutation |
| trust | POST | /admin/incidents/{incidentId}/review | startIncidentReview | ReasonedVersion | Mutation |
| trust | GET | /admin/incidents/{incidentId}/resolutions | listIncidentResolutions | — | ResolutionsList |
| trust | POST | /admin/incidents/{incidentId}/resolutions | resolveIncident | ReasonedVersion | Mutation |
| notifications | GET | /me/notifications | listOwnNotifications | — | NotificationsPage |
| notifications | GET | /me/notifications/unread-count | getUnreadCount | — | UnreadCount |
| notifications | POST | /me/notifications/{notificationId}/read | readOwnNotification | — | ReadResult |
| notifications | POST | /me/notifications/read-all | readAllOwnNotifications | ReadAll | ReadResult |
| administration | GET | /admin/listings | listModerationListings | — | AdminListingsPage |
| administration | POST | /admin/listings/{listingId}/moderation | moderateListing | Moderate | Mutation |
| administration | GET | /admin/users | listModerationUsers | — | AdminUsersPage |
| administration | POST | /admin/users/{userId}/moderation | moderateStudentAccount | Moderate | Mutation |
| administration | GET | /admin/categories | listAdminCategories | — | CategoriesList |
| administration | POST | /admin/categories | createCategory | CreateCategory | Mutation |
| administration | PATCH | /admin/categories/{categoryId} | updateCategory | UpdateCategory | Mutation |
| administration | DELETE | /admin/categories/{categoryId} | deactivateCategory | ReasonedVersion | Mutation |
| administration | GET | /admin/audit | listAuditEntries | — | AuditPage |
| administration | GET | /admin/dashboard | getOperationalDashboard | — | Dashboard |
| administration | GET | /admin/reports/{kind}/export.xlsx | exportOperationalXlsx | — | binary |
| administration | GET | /admin/mail/tasks | listEmailTaskMetadata | — | EmailTasksPage |
| administration | POST | /admin/mail/tasks/{taskId}/retry | retryFailedEmailTask | RetryEmail | Mutation |

## Reglas de operación

- CreateReservation deriva hora/modalidad/duración de versión aceptada, no recibe slot libre. Puede crear PENDING_PAYMENT; confirmar exige RECEIVED/pago CONFIRMED, disponibilidad y no-overlap. Resultado alternativo de horario se consulta en Reservation.lastConfirmationCode sin alterar pago.
- UpsertOffer solo dueño de catalog_listing SERVICE/TUTORING; escuela activa, modalidades compatibles y duración positiva. Oferta genérica incompleta sigue legible pero no reservable. No crear catalog_listing adicional por especializarlo.
- Availability no se superpone por tutor; editar/desactivar no desprotege reservas futuras confirmadas. Range público nunca expone nombres, acuerdos o accesos.
- Reschedule requiere <2 aceptados y propuesta con now<=inicio vigente−43200; aceptar siempre contraparte y snapshot. El nuevo horario debe seguir futuro, ser válido y conservar precio/modalidad/duración. Decisión tardía no se acepta si la sesión vigente ya empezó, aunque propuesta original estuviera a tiempo.
- SetSessionAccess solo tutor; devuelve metadatos. Get solo partes con reserva CONFIRMED, acuerdo ACCEPTED, pago CONFIRMED y notBefore aceptado cumplido. ADMIN no obtiene contenido. value de EXTERNAL_LINK debe ser HTTPS sin esquemas ejecutables/credenciales; LOCATION texto no ejecutable.
- SubmitReview deriva subject del acuerdo COMPLETED, integer1..5 y comentario1..2000. Público no expone agreementId ni email; sin reviews average=null,count=0.
- CreateIncident target AGREEMENT requiere actor parte y estado ACCEPTED/CANCELLED/COMPLETED. Nuevos casos de acuerdo scope AGREEMENT_PARTIES; user/listing scope REPORTER_ONLY. listOwnIncidents incluye reportes propios y casos nuevos de acuerdos de los que es parte. Otros casos son404.
- AttachPrivateIncidentEvidence acepta un file multipart y expectedVersion del caso; solo reporter, caso no resuelto, menos de5; R2 privado+claim/link D1 en batch, MIME real y pjpeg→jpeg. Respuesta Evidence no tiene objectKey ni URL pública. ADMIN/contraparte no adjunta por el reportante.
- ADMIN lista metadatos mínimos sin reason/evidence; getAssigned exige grant activo. StartReview es toma explícita motivada: asigna al actor si falta grant y cambia IN_REVIEW con auditoría; no lectura silenciosa. Assign permite otro ADMIN elegible con justificación; Revoke comprueba versión de grant, no la del caso. Resolve exige grant vigente+IN_REVIEW y reason (texto de resolución), sin confirmar por partes.
- ReadAll cutoff readBefore <=now, solo avisos previos propios, resultado idempotente. Un aviso nuevo posterior al cutoff queda no leído. read individual usa cutoff actual y no cambia avisos ajenos.
- ModerateStudentAccount no gestiona roles/credenciales ni suspende administradores; usa versión del recurso user (expuesta como version/authVersion), actualiza enabled y auth_version y revoca sesiones. Rehabilitar exige nuevo login. No cambia publicaciones pausadas o reservas terminales.
- Category DELETE lógico, listingType se fija al crear y no cambia por PATCH; para otro tipo se crea otra categoría; nombre no vacío; id=cat-UUID y slug=id los genera el servidor y se conservan al editar. No se borran referencias históricas. Motivo obligatorio en toda mutación administrativa, incluido retry email.
- Dashboard/export usan from inclusivo/to exclusivo y facultad actual explícita. kind audit no admite filtros category/faculty. XLSX hasta5000 filas/100000 celdas; no destino/QR/evidencia/enlace privado; textos como strings, nunca fórmulas. La auditoría se confirma después de generar bytes y reautorizar, antes de enviarlos.
- Email metadata nunca encrypted_payload ni email/token completo. Retry solo FAILED elegible, no SENT/SENDING vigente; DELIVERY_UNCERTAIN requiere motivo explícito y control de ventana proveedor, no reenvío a ciegas: para resultado incierto fuera de ventana se requiere acknowledgeDuplicateRisk=true más motivo explícito, si el estado admite reintento. Modo TEST no contacta red.

## Extensiones compatibles de contratos existentes

1. POST /requests acepta `tutoringSelection` opcional con esquema TutoringSelection. Para selección nueva, oferta especializada disponible y duración/intervalo/modalidad válidos; se conserva solicitud/propietario existentes.
2. POST /requests/{requestId}/agreements copia selección a primera versión junto a duración; POST /agreements/{agreementId}/versions acepta `tutoringTerms` opcional con esquema TutoringTerms antes de aceptar. Los contratos Zod son estrictos pero reconocen estos nuevos campos. Ausencia mantiene operaciones genéricas existentes; tutoría sin snapshot queda no reservable y se indica antes de aceptar.
3. GET detalle/versiones del acuerdo incorpora `tutoringTerms` nullable. No altera campos obligatorios S2 ni estados existentes. La confirmación de pago mantiene DTO S2; GET reserva expone coordinación/conflicto.
4. CONFIRM_PAYMENT inyecta participante tutoring y emisión de correo. CANCEL y decisión MUTUAL efectiva cancelan reserva vinculada sin tocar pago/refund. Los permisos financieros, QR y evidencia S2 se conservan.
5. Perfil/catálogo muestran reputación real desde vista trust existente; no variar null→0. Tutoría puede enriquecer proyección pública sin incluir slots de estudiantes o acceso de sesión.

Los JSON S2 ampliados se actualizarán en su OpenAPI/contratos al implementar; no se afirmará que una respuesta cumple un esquema antiguo additionalProperties=false sin actualizarlo y añadir regresión.

## Acciones de unidad de operación S3

Cada mutación de esta tabla se corresponde exactamente con operation=`S3.`+operationId.
Ese conjunto es una allowlist del servidor; el cuerpo HTTP no elige operation/action.
El discriminador de guard_json coincide con esa operación y los campos requeridos del
comando tipado (target/locks/contexto), incluyendo rol/MFA según la ruta. No se acepta
un guard genérico sin reglas propias de acción. Los comandos de integración S2 conservan
su nombre previo y no entran falsamente por una acción S3.

GET administrativo de caso devuelve AssignedAdminIncident con las asignaciones/versiones
para gestionar revocación; el DTO de estudiante no contiene justificaciones de personal.
Los errores conservan fields opcional como mapa de arrays de textos del middleware Zod
existente, sin detalles privados ni SQL.

Estructura exacta de hojas, columnas, cotas y medidas no aditivas: [reports.md](reports.md).
