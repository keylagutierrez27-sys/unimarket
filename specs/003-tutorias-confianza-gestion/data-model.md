# Modelo de datos — Slice 3

Contrato de diseño para 0007; no SQL aplicado. IDs UUID, instantes Unix UTC en D1 y RFC3339 con offset en HTTP, intervalos semiabiertos [inicio,fin), dinero en céntimos PEN. Las columnas existentes conservan tipo/valores; nullable nuevo significa legado sin información, no autorización inferida.

## Propiedad y relaciones

catalog_listings 1:0..1 tutoring_offers; tutor 1:N availability. agreements_requests conserva intención horaria opcional; agreements_versions conserva snapshot inmutable aceptable. Agreement 1:0..1 reservation, con tutor=seller y estudiante=buyer distintos. Reservation 1:0..1 session_access y 1:N reschedules. Agreement completado 1:0..2 reviews (una por autor). Incidencia tiene exactamente un objetivo usuario/publicación/acuerdo, 0..5 evidencias, N asignaciones y una resolución final nueva. Evento 1:N notificaciones/tareas, deduplicadas por destinatario/tipo o plantilla. Auditoría e idempotencia son compartidas; cada módulo aporta sus fragmentos, no escribe tablas ajenas.

## Campos canónicos de 0007

Los rangos/textos se validan en aplicación y los invariantes críticos además con guardas/triggers compatibles con SQLite. Los campos de identidad/tiempo existentes no se repiten aquí salvo para explicar constraints.

| Tabla propietaria existente | Columnas aditivas / propósito |
| --- | --- |
| tutoring_offers | school_id TEXT NULL FK users_schools; allowed_modalities_json TEXT NULL (array sin duplicados de IN_PERSON/ONLINE); lock_version INTEGER NOT NULL DEFAULT 1; updated_at INTEGER NULL |
| tutoring_availability | lock_version INTEGER NOT NULL DEFAULT 1; updated_at INTEGER NULL |
| agreements_requests | tutoring_availability_id TEXT NULL FK; tutoring_starts_at INTEGER NULL; tutoring_ends_at INTEGER NULL; tutoring_modality TEXT NULL |
| agreements_versions | tutoring_availability_id TEXT NULL FK; tutoring_starts_at INTEGER NULL; tutoring_ends_at INTEGER NULL; tutoring_modality TEXT NULL; tutoring_duration_minutes INTEGER NULL; tutoring_access_not_before INTEGER NULL |
| tutoring_reservations | availability_id TEXT NULL FK; agreement_version INTEGER NULL; duration_minutes INTEGER NULL; reschedule_count INTEGER NULL; updated_at INTEGER NULL; last_confirmation_code TEXT NULL; last_confirmation_attempt_at INTEGER NULL |
| tutoring_reschedules | lock_version INTEGER NOT NULL DEFAULT 1; reservation_version INTEGER NULL; previous_starts_at INTEGER NULL; previous_ends_at INTEGER NULL; availability_id TEXT NULL FK |
| tutoring_session_access | lock_version INTEGER NOT NULL DEFAULT 1; not_before INTEGER NULL |
| trust_incidents | lock_version INTEGER NOT NULL DEFAULT 1; updated_at INTEGER NULL; resolved_at INTEGER NULL; access_scope TEXT NOT NULL DEFAULT REPORTER_ONLY; target_agreement_status_snapshot TEXT NULL |
| trust_incident_access | lock_version INTEGER NOT NULL DEFAULT 1 |
| trust_incident_resolutions | operation_id TEXT NULL UNIQUE; incident_version INTEGER NULL |
| notifications_email_tasks | delivery_mode TEXT NULL CHECK(TEST/RESEND); simulated_at INTEGER NULL; lease_token TEXT NULL; last_attempt_at INTEGER NULL; first_attempt_at INTEGER NULL |
| catalog_categories | lock_version INTEGER NOT NULL DEFAULT 1; created_at INTEGER NULL; updated_at INTEGER NULL; deactivated_at INTEGER NULL |
| administration_idempotency_keys | actor_session_id TEXT NULL FK users_sessions; actor_auth_version INTEGER NULL; guard_json TEXT NULL CHECK(json_valid cuando no NULL) |
| administration_moderation_actions | operation_id TEXT NULL UNIQUE |

No se añaden tablas nuevas. media_objects ya tiene contexto INCIDENT y visibility='PRIVATE'; trust_incident_evidence, trust_reviews, notifications_events/notifications y administration_audit_entries ya cubren el resto. Nuevos timestamps se rellenan solo con hechos existentes deterministas. No se inventa cuándo se creó una categoría ni modo de correo de SENT antiguo.

## 1. Oferta y disponibilidad (tutoring con catálogo)

Offer: listing_id PK, tutor_id propietario, course/topic no vacíos, duration_minutes entero positivo. Nuevas ofertas exigen school_id activo y modalidades no vacías compatibles con catalog_listings.modality: IN_PERSON→presencial; ONLINE→virtual; BOTH permite cualquiera por sesión. No se publica modalidad BOTH como sesión, se elige una concreta. Ofertas legadas incompletas aparecen legacyIncomplete y no permiten nueva contratación horaria hasta completar datos propios, sin inferir escuela del perfil.

Availability: id, tutor_id, starts_at, ends_at, active, lock_version. Validar inicio<fin y rangos/fechas válidos. Triggers INSERT/UPDATE impiden que dos bloques **activos** del mismo tutor se solapen; adyacencia permitida. Las consultas públicas devuelven intervalos libres, nunca IDs de reserva/estudiante ni enlace. Para modificar/desactivar un bloque que sostiene una reserva futura confirmada debe preservarse su cobertura; si no, 409 AVAILABILITY_IN_USE. Reservas pasadas no se borran para archivar disponibilidad.

Cambiar especialización afecta catálogo: guardar publicación/offer e invalidación en la misma operación. Reusar triggers de cache 0002 para categorías, habilitación, perfil y reputación.

## 2. Intención, condiciones y reserva

Campos tutoring_* de solicitud son todos NULL o un conjunto coherente disponibilidad/intervalo/modalidad. Solo aplican a publicación con tutoring_offer completo. CreateRequest acepta tutoringSelection opcional y la guarda M04 por puerto público; no crea reservation. CreateAgreement copia esos datos a versión 1 junto a duración; ProposeVersion antes de aceptación puede proponer otros tutoringTerms completos. M04 valida a través de lector público de tutoring y conserva aceptación por versión.

Al crear reserva se exige agreement ACCEPTED, current_version con snapshot completo, coincidencia oferta/partes y ausencia de otra reserva por acuerdo. El cuerpo solo contiene agreementId y expectedAgreementVersion; horario viene de lo que ambos aceptaron, no de valores libres distintos. Snapshot availability_id/agreement_version/duration_minutes se conserva. Legado sin condiciones horarias estructuradas se muestra legacyTermsUnavailable y bloquea nueva reserva por inferencia: nueva contratación completa, no UPDATE de una versión inmutable.

Estados SQL existentes:

| Estado reserva | Nuevas transiciones / efecto |
| --- | --- |
| REQUESTED | Solo legado; continuar/rechazar de nuevas solicitudes se realiza en M04 antes de crear reserva |
| PENDING_PAYMENT | Nueva reserva tras ACCEPTED, aunque el pago aún no esté confirmado; conserva selección sin exclusividad |
| CONFIRMED | Desde PENDING_PAYMENT solo si acuerdo ACCEPTED, SQL pago RECEIVED y disponibilidad/no-overlap válidos |
| REJECTED | Terminal legado; no reactivación por pago tardío |
| CANCELLED | Terminal coordinado con cancelación efectiva del acuerdo; conserva pago e historia |

Al crear con pago ya confirmado, se aplica el mismo coordinador de confirmación dentro del batch. Si no se puede confirmar por horario, queda PENDING_PAYMENT con resultado, no borra dinero. Para CONFIRM_PAYMENT de M05, los pagos se escriben primero y tutoring hace escritura condicional **sin ABORT por conflicto esperado**. last_confirmation_code: CONFIRMED, SCHEDULE_CONFLICT, AVAILABILITY_CHANGED, RESERVATION_TERMINAL o AGREEMENT_NOT_ACCEPTED; timestamp identifica intento. No exponer detalles de otras reservas. No hay estado financiero nuevo por horario.

Mantener tutoring_overlap_insert/update, tutoring_payment_insert/update y tutoring_no_reactivation. Agregar reglas de vínculo, duración=(ends-starts)/60, contención en bloque, identidad inmutable y versiones. El lock común de reserva sube una vez por operación. Cancelar acuerdo cancela reserva pendiente/confirmada en el mismo batch con participantes verificados y anulación conforme S2. Completar servicio no reescribe reserva CONFIRMED como otro estado inexistente; fecha/entrega/acuerdo describen cumplimiento.

## 3. Reprogramación

Proposal: id, reservation_id, proposed_by, starts_at/ends_at nuevos, availability_id, reservation_version (snapshot después de crear propuesta si creación incrementa lock), previous_starts_at/ends_at, status PROPOSED/ACCEPTED/REJECTED, lock_version, resolved_by/at. Una sola PROPOSED por reserva (índice parcial). Referencia al lock resultante de propuesta evita que su propia creación la vuelva obsoleta.

- Proponer: reserva CONFIRMED, acuerdo ACCEPTED, pago RECEIVED, reschedule_count<2, actor participante, now<=starts_at vigente−43200, nuevo intervalo futuro y duración/modalidad/precio constantes. Validación horaria preliminar no concede exclusividad.
- Rechazar: solo contraparte, propuesta vigente y reserva activa; no consume cuota ni cambia horario.
- Aceptar: solo contraparte; misma propuesta/reserva/horario previo, count<2, sesión vigente y nueva todavía futuras. No se vuelve a exigir 12 h al decidir: la antelación corresponde a la **solicitud**. Revalida bloque/no-overlap atómicamente, cambia horario e incrementa count en exactamente uno; no modifica agreement_versions.
- Conflicto/obsolescencia: 409 sin cambio parcial, nueva consulta y decisión explícita. Propuesta obsoleta puede rechazarse para habilitar una nueva si sigue siendo elegible; no se acepta silenciosamente otra.
- Backfill count=COUNT(ACCEPTED) solo determinista; >2, decisiones sin autor o intervalos inconsistentes detienen preflight. No eliminar historia para satisfacer CHECK.

## 4. Acceso de sesión

session_access conserva access_encrypted/key_version, updated_by/at y suma lock_version/not_before. PUT solo tutor, cifrado por puerto; respuesta {version,updatedAt,hasAccess} sin contenido incluso antes del pago. GET requiere actor=tutor/estudiante de esa reserva, reserva CONFIRMED, acuerdo ACCEPTED, pago RECEIVED y now>=not_before si existe. not_before procede de tutoring_access_not_before de la versión aceptada, nunca de una omisión arbitraria del gate en el body; puede restringir más el acuerdo; no crea ruta alternativa sin gates. ADMIN recibe 404 en este endpoint. URL externa HTTPS o lugar de texto no ejecutable; no reuniones automáticas. Lecturas privadas no-store, no enlaces en avisos/correo.

## 5. Valoración e incidencia (trust)

reviews conserva UNIQUE(agreement_id,author_id), rating entero1..5, valid y trigger COMPLETED/contraparte. Nueva escritura exige comentario no vacío con límite de contrato; no hay editar/borrar libre. Inmutabilidad de identidad y contenido; cualquier invalidez administrativa futura no se introduce sin alcance/política. reputation_summary existente cuenta valid=1; no insertar reputación semilla. DTO público no incluye agreementId ni emails/condiciones privadas.

Incidents: exactamente un target_user/listing/agreement, reason, OPEN→IN_REVIEW→RESOLVED, versión y fechas. Target agreement nuevo solo ACCEPTED/CANCELLED/COMPLETED y reportante participante; guardar estado snapshot sin que cambios posteriores borren incidencia. Nuevos casos de acuerdo usan access_scope=AGREEMENT_PARTIES; legado/default y user/listing usan REPORTER_ONLY. Resolver requiere asignación vigente, MFA y motivo no vacío; inserta resolución y estado/fecha/auditoría/avisos juntos. Resoluciones nuevas no se actualizan/borran y no cambian estados financieros/entrega/acuerdo.

Evidence: trust_incident_evidence PK(incident_id,media_id), added_by, fecha. UNIQUE(media_id) nuevo impide reutilizar en otro caso. Máximo cinco links comprobado dentro del batch; solo reporter añade antes de RESOLVED. POST evidencia recibe un archivo, valida bytes, sube R2 privado y registra media CLAIMED con claimed_entity_id=incidentId + link + versión en D1. Sin una referencia autorizada no hay descarga; un fallo D1 tras PUT deja objeto privado huérfano, sin URL pública ni borrado automático inventado. Inspectores JPEG/JFIF/pjpeg/PNG/WebP/PDF; rango1..5000000.

Matriz de lectura:

| Recurso | Reportante | Contraparte | ADMIN |
| --- | --- | --- | --- |
| Caso/evidencia nuevo de acuerdo AGREEMENT_PARTIES | Sí con sesión elegible | Sí si parte del mismo acuerdo y sesión elegible | Solo MFA + asignación actual justificada |
| Caso/evidencia user/listing o legado REPORTER_ONLY | Sí | No automáticamente | Solo MFA + asignación actual justificada |
| Metadatos mínimos de bandeja administrativa | No como ADMIN | No como ADMIN | MFA para asignación, sin archivos/contenido sensible |
| Comprobante de pago | Gate S2 por acuerdo | Gate S2 por acuerdo | Gate S2 de incidente vinculado |
| Enlace de sesión | Solo si también parte y reserva confirmada/pagada | Mismo gate | No por rol/asignación |

trust_incident_access mantiene grants activos/revocados y lock; crear/renovar requiere justificación. ADMIN puede tomar revisión explícita de un caso con motivo, quedando asignado y auditado, nunca lectura silenciosa. Revocación impide siguiente descarga. Los demás permisos adicionales legados explícitos no se amplían por migración.

## 6. Eventos, avisos y correo (notifications)

notifications_events inmutable para el hecho: type, aggregate, payload mínimo allowlist, timestamp. notifications_notifications conserva UNIQUE(event_id,user_id,type); read_at solo NULL→fecha, lectura individual idempotente. Marcar todo usa readBefore fecha de corte, no marca avisos que llegan después; count/list no arrojan payload privado.

notifications_email_tasks conserva UNIQUE(event_id,user_id,template), cifrado/key_version, estados PENDING→SENDING→SENT o FAILED→SENDING, attempts, next_attempt_at, lease_until. Agregar delivery_mode TEST/RESEND, simulated_at, lease_token, first/last_attempt_at. Nuevos inserts exigen modo explícito, incluidos los enqueue de VERIFY_EMAIL/RESET_PASSWORD del repositorio users que se actualizan en este corte. Filas previas NULL se presentan LEGACY_UNKNOWN, no se deduce envío real. Solo el dispatcher valida token al terminar. UNKNOWN outcome posterior a envío real y fuera de ventana proveedor queda DELIVERY_UNCERTAIN sin reenvío automático interminable. No cambiar CHECK de estados para inventar SIMULATED; usar SENT + modo/fecha.

Payload discriminado cifrado; auth conserva expiración/token y negocio solo eventId/template/targetPath y destinatario mínimo. Test sink usa Map<taskId,envelope> acotada y efímera; no logs ni endpoint de contenido. Persisten estado/intentos; worker nuevo no necesita recordar la Map para saber que una tarea se completó.

## 7. Administración, categorías y reportes

Categories conserva id/slug/name/listing_type/active. Al crear, el servidor asigna id=cat-UUID y slug=id (ambos únicos y estables); el body no acepta id ni slug libres. Cambiar nombre no cambia slug ni referencias. Legado conserva slugs existentes, sin renombrarlos. Nuevo lock/timestamps; DELETE HTTP desactiva, nunca borra referencias. PATCH puede rehabilitar con motivo, sin activar publicaciones pausadas/restringidas. Moderación registra objetivo único usuario/publicación, acción RESTRICT/REHABILITATE, reason, admin/date, operation_id único para nuevas filas.

Suspensión cambia users_accounts.enabled=0, incrementa auth_version y revoca sesiones activas por participante del módulo users, todo en batch auditable. Rehabilitar habilita para un nuevo login, no restaura sesiones. No se crean administradores ni se relaja MFA en este Slice. Denegar autosuspensión administrativa si dejaría operación sin autorización; gestión de privilegios fuera de alcance.

Audit entries existentes inmutables con actor/action/entity/date y metadata mínima {reason,result,operationId} cuando aplique. No copiar objetos privados ni metadata_json arbitrario en reportes. La marca de revisión de negocio se deriva de entradas auditables relevantes y monotónicas; lectura/export no se interpreta como mutación del negocio. Exportación de auditoría limita rowid<=auditCutoff del preview, preservando el mismo prefijo inmutable.

Report criteria: kind agreements/payments/tutoring/incidents/audit; from inclusivo/to exclusivo; categoryId/facultyId opcionales solo donde aplican, representando UNKNOWN explícitamente. Acuerdos fecha created_at; pagos fecha de reporte vigente o received_at para medida confirmada; tutorías starts_at; incidencias created_at; auditoría created_at. No agrupar auditoría por facultad/categoría inventada: filtros incompatibles→422.

Fingerprint firmado vincula actor, criterios, corte/marcador y tipo. Lecturas preview/export usan batch consistente de proyecciones propietarias; un cambio de negocio relevante desde preview→409 REPORT_CHANGED. Estado no histórico no se reconstruye desde timestamp. Pagos: un registro por pago, latest report para reportado y confirmed_report_version para confirmado; reembolsos aparte con source_status, no restar o renombrar original. Facultad es afiliación actual del oferente, user/listing incident la del objetivo cuando exista, sino UNKNOWN; no afirmar facultad histórica.

XLSX: hojas Datos/Resumen/Criterios y, para pagos, Reembolsos; tipos explícitos, texto no fórmula, sin macros/hipervínculos. Máximo5000 filas totales/100000 celdas; exceso422, sin archivo parcial. MIME oficial XLSX, attachment, no-store/nosniff. Falla generación→sin éxito auditado; antes de entrega revalidar ADMIN/MFA y registrar exportación.

## 8. Idempotencia y guardas S3

administration_idempotency_keys conserva PK(actor_id,operation,request_key). Para operation S3.* campos actor_session_id/auth_version/guard_json obligatorios; JSON incluye action discriminada, target, expected locks y solo snapshots mínimos sin datos de cobro, enlaces/acceso de sesión ni contenido de evidencia. HMAC de payload canónico, incluyendo SHA del archivo; response_json almacena {resource:{type,id}} o referencia de lectura, nunca archivo, enlace o cuerpo financiero.

Guard INSERT inicial valida actor actual, rol/MFA, sesión/auth_version y versiones dentro del batch; después fragmentos de dueños, auditoría y eventos/correo. Si cualquier sentencia falla, toda la fila de idempotencia también se revierte. Replay verifica hash y permiso vigente, y retorna referencia original+versiones actuales. Keys S2 sin campos nuevos siguen insertándose como antes; no se reconstruye agreements_operation_guards ni se falsifica STUDENT para ejecutar ADMIN.

## Invariantes y pruebas obligatorias

1. Activo availability sin overlap interoferta; confirmado reservation sin overlap ni pérdida de dinero; terminal no reactiva.
2. Snapshot horario aceptado antes de reserva; no se fabrican condiciones de legado.
3. Límite2, umbral43200, contraparte, CAS y contención al decidir; fallo conserva horario y cuota.
4. Archivo PRIVATE/contexto/owner y máximo5 inclusive bajo concurrencia; permiso revocado se vuelve a comprobar.
5. REVIEW exige COMPLETED+contraparte+único y reputación coincide; resolución no confirma hechos por las partes.
6. Moderación/auditoría/evento/aviso/tarea se confirman juntos; fallo correo externo posterior no revierte negocio.
7. Lease vencido no finaliza como emisor actual; TEST no llama red; legado no aparece como envío real inventado.
8. XLSX válido, fórmulas neutrales, snapshot/permiso verificables; ningún dato privado en cache pública o export.

### Compatibilidad de sobres de autenticación

Los templates actuales son VERIFY_EMAIL/RESET_PASSWORD y el sobre cifrado legado es
{to,url,expiresAt}, sin kind. El dispatcher conserva esos nombres y reconoce el sobre
por template; los nuevos sobres pueden tener kind igual al template. No se reescribe
ciphertext legado. SENT antiguo con delivery_mode NULL permanece LEGACY_UNKNOWN.
Si una tarea legada recibe un nuevo intento, su modo actual se registra explícitamente
como el de ese intento, sin afirmar cómo fueron intentos anteriores. Un intento real
anterior de resultado incierto sin fecha verificable requiere revisión ADMIN, no envío
ciego. Nuevas tareas de acceso incluyen delivery_mode desde el mismo batch del usuario.

## Registro de campos canonicos

Identificadores exactos para trazabilidad de tareas. Las restricciones transversales y
relacionales de los apartados anteriores se aplican además del tipo/constraint listado.
Esto registra nombres existentes/aditivos; no crea columnas ni modifica reglas aprobadas.
Los campos no alterados de S1/S2 se preservan al integrar nuevas funciones.

| Entity.field | Definición canónica y sección aplicable |
| --- | --- |
| `tutoring_offers.listing_id` | TEXT PRIMARY KEY REFERENCES catalog_listings(id); columna existente, invariantes del apartado propietario. |
| `tutoring_offers.tutor_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_offers.course` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_offers.topic` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_offers.duration_minutes` | INTEGER NOT NULL CHECK (duration_minutes>0); columna existente, invariantes del apartado propietario. |
| `tutoring_offers.school_id` | TEXT NULL FK users_schools; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_offers.allowed_modalities_json` | TEXT NULL (array sin duplicados de IN_PERSON/ONLINE); adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_offers.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_offers.updated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_availability.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `tutoring_availability.tutor_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_availability.starts_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_availability.ends_at` | INTEGER NOT NULL CHECK (ends_at>starts_at); columna existente, invariantes del apartado propietario. |
| `tutoring_availability.active` | INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)); columna existente, invariantes del apartado propietario. |
| `tutoring_availability.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_availability.updated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_requests.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `agreements_requests.listing_id` | TEXT NOT NULL REFERENCES catalog_listings(id); columna existente, invariantes del apartado propietario. |
| `agreements_requests.buyer_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `agreements_requests.seller_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `agreements_requests.status` | TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONTINUE','REJECTED')); columna existente, invariantes del apartado propietario. |
| `agreements_requests.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `agreements_requests.resolved_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `agreements_requests.lock_version` | INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1); columna existente de 0006. |
| `agreements_requests.tutoring_availability_id` | TEXT NULL FK; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_requests.tutoring_starts_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_requests.tutoring_ends_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_requests.tutoring_modality` | TEXT NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.agreement_id` | TEXT NOT NULL REFERENCES agreements_agreements(id); columna existente, invariantes del apartado propietario. |
| `agreements_versions.version` | INTEGER NOT NULL CHECK (version>=1); columna existente, invariantes del apartado propietario. |
| `agreements_versions.amount_cents` | INTEGER NOT NULL CHECK (amount_cents>0); columna existente, invariantes del apartado propietario. |
| `agreements_versions.currency` | TEXT NOT NULL DEFAULT 'PEN' CHECK (currency='PEN'); columna existente, invariantes del apartado propietario. |
| `agreements_versions.conditions` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `agreements_versions.due_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `agreements_versions.created_by` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `agreements_versions.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `agreements_versions.tutoring_availability_id` | TEXT NULL FK; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.tutoring_starts_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.tutoring_ends_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.tutoring_modality` | TEXT NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.tutoring_duration_minutes` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `agreements_versions.tutoring_access_not_before` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.listing_id` | TEXT NOT NULL REFERENCES tutoring_offers(listing_id); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.agreement_id` | TEXT NOT NULL UNIQUE REFERENCES agreements_agreements(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.tutor_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.student_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.starts_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.ends_at` | INTEGER NOT NULL CHECK (ends_at>starts_at); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.modality` | TEXT NOT NULL CHECK (modality IN ('IN_PERSON','ONLINE')); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.status` | TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','PENDING_PAYMENT','CONFIRMED','REJECTED','CANCELLED')); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.version` | INTEGER NOT NULL DEFAULT 1 CHECK (version>=1); columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_reservations.availability_id` | TEXT NULL FK; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.agreement_version` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.duration_minutes` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.reschedule_count` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.updated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.last_confirmation_code` | TEXT NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reservations.last_confirmation_attempt_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reschedules.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.reservation_id` | TEXT NOT NULL REFERENCES tutoring_reservations(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.proposed_by` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.starts_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.ends_at` | INTEGER NOT NULL CHECK (ends_at>starts_at); columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.status` | TEXT NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','ACCEPTED','REJECTED')); columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.resolved_by` | TEXT REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.resolved_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `tutoring_reschedules.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reschedules.reservation_version` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reschedules.previous_starts_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reschedules.previous_ends_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_reschedules.availability_id` | TEXT NULL FK; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_session_access.reservation_id` | TEXT PRIMARY KEY REFERENCES tutoring_reservations(id); columna existente, invariantes del apartado propietario. |
| `tutoring_session_access.access_encrypted` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_session_access.key_version` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_session_access.updated_by` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `tutoring_session_access.updated_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `tutoring_session_access.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `tutoring_session_access.not_before` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_reviews.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `trust_reviews.agreement_id` | TEXT NOT NULL REFERENCES agreements_agreements(id); columna existente, invariantes del apartado propietario. |
| `trust_reviews.author_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_reviews.subject_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_reviews.rating` | INTEGER NOT NULL CHECK (typeof(rating)='integer' AND rating BETWEEN 1 AND 5); columna existente, invariantes del apartado propietario. |
| `trust_reviews.comment` | TEXT NOT NULL DEFAULT ''; columna existente, invariantes del apartado propietario. |
| `trust_reviews.valid` | INTEGER NOT NULL DEFAULT 1 CHECK (valid IN (0,1)); columna existente, invariantes del apartado propietario. |
| `trust_reviews.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incidents.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `trust_incidents.reporter_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incidents.target_user_id` | TEXT REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incidents.target_listing_id` | TEXT REFERENCES catalog_listings(id); columna existente, invariantes del apartado propietario. |
| `trust_incidents.target_agreement_id` | TEXT REFERENCES agreements_agreements(id); columna existente, invariantes del apartado propietario. |
| `trust_incidents.reason` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incidents.status` | TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_REVIEW','RESOLVED')); columna existente, invariantes del apartado propietario. |
| `trust_incidents.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incidents.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incidents.updated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incidents.resolved_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incidents.access_scope` | TEXT NOT NULL DEFAULT REPORTER_ONLY; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incidents.target_agreement_status_snapshot` | TEXT NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incident_evidence.incident_id` | TEXT NOT NULL REFERENCES trust_incidents(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_evidence.media_id` | TEXT NOT NULL REFERENCES media_objects(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_evidence.added_by` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_evidence.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incident_access.incident_id` | TEXT NOT NULL REFERENCES trust_incidents(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_access.user_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_access.granted_by` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_access.justification` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incident_access.granted_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incident_access.revoked_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `trust_incident_access.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incident_resolutions.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `trust_incident_resolutions.incident_id` | TEXT NOT NULL REFERENCES trust_incidents(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_resolutions.admin_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `trust_incident_resolutions.resolution` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incident_resolutions.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `trust_incident_resolutions.operation_id` | TEXT NULL UNIQUE; adición de 0007 según la tabla y reglas del apartado propietario. |
| `trust_incident_resolutions.incident_version` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `media_objects.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `media_objects.owner_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `media_objects.object_key` | TEXT NOT NULL UNIQUE; columna existente, invariantes del apartado propietario. |
| `media_objects.context` | TEXT NOT NULL CHECK (context IN ('PROFILE','LISTING','PAYMENT','INCIDENT')); columna existente, invariantes del apartado propietario. |
| `media_objects.content_type` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `media_objects.size_bytes` | INTEGER NOT NULL CHECK (size_bytes>0); columna existente, invariantes del apartado propietario. |
| `media_objects.sha256` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `media_objects.state` | TEXT NOT NULL DEFAULT 'STAGED' CHECK (state IN ('STAGED','CLAIMED','ABANDONED')); columna existente, invariantes del apartado propietario. |
| `media_objects.claimed_entity_id` | TEXT; columna existente, invariantes del apartado propietario. |
| `media_objects.claimed_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `media_objects.abandoned_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `media_objects.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `media_objects.visibility` | TEXT NOT NULL DEFAULT 'PRIVATE' CHECK(visibility='PRIVATE'); columna existente de 0006. |
| `notifications_events.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `notifications_events.event_type` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_events.aggregate_type` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_events.aggregate_id` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_events.payload_json` | TEXT NOT NULL CHECK (json_valid(payload_json)); columna existente, invariantes del apartado propietario. |
| `notifications_events.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_events.published_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `notifications_notifications.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `notifications_notifications.event_id` | TEXT NOT NULL REFERENCES notifications_events(id); columna existente, invariantes del apartado propietario. |
| `notifications_notifications.user_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `notifications_notifications.type` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_notifications.target_path` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_notifications.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_notifications.read_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.event_id` | TEXT NOT NULL REFERENCES notifications_events(id); columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.user_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.template` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.encrypted_payload` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.key_version` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.status` | TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENDING','SENT','FAILED')); columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.attempts` | INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0); columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.next_attempt_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.lease_until` | INTEGER; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.provider_message_id` | TEXT; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.last_error_code` | TEXT; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.sent_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `notifications_email_tasks.delivery_mode` | TEXT NULL CHECK(TEST/RESEND); adición de 0007 según la tabla y reglas del apartado propietario. |
| `notifications_email_tasks.simulated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `notifications_email_tasks.lease_token` | TEXT NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `notifications_email_tasks.last_attempt_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `notifications_email_tasks.first_attempt_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `catalog_categories.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `catalog_categories.slug` | TEXT NOT NULL UNIQUE; columna existente, invariantes del apartado propietario. |
| `catalog_categories.name` | TEXT NOT NULL UNIQUE; columna existente, invariantes del apartado propietario. |
| `catalog_categories.listing_type` | TEXT NOT NULL CHECK (listing_type IN ('PRODUCT','SERVICE')); columna existente, invariantes del apartado propietario. |
| `catalog_categories.active` | INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)); columna existente, invariantes del apartado propietario. |
| `catalog_categories.lock_version` | INTEGER NOT NULL DEFAULT 1; adición de 0007 según la tabla y reglas del apartado propietario. |
| `catalog_categories.created_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `catalog_categories.updated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `catalog_categories.deactivated_at` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `users_accounts.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `users_accounts.email` | TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (email=lower(trim(email))); columna existente, invariantes del apartado propietario. |
| `users_accounts.password_hash` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_accounts.password_salt` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_accounts.password_algorithm` | TEXT NOT NULL DEFAULT 'PBKDF2-SHA256' CHECK (password_algorithm='PBKDF2-SHA256'); columna existente, invariantes del apartado propietario. |
| `users_accounts.password_iterations` | INTEGER NOT NULL CHECK (password_iterations>0); columna existente, invariantes del apartado propietario. |
| `users_accounts.password_pepper_version` | TEXT NOT NULL DEFAULT 'v1'; columna existente, invariantes del apartado propietario. |
| `users_accounts.role` | TEXT NOT NULL DEFAULT 'STUDENT' CHECK (role IN ('STUDENT','ADMIN')); columna existente, invariantes del apartado propietario. |
| `users_accounts.verified_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `users_accounts.enabled` | INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)); columna existente, invariantes del apartado propietario. |
| `users_accounts.auth_version` | INTEGER NOT NULL DEFAULT 1 CHECK (auth_version>=1); columna existente, invariantes del apartado propietario. |
| `users_accounts.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_accounts.updated_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_sessions.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `users_sessions.user_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `users_sessions.auth_version` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_sessions.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_sessions.expires_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `users_sessions.revoked_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `users_sessions.mfa_verified_at` | INTEGER; columna existente, invariantes del apartado propietario. |
| `catalog_listings.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `catalog_listings.owner_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `catalog_listings.type` | TEXT NOT NULL CHECK (type IN ('PRODUCT','SERVICE')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.category_id` | TEXT NOT NULL REFERENCES catalog_categories(id); columna existente, invariantes del apartado propietario. |
| `catalog_listings.title` | TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 120); columna existente, invariantes del apartado propietario. |
| `catalog_listings.description` | TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 10 AND 5000); columna existente, invariantes del apartado propietario. |
| `catalog_listings.search_text` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `catalog_listings.price_kind` | TEXT NOT NULL CHECK (price_kind IN ('FIXED','QUOTE')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.price_cents` | INTEGER; columna existente, invariantes del apartado propietario. |
| `catalog_listings.currency` | TEXT NOT NULL DEFAULT 'PEN' CHECK (currency='PEN'); columna existente, invariantes del apartado propietario. |
| `catalog_listings.condition` | TEXT CHECK (condition IN ('LIKE_NEW','GOOD','FAIR')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.service_kind` | TEXT CHECK (service_kind IN ('TUTORING','PROGRAMMING','DESIGN','PRINTING')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.modality` | TEXT CHECK (modality IN ('IN_PERSON','ONLINE','BOTH')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.status` | TEXT NOT NULL DEFAULT 'PAUSED' CHECK (status IN ('AVAILABLE','PAUSED','SOLD','UNAVAILABLE')); columna existente, invariantes del apartado propietario. |
| `catalog_listings.restricted` | INTEGER NOT NULL DEFAULT 0 CHECK (restricted IN (0,1)); columna existente, invariantes del apartado propietario. |
| `catalog_listings.version` | INTEGER NOT NULL DEFAULT 1 CHECK (version>=1); columna existente, invariantes del apartado propietario. |
| `catalog_listings.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `catalog_listings.updated_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.actor_id` | TEXT REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.action` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.entity_type` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.entity_id` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.metadata_json` | TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)); columna existente, invariantes del apartado propietario. |
| `administration_audit_entries.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.id` | TEXT PRIMARY KEY; columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.admin_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.user_id` | TEXT REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.listing_id` | TEXT REFERENCES catalog_listings(id); columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.action` | TEXT NOT NULL CHECK (action IN ('RESTRICT','REHABILITATE')); columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.reason` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_moderation_actions.operation_id` | TEXT NULL UNIQUE; adición de 0007 según la tabla y reglas del apartado propietario. |
| `administration_idempotency_keys.actor_id` | TEXT NOT NULL REFERENCES users_accounts(id); columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.operation` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.request_key` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.request_hash` | TEXT NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.status_code` | INTEGER NOT NULL CHECK (status_code BETWEEN 200 AND 599); columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.response_json` | TEXT NOT NULL CHECK (json_valid(response_json)); columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.created_at` | INTEGER NOT NULL; columna existente, invariantes del apartado propietario. |
| `administration_idempotency_keys.actor_session_id` | TEXT NULL FK users_sessions; adición de 0007 según la tabla y reglas del apartado propietario. |
| `administration_idempotency_keys.actor_auth_version` | INTEGER NULL; adición de 0007 según la tabla y reglas del apartado propietario. |
| `administration_idempotency_keys.guard_json` | TEXT NULL CHECK(json_valid cuando no NULL); adición de 0007 según la tabla y reglas del apartado propietario. |
| `ReportCriteria.kind` | agreements/payments/tutoring/incidents/audit; proyección allowlist de contracts/reports.md. |
| `ReportCriteria.from` | RFC3339/UTC inclusivo; rango coherente con to. |
| `ReportCriteria.to` | RFC3339/UTC exclusivo, posterior a from. |
| `ReportCriteria.categoryId` | Opcional; UNKNOWN no equivale a TODOS; incompatible con audit. |
| `ReportCriteria.facultyId` | Opcional, afiliación actual explícita; incompatible con audit. |
| `ReportCriteria.fingerprint` | Firmado y ligado a actor/criterios/corte/marcador; cambio relevante exige refrescar. |
| `ReportCriteria.asOf` | Corte observable consistente, no reconstrucción histórica inventada. |
| `ReportCriteria.auditCutoff` | Prefijo rowid de auditoría inmutable del preview; no incluir registros posteriores. |
| `ExportWorkbook.rowCount` | Máximo5000 filas no vacías en todas las hojas, encabezados/resumen/criterios incluidos; no truncar. |
| `ExportWorkbook.cellCount` | Máximo100000 celdas no vacías en todo el libro; exceso rechaza. |
| `ExportWorkbook.sheets` | Datos/Resumen/Criterios, más Reembolsos en payments; sin hojas ocultas/macros. |
| `ExportWorkbook.cells` | Allowlist, strings t=s sin f/F ni links, números t=n, fechas ISO UTC; sin secretos. |
| `ExportWorkbook.mime` | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; attachment/no-store/nosniff. |
| `ExportWorkbook.bytes` | ZIP/OOXML válido y abrible por lector independiente; no CSV renombrado. |
| `agreements_agreements.id` | TEXT PRIMARY KEY; campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.request_id` | TEXT NOT NULL UNIQUE REFERENCES agreements_requests(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.listing_id` | TEXT NOT NULL REFERENCES catalog_listings(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.buyer_id` | TEXT NOT NULL REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.seller_id` | TEXT NOT NULL REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.status` | TEXT NOT NULL DEFAULT 'PENDING_ACCEPTANCE' CHECK (status IN ('PENDING_ACCEPTANCE','ACCEPTED','CANCELLED','COMPLETED')); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.current_version` | INTEGER NOT NULL DEFAULT 1 CHECK (current_version>=1); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.lock_version` | INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1); campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.created_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `agreements_agreements.updated_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.id` | TEXT PRIMARY KEY; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.agreement_id` | TEXT NOT NULL UNIQUE REFERENCES agreements_agreements(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.receiver_id` | TEXT NOT NULL REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.status` | TEXT NOT NULL DEFAULT 'UNREPORTED' CHECK (status IN ('UNREPORTED','REPORTED','OBSERVED','RECEIVED')); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.received_by` | TEXT REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.received_at` | INTEGER; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.lock_version` | INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.created_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_records.confirmed_report_version` | INTEGER; definición existente0006, no cambiar su semántica. |
| `payments_reports.payment_id` | TEXT NOT NULL REFERENCES payments_records(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.report_version` | INTEGER NOT NULL CHECK (report_version>=1); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.reporter_id` | TEXT NOT NULL REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.amount_cents` | INTEGER NOT NULL CHECK (amount_cents>0); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.method` | TEXT NOT NULL CHECK (method IN ('YAPE','PLIN','TRANSFER')); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.paid_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.reference` | TEXT; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.evidence_id` | TEXT NOT NULL REFERENCES media_objects(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.created_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_reports.payment_details_id` | TEXT REFERENCES payments_details(id); definición existente0006, no cambiar su semántica. |
| `payments_reports.details_version` | INTEGER; definición existente0006, no cambiar su semántica. |
| `payments_reports.details_snapshot_encrypted` | TEXT; definición existente0006, no cambiar su semántica. |
| `payments_reports.snapshot_key_version` | TEXT; definición existente0006, no cambiar su semántica. |
| `payments_reports.clarification` | TEXT; definición existente0006, no cambiar su semántica. |
| `payments_refunds.id` | TEXT PRIMARY KEY; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.payment_id` | TEXT NOT NULL REFERENCES payments_records(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.amount_cents` | INTEGER NOT NULL CHECK (amount_cents>0); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.reason` | TEXT NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.status` | TEXT NOT NULL CHECK (status IN ('REPORTED','CONFIRMED','DISPUTED')); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.evidence_id` | TEXT REFERENCES media_objects(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.reported_by` | TEXT NOT NULL REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.confirmed_by` | TEXT REFERENCES users_accounts(id); campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.created_at` | INTEGER NOT NULL; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.confirmed_at` | INTEGER; campo S2 conservado al coordinar o proyectar Slice3. |
| `payments_refunds.lock_version` | INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1); definición existente0006, no cambiar su semántica. |
| `payments_refunds.source_report_version` | INTEGER; definición existente0006, no cambiar su semántica. |
| `payments_refunds.source_payment_status` | TEXT; definición existente0006, no cambiar su semántica. |
| `payments_refunds.cancelled_agreement_version` | INTEGER; definición existente0006, no cambiar su semántica. |
| `catalog_cache_state.id` | INTEGER PK, único registro id=1 existente en0002; preservar ADR-10. |
| `catalog_cache_state.revision` | INTEGER NOT NULL DEFAULT0, revision>=0; incrementar en cambios públicos pertinentes dentro del batch, sin resetear. |
