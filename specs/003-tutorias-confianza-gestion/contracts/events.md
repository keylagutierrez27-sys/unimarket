# Matriz de eventos, avisos y correo

Aprobación del pedido: emisión dentro de flujos M04/M05/tutoring/trust/administration. Se reutiliza notifications_events; el mismo batch guarda notificación y email_task para cada destinatario elegible de esta matriz. No se envía al propio actor salvo aviso de resultado compartido expresamente; UNIQUE por evento/destinatario/tipo o plantilla deduplica. La generación de correo solo usa plantillas allowlist, no texto arbitrario del body.

| Hecho | Destinatarios de aviso/correo BUSINESS_NOTIFICATION | Ruta interna |
| --- | --- | --- |
| CREATE_REQUEST / DECIDE_REQUEST | Oferente / solicitante respectivamente | /solicitudes/:id |
| CREATE_AGREEMENT / PROPOSE_VERSION / ACCEPT_VERSION | Contraparte; aceptación conjunta a ambos sin duplicar destinatario/evento | /acuerdos/:id |
| REPORT_PAYMENT (incluye aclaración) | Receptor | /acuerdos/:id |
| OBSERVE_PAYMENT / CONFIRM_PAYMENT | Comprador; el receptor ya conoce su acción | /acuerdos/:id |
| FULFILLMENT / RECEIPT | Comprador / vendedor | /acuerdos/:id |
| COMPLETE / CANCEL / DECIDE_CANCELLATION | Partes afectadas; distingue propuesta, rechazo y cancelación efectiva | /acuerdos/:id |
| REPORT_REFUND / CONFIRM_REFUND | Comprador / vendedor | /acuerdos/:id |
| RESERVATION_CREATED / CONFIRMED / CONFLICT / CANCELLED | Tutor y estudiante elegibles; resultado del horario, sin otro reservante | /tutorias/reservas/:id |
| RESCHEDULE_PROPOSED / DECIDED | Contraparte / proponente | /tutorias/reservas/:id |
| SESSION_ACCESS_UPDATED | Estudiante solo si reserva confirmada/pagada; nunca enlace en payload | /tutorias/reservas/:id |
| REVIEW_CREATED | Contraparte valorada | /oferentes/:userId |
| INCIDENT_CREATED | Reportante y responsables asignados si existen; no difusión a todos los ADMIN por correo | /incidentes/:id o /administracion/incidentes/:id |
| INCIDENT_ASSIGNED / REVIEW_STARTED | Personal asignado y reportante para cambio de seguimiento visible | Misma ruta por rol |
| INCIDENT_RESOLVED | Reportante, partes autorizadas de nuevo caso de acuerdo y personal asignado | Misma ruta por rol |
| LISTING_RESTRICTED / REHABILITATED | Propietario | /mis-publicaciones |
| USER_RESTRICTED / REHABILITATED | Titular, notificación duradera y correo mínimo aun si no puede abrir detalle hasta rehabilitar | /perfil |

VERIFY_EMAIL/RESET_PASSWORD mantienen sus correos propios y vencimiento24h, sin duplicar una notificación de negocio ni exponer token públicamente. Para usuario suspendido, guardar aviso y correo mínimo con estado de cuenta; no intentar crear una ruta que omita el bloqueo de sesión. Su lectura requiere recuperar elegibilidad.

Lecturas, read-all, staging/archivo adjunto, vistas de dashboard, exportaciones, intentos rechazados y cambios de categoría sin destinatario no envían correos masivos: tienen su auditoría donde aplique. Eventos de archivos no contienen contenido privado y no provocan otro aviso de pago antes de que el reporte se registre.

Envelope negocio cifrado: {kind:BUSINESS_NOTIFICATION,eventId,userId,template,subjectKey,targetPath}. Se resuelve correo vigente mediante users al encolar, por puerto permitido; no guardar correo en notifications_events, audit o idempotencia. Subject/text se renderiza desde constantes localizadas, sin incluir reason detallado de denuncia/observación ni enlace de sesión/QR/cuenta. El enlace es APP_ORIGIN+path allowlist; autenticación y permiso se revalidan al abrir.

## Despacho

Cola D1 duradera + batch de negocio; scheduled/ctx.waitUntil despiertan dispatcher después del commit. MODE TEST usa MemoryEmailSender Map acotada, nunca fetch externo, retorna identificador test/taskId y simulated_at. MODE RESEND usa taskId de idempotencia, payload mínimo y lease protegido. Claim/update marca due y leaseToken; emisor viejo no puede terminar trabajo recuperado por otro.

Conservar semántica PENDING/SENDING/SENT/FAILED; origen NULL legado significa LEGACY_UNKNOWN. No se migra por deducir modo de envíos anteriores. Tras fallo se registra código sanitizado, no stack/cuerpo privado. Reintentos técnicos no cambian negocio, no duplican aviso. Ventana de deduplicación24h y resultado incierto requieren revisión explícita antes de reenviar fuera de ventana. Retry ADMIN exige MFA, motivo y auditoría; no permite editar destino/contenido ni reenviar SENT.

## Pruebas mínimas

Un evento legítimo produce destinatarios exactos, una notificación/tarea por regla; no otros usuarios. Falla de una sentencia intermedia revierte negocio+eventos+audit+claves. Caída del proveedor conserva negocio y aviso, TEST no hace red, dos dispatchers concurrentes solo uno adquiere lease, token viejo no finaliza, mismo evento reenviado no duplica. Auth expirado no se envía, negocio no requiere expiresAt de token. Tareas antiguas no se califican como entrega real por backfill.

Compatibilidad: templates de autenticación reales VERIFY_EMAIL/RESET_PASSWORD, sobre
legado cifrado {to,url,expiresAt} sin kind, dispatch por template. Los nuevos sobres
son discriminados y los enqueue de users agregan delivery_mode. No cambiar ciphertext
ni modo de SENT antiguo. Un retry real de resultado incierto fuera de la ventana
requiere acknowledgeDuplicateRisk explícito y motivo auditado; no se permite en SENT.
