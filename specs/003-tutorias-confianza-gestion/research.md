# Investigación y decisiones — Slice 3

Fecha: 2026-12-11. Diseño, sin instalar dependencias, aplicar SQL ni acreditar pruebas de implementación.

## R01. Políticas aprobadas y límites de continuidad

**Decision**: Adoptar el pedido de planificación y la aclaración del usuario: máximo dos reprogramaciones aceptadas durante toda la vida de la reserva, siempre con consentimiento de contraparte. La propuesta debe crearse al menos 43 200 segundos antes del inicio vigente; igualdad admite, menor rechaza. El nuevo intervalo debe estar en futuro al proponer y resolver. La aceptación puede producirse después del límite de 12 horas si la propuesta se presentó a tiempo y la sesión vigente aún no empezó; no hay aceptación por silencio. Rechazos/conflictos/reintentos no consumen cuota.

**Rationale**: La aclaración fue «Siempre consentimiento y solicitud con al menos 12 h; dentro de ese plazo se rechaza». RN-09 exige contraparte y preservar horario hasta aceptación válida. La antelación se mide contra la sesión vigente, no contra el reloj del navegador.

**Alternatives considered**: Reprogramación unilateral con aviso, consentimiento que dispense el plazo o contar propuestas fallidas: descartados por la aclaración y la regla de consentimiento.

Las reservas nuevas requieren acuerdo ACCEPTED y snapshot de horario aceptado. El dinero CONFIRMED es necesario para confirmar reserva, no para crear PENDING_PAYMENT. La lectura de sesión exige además reserva CONFIRMED y acuerdo ACCEPTED; no basta haber recibido dinero si el horario está en conflicto. Tutor puede registrar acceso antes, pero PUT responde solo metadatos; GET revela contenido a tutor/estudiante con todos los gates, no a ADMIN. Una condición aceptada puede restringir más (p. ej. fecha de acceso), nunca omitir pago/confirmación. No se incorpora autorización genérica para saltarse esos gates.

Se aprueban cinco evidencias por incidencia y acceso de ambas partes a **nuevas incidencias de su acuerdo**. Se conserva confidencialidad de incidencias legadas y de objetivos usuario/publicación no vinculados a un acuerdo: reportante y personal asignado, no todos los usuarios afectados. ADMIN mantiene MFA y asignación contextual auditada. La política no significa que cualquier ADMIN o parte pueda ver cualquier archivo.

## R02. Reserva sin perder dinero ante conflicto

**Decision**: Reutilizar los participantes D1 y el batch de CONFIRM_PAYMENT. Primero se registra RECEIVED y su revisión, luego el participante tutoring ejecuta UPDATE condicional que confirma solo si acuerdo/participantes/snapshot/disponibilidad/no-overlap lo permiten. Para un conflicto normal no lanza ABORT después del pago: conserva PENDING_PAYMENT y escribe código de resultado/aviso; cancelada/rechazada sigue terminal. Los triggers defensivos siguen vigentes. Una confirmación explícita posterior usa el mismo predicado sin volver a confirmar dinero.

**Rationale**: Un batch que intente confirmar reserva a ciegas y choque con el trigger revierte el pago, violando RN-07. El predicado y la escritura se ejecutan en el mismo batch serializado, no con un bloqueo en memoria ni SELECT seguido de UPDATE desprotegido.

**Alternatives considered**: Capturar excepción de trigger y considerar pago confirmado, dos commits sin seguimiento durable, y locks locales: rechazados. Un fallo real de almacenamiento del batch devuelve error y permite retry; no se declara confirmación persistida si no hubo commit.

La respuesta HTTP de CONFIRM_PAYMENT conserva el DTO estricto de Slice 2. GET de reserva expone resultado y estado separados. Si no existía reserva, el evento de pago no crea una con un horario inventado; crearla después reevalúa dinero/disponibilidad en su batch.

Fuentes: [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/), [sentencias D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/). No usar BEGIN/COMMIT/SAVEPOINT manual ni suponer que UPDATE cero filas aborta.

## R03. Guardas nuevas sin reconstruir historia

**Decision**: Las acciones cerradas de agreements_operation_guards y el gate STUDENT de 0006 no se amplían renombrando tablas. Agregar columnas nullable actor_session_id, actor_auth_version y guard_json a administration_idempotency_keys. Los comandos S3.* reservan esa clave como primera sentencia y disparan guardas de sesión, rol/MFA, CAS, participación y negocio; continúan con fragmentos de módulos propietarios, auditoría y avisos en el mismo batch.

**Rationale**: operation es texto libre y ya hay unicidad por actor/operación/key. Permite migración solo aditiva, sin borrar claves previas ni reconstruir tablas referenciadas. Los comandos S2 conservan la inserción final y guardas antiguas. Una clave S3 necesita guard_json completo; usar otra operación no es una ruta accesible al cliente.

**Alternatives considered**: Reutilizar una acción S2 para ADMIN, reconstruir guardas/auditoría o nueva tabla de negocio: rechazados. El plan no confunde asignación de idempotencia con éxito: si falla una sentencia, también se revierte la fila inicial.

## R04. Especialización e intención anterior al acuerdo

**Decision**: catalog_listings sigue siendo la publicación; tutoring_offers agrega curso/tema/escuela/duración/modalidades. La intención horaria opcional vive en agreements_requests y se copia a campos estructurados inmutables de agreements_versions. Solo tras aceptación bilateral se crea tutoring_reservations. Nueva versión previa a aceptación puede cambiar horario; reprogramación de reserva confirmada es consentimiento separado de horario sin cambiar importe.

**Rationale**: No se puede crear una reserva que exige ACCEPTED antes del consentimiento ni probar que se aceptó un horario únicamente por texto libre. No duplicar solicitudes M04 ni crear otro módulo.

**Alternatives considered**: Reserva confirmada con comprobante, versión aceptada reescrita, y reconstrucción de un horario desde texto histórico: rechazados. Legado sin snapshot permanece explícito y no obtiene reserva nueva por inferencia; debe contratarse con nuevas condiciones completas.

## R05. Evidencia de incidentes y privacidad

**Decision**: Usar media_objects contexto INCIDENT y visibility PRIVATE existentes, con inspector estructural de imágenes/PDF por puerto reutilizable de plataforma, nunca importando infraestructura privada de payments en trust. POST evidencia sube y vincula un archivo por operación; máximo cinco links total, comprobado en guard/triggers. Solo reportante añade antes de resolución. Las partes leen incidencias nuevas de su propio acuerdo; ADMIN requiere MFA+asignación activa justificada. Objetivos usuario/publicación y legado quedan REPORTER_ONLY.

**Rationale**: Las pruebas de incidencia tienen permisos distintos de comprobantes de pago. No se publican objetos R2, URLs firmadas de larga duración ni permisos derivados del ID. Un PUT exitoso en R2 seguido de fallo D1 deja únicamente objeto privado sin vínculo autorizado; no se inventa política de eliminación.

**Alternatives considered**: ACL pública del bucket, compartir expedientes antiguos retroactivamente y permitir adjuntos ajenos por ID: rechazados. No se afirma antivirus ni sanitización de PDF.

## R06. Outbox duradero y simulación en memoria

**Decision**: Emitir evento, aviso y tarea cifrada de correo en el mismo batch para la matriz de hechos de negocio aprobada. Mantener D1 durable; MAIL_MODE=test solo cambia el adaptador de despacho a sink en memoria inyectado/predeterminado, acotado por taskId, sin red ni logs de payload. Nuevo delivery_mode=TEST/RESEND, simulated_at y lease_token. SENT+TEST no equivale a entrega real; NULL legado se informa como LEGACY_UNKNOWN.

El dispatcher se generaliza por plantilla discriminada VERIFY_EMAIL/RESET_PASSWORD/BUSINESS_NOTIFICATION. Mantiene los sinks usados por las pruebas actuales. El adaptador actual deja TEST pendiente sin sink y presupone expiresAt de correo de acceso: debe corregirse para procesar correo de negocio y completar simulación también en desarrollo sin sink explícito.

Claim incluye estado, next_attempt_at<=now y lease vencido; marca resultado solo si conserva lease_token. Lote 20, lease 60 s, backoff inicial 30 s con tope 3600 s como parámetros operativos, no vencimientos de negocio. Una entrega real incierta tras caída no se reenvía ilimitadamente después de la ventana de deduplicación del proveedor: queda FAILED con DELIVERY_UNCERTAIN para revisión/reintento ADMIN motivado. Auth expirada sigue TOKEN_EXPIRED sin envío.

**Rationale**: La cola en memoria se perdería entre isolates; el sink simulado sí puede ser efímero porque el resultado persiste. Dos dispatchers no deben cerrar el lease del otro.

**Alternatives considered**: Enviar antes de commit, proveedor en la transacción y prometer entrega exactamente una vez: rechazados. [Resend idempotencia](https://resend.com/docs/dashboard/emails/idempotency-keys) documenta ventana de 24 h; usar taskId estable, persistir resultado y no reenviar SENT. Se conservan gates que impiden modo test en staging/production.

## R07. Excel real en Workers

**Decision**: Elegir SheetJS CE 0.20.3, fijado desde [tarball oficial](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz), con integridad de lockfile y licencia Apache 2.0. Módulo ESM solo en infrastructure, detrás de ReportExporterPort. write con bookType=xlsx, type=array, compression=true produce Uint8Array/Response; nunca writeFile, fs o servidor Node. No instalar durante planificación.

**Rationale**: El [fabricante](https://cdn.sheetjs.com/) indica que npm xlsx está desactualizado. La versión elegida supera las correcciones documentadas en [CVE-2024-22363](https://cdn.sheetjs.com/advisories/CVE-2024-22363); no se afirma ausencia de futuras vulnerabilidades. El import ESM y la generación binaria encajan con runtime Worker, pero requieren prueba real y medición de bundle durante implementación.

**Alternatives considered**: CSV con extensión .xlsx, generar en servidor Node, macros o importar hojas arbitrarias: rechazados. [Escritura](https://docs.sheetjs.com/docs/api/write-options/), [celdas](https://docs.sheetjs.com/docs/csf/cell/), [ESM](https://docs.sheetjs.com/docs/getting-started/installation/frameworks/).

Usar allowlist de columnas, texto como celda t=s y nunca f/F, macros o links automáticos; números t=n, fechas ISO con zona. No exportar metadata_json crudo, evidencias, QR, destinos o enlaces privados. Máximo inicial 5000 filas totales/100000 celdas y 5 hojas según tipo de reporte; 422 EXPORT_TOO_LARGE pide acotar filtros, sin truncado silencioso. Es límite operativo conservador, no capacidad medida; Workers tiene [128 MB por isolate](https://developers.cloudflare.com/workers/platform/limits/), compartidos entre peticiones.

Validar ZIP/OOXML, relaciones y hojas, además de abrir con lector independiente (openpyxl en tooling de validación); PK o extensión no bastan. Medir tiempo/memoria con fixture límite antes de aumentar topes.

## R08. Reportes y consistencia

**Decision**: Reportes acuerdos/pagos/tutorías/incidencias/auditoría con período UTC semiabierto, filtros por categoría/facultad actuales y corte identificado. El dashboard devuelve fingerprint por tipo; descarga lo presenta. Batch de lectura con proyecciones de módulos propietarios y marcador de auditoría de negocio produce snapshot consistente. Cambios pertinentes desde la vista previa producen 409 REPORT_CHANGED y obligan a refrescar; no se promete snapshot histórico por fecha sin historial de datos.

Auditoría es inmutable: exportación de audit usa además cutoff de rowid del preview. Export/read logs no incrementan el marcador de negocio; sí lo hacen escrituras que afectan proyecciones. Export no se emite hasta revalidar ADMIN+MFA y registrar auditoría. La generación del archivo puede ocurrir fuera de D1 sobre DTO allowlist; si falla, no se registra éxito ni se entrega archivo incompleto.

**Rationale**: Misma consulta en dos momentos no garantiza mismos totales por sí sola. No se agrega una tabla de exports ni se inventa historial de afiliación; facultad se etiqueta actual y desconocida es Sin facultad.

## R09. Legado, caché y calidad

**Decision**: 0007 solo columnas, índices y triggers/checks faltantes; 0001–0006 intactos. Preflight rechaza datos ambiguos sin eliminar historia. Backfill solo determinista; no inventar escuela/horario, origen real de correo o permiso. Cache invalidation de categorías/cuentas/reseñas ya existe en 0002; no duplicarlo. Especialización tutoring que modifica contenido público invalida revisión del catálogo en su batch.

Pruebas Workers/D1/R2 reales, arquitectura pura, contratos OpenAPI y recorridos React/Playwright incluyen regresión S1/S2, carrera de sesión ya corregida y Excel real. Los archivos documentales no requieren tsc; toda implementación posterior sí exige tsc --noEmit en todos los proyectos antes de completar tareas. No se inventan resultados humanos o de producción.

## R10. Hallazgos de compatibilidad revisados

**Decision**: Mantener modalidad SQL BOTH (no HYBRID) y modalidad de sesión IN_PERSON/ONLINE.
La categoría exige slug NOT NULL UNIQUE: CreateCategory recibe nombre/tipo/motivo,
el servidor genera id=cat-UUID y slug=id; nombre editable no altera identidad/slug.
Los templates reales de acceso VERIFY_EMAIL/RESET_PASSWORD y payload legado sin kind
se reconocen por plantilla, sin reescribir ciphertext ni inventar modo de envío histórico.
Actualizar los enqueue existentes de users para modo explícito de nuevas tareas.

**Rationale**: Inspección de 0001 y d1-users-repository; evita CHECK fallido, NOT NULL slug
y pérdida de correos de acceso pendientes al cambiar dispatcher.

**Alternatives considered**: Renombrar datos de catálogo, exigir al usuario un slug técnico,
o ignorar el payload legado: rechazados.
