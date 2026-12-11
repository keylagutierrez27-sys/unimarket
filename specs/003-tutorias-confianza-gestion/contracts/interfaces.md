# Puertos e integración entre capas — Slice 3

Dominio TS puro, sin imports externos/SQL/SDK; aplicación depende de dominio y contratos públicos. Los tipos HTTP/Zod y SDK viven en bordes. IDs/instantes/céntimos son valores simples; Clock, IdGenerator, SensitiveCipher y HashPort se inyectan.

## Entradas

| Módulo | Casos de uso |
| --- | --- |
| tutoring | List/Get/UpsertOffer, ListPublic/OwnAvailability, Create/Update/DeactivateAvailability, CreatePaidAgreementReservation, List/GetReservation, ConfirmPaidReservation, Set/GetSessionAccess, Propose/List/DecideReschedule |
| trust | SubmitReview, ListPublicReviews, Create/List/GetIncident, Attach/GetPrivateIncidentEvidence, ListAdminIncidents, Assign/RevokeReviewer, StartReview, ResolveIncident, ListResolutions |
| notifications | ListNotifications, GetUnreadCount, ReadNotification, ReadAllBeforeCutoff, DispatchDueEmail, RetryEmailTaskAdmin |
| administration | List/ModerateListings, List/ModerateUsers, List/Create/Update/DeactivateCategories, QueryAudit, GetDashboard, ExportOperationalReport, ListMailTasks |

## Contratos públicos de salida

| Propietario / puerto | Operaciones / contenido permitido |
| --- | --- |
| catalog.application ListingReader/CategoryAdminPort | Oferta disponible/owner/tipo/modalidad y fragmentos de categoría/moderación; no importar su repo privado |
| users.application IdentityReader/UserModerationPort | Identidad actual, escuela, elegibilidad; suspensión/rehabilitación y revocación de sesiones por fragmento del dueño |
| agreements.application AcceptedTutoringTermsReader | Snapshot inmutable vigente, ACCEPTED, participantes y lock; permisos de acuerdo, sin destino financiero |
| agreements.application TutoringSelectionPort | Copiar intención a versión y validar snapshot antes de aceptar; forma parte del comando M04, no llamada D1 aparte |
| payments.application PaymentStatusReader | CONFIRMED conceptual/RECEIVED SQL solo en adaptador, revisión e importe; no datos de cobro innecesarios |
| tutoring.application TutoringOfferReader/TutoringMutationPort | Validar selección y añadir fragmento de confirmación o cancelación por pago/acuerdo; resultado confirmado/conflicto/terminal |
| agreements.application CompletedAgreementReader | Gate de review y contraparte; no payload privado de acuerdo |
| trust.application IncidentAuthorizationReader | scope/partes/reportante/asignación actual/versión; decide permiso contextual vigente |
| trust.application AgreementEvidenceGrantReader | Puerto ya existente para pruebas de pago; no vuelve públicas evidencias por compartir un acuerdo |
| notifications.application BusinessEventPort | Evento tipado + destinatarios + enlaces internos allowlist + plantilla; nunca archivos, cuentas ni enlaces de sesión |
| administration.application AuditPort | Actor/acción/entidad/fecha/motivo/resultado allowlist, sin secretos |
| administration.application ReportSnapshotReader | Lectura consistente por tipo/filtros/corte/fingerprint a partir de proyecciones de los dueños; filas allowlist y totales |
| administration.application ReportExporterPort | Export(ReportSnapshot)→bytes,mime,filename; no biblioteca XLSX en núcleo |
| platform.application Slice3UnitOfWork | Execute comando discriminado con actor/session/authVersion, key/hash y locks; replay reautoriza referencias |
| platform.application PrivateEvidenceInspector/StoragePort | Inspección estructural bytes+hash/MIME y put/get PRIVATE; implementación compartida de plataforma, trust no importa adaptador privado payments |
| notifications.application EmailTaskRepository/EmailSenderPort | Claim debido, terminar por leaseToken, TEST/RESEND; resultado simulado explícito, sink en memoria o proveedor externo fuera de transacción |

## Fragmentos y propiedad D1

La aplicación emite comandos discriminados TS y snapshots mínimos. Un coordinador de infraestructura recibe factories de participantes D1 de módulos dueños, que generan D1PreparedStatement[] únicamente en infraestructura. El núcleo no recibe D1Database, SQL ni closures que ejecuten SDK.

Slice3UnitOfWork separa negocio de adaptadores: guard/key S3 primero, después escrituras de dueño, audit, evento, notificación y tarea; único db.batch sobre sesión first-primary. S2UnitOfWork se conserva para acciones antiguas, con participantes nuevos de coordinación en composición, nunca CHECK de action renombrado o ADMIN fingido como estudiante.

ConfirmPayment cambia su construcción de batch, no el DTO S2. TutoringMutationPort obtiene el comando financiero validado y aporta confirmación condicional/resultado sin ABORT por indisponibilidad prevista. Cancel/DecideCancellation aceptada coordinan CANCELLED de reserva, sin alterar pago/refund. Cambios de clase de dinero siguen fuera de reprogramación.

Los lectores de reportes y listados cruzados usan proyecciones explícitas por propietario; administración no introduce escrituras de SQL en tablas ajenas desde su application. Para snapshot consistente, factories de lectura de infraestructura ensamblan el batch fuera del núcleo; el puerto expone DTO puros. Exportador nunca recibe entidades completas ni ciphertext/metadata_json no filtrado.

## Seguridad / reintento

- Actor procede de JWT/cookie+session y MFA verificados, jamás del body. Roles backend a cada lectura/escritura, además de guardas dentro del commit.
- Idempotency-Key UUID por mutación, hash HMAC de contenido canónico y contexto; para archivo incluir SHA, tamaño y MIME normalizado. Replay no guarda ni devuelve cuerpo privado viejo; reautoriza y obtiene recurso actual.
- expectedVersion nombra el lock del recurso, expectedAgreementVersion/expectedReservationVersion los otros contextos. versionNumber sigue siendo número de condiciones; no confundirlos.
- Falla de R2 previa→sin metadatos; D1 posterior→objeto privado sin vínculo. Falla correo posterior→tarea pendiente/fallida y negocio intacto.
- AuthEmailOutbox se generaliza a dispatcher discriminado; preservar TOKEN_EXPIRED, sink de pruebas y bloqueo de test en staging/production. No exponer vaciado de cola por endpoint público.
- read-all es idempotente por cutoff; exportación GET no modifica negocio pero exige fingerprint y audita descarga, con guardas de sesión vigentes antes de entregar bytes.
