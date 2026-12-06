# Investigación y decisiones — Slice 2

Fecha: 2026-12-06. Contexto inspeccionado: código/lockfile actual, migraciones 0001–0005,
spec del corte y constitución. Investigación delegada de esquema y de arquitectura,
consolidada aquí; no se implementó código durante esta fase.

## R01. Compatibilidad con la base existente

**Decision**: Reutilizar agreements/payments de 0001. Siguiente migración **0006_slice2_operations.sql**,
ya que 0002–0005 pertenecen al Slice 1. Mantener SQL pago RECEIVED y reembolso CONFIRMED;
traducir en adaptadores a dominio/API CONFIRMED y REFUNDED, respectivamente.

**Rationale**: Triggers `agreements_completed_gate`, `payments_received_immutable` y los de
tutorías dependen de RECEIVED. Cambiar un literal exigiría reconstrucciones y riesgos ajenos
al corte. `agreement_versions` del requerimiento corresponde a `agreements_versions` real.

**Alternatives considered**: Sobrescribir0002 o reconstruir tablas por nombres de estados,
rechazados. REFUNDED en el eje pago destruiría independencia y el hecho de dinero reconocido.

## R02. Cancelación unilateral y anulación mutua

**Decision**: Unilateral desde PENDING_ACCEPTANCE/ACCEPTED con motivo, pago !=CONFIRMED y
entrega=PENDING. Es efectiva al registrar motivo/resolución/historia, atómicamente.
MUTUAL es propuesta motivada y decisión ACCEPT/REJECT de la contraparte; autor no resuelve
su propia propuesta. Admite pago confirmado o entrega reportada, pero no COMPLETED/CANCELLED.
Rechazar conserva el acuerdo. Una propuesta pendiente no congela automáticamente operación.

**Rationale**: Resuelve las políticas indicadas por el usuario sin inventar penalizaciones.
Para consentimiento mutuo se fija versión de condiciones y snapshot de locks de acuerdo/pago/
entrega; si cambian, la aceptación de la propuesta devuelve409 y exige nueva propuesta.
Esto evita que una anulación consentida sobre un estado distinto se aplique silenciosamente.

**Alternatives considered**: Cancelación libre con dinero recibido, resolución ADMIN o simple
solicitud que cancela por sí sola, rechazadas. No se anulan operaciones COMPLETED en este corte.

## R03. Devolución externa y cierre financiero

**Decision**: Un reembolso **total** por operación en este corte. Solo vendedor reporta con
evidencia privada y motivo cuando acuerdo=CANCELLED y pago=REPORTED/CONFIRMED; comprador
confirma recepción, resultado `refund.status=REFUNDED`. Pago original conserva su estado.
Se fija revisión de pago de referencia: la confirmada si existe, vigente si solo REPORTED.
Importe de devolución debe coincidir con el importe de esa revisión. No se toma como cero
un pago que todavía no está confirmado. No se implementan cuotas/reembolsos parciales.

**Rationale**: El usuario pide cerrar el ciclo con evidencia y conformidad del comprador,
no ejecutar una transferencia ni reescribir el pago original. Un reporte de devolución
no implica REFUNDED. El caso REPORTED→devolución confirmada es válido y conserva REPORTED.

**Alternatives considered**: Cerrar al subir archivo, confirmar por vendedor/ADMIN, o sumar
parciales sin política, rechazados. Estados DISPUTED heredados se leen como incidencia de
devolución, no REFUNDED; no se crean ni resuelven automáticamente en este corte.

## R04. Atomicidad, guardas e idempotencia

**Decision**: D1 batch mediante unidad de operación inyectada y builders por módulo; guardas
persistentes que abortan explícitamente al fallar precondiciones. Primer read consistente
desde primary y revalidación en escritura. El lock_version de acuerdo serializa todas las
mutaciones que afectan consentimiento/pago/entrega/cancelación/reembolso. SQL/SDK solo en infraestructura.

**Rationale**: `batch` ejecuta sus sentencias en orden y revierte el conjunto si alguna falla;
UPDATE de cero filas no es fallo. Un read previo no impide carreras. Reutilizar tabla de
idempotencia con hash de comando y resultado por referencia, sin datos financieros en claro.

**Alternatives considered**: Locks en memoria, get+update no coordinado o BEGIN manual,
rechazados. No ampliar guardas PROFILE/LISTING: tabla nueva específica y triggers de contexto.

Fuentes: [D1 batch y sesiones](https://developers.cloudflare.com/d1/worker-api/d1-database/),
[claves foráneas D1](https://developers.cloudflare.com/d1/sql-api/foreign-keys/).

## R05. Administración vinculada y QR

**Decision**: Reutilizar `trust_incidents.target_agreement_id` y `trust_incident_access`:
ADMIN autenticado con MFA, habilitado y acceso activo a una incidencia de ese acuerdo
puede leer comprobantes. El lector público de trust evalúa vínculo/revocación por petición.
No implementar panel nuevo ni endpoint de autovinculación. Fixtures crean asignación sintética.

**Rationale**: Ya existe un vínculo contextual persistente con justificación. El rol ADMIN
solo no basta. No se concede acceso a instrucciones/QR ni acciones de consentimiento,
confirmación o devolución. Receptor gestiona su QR; solo comprador de ACCEPTED lo consulta
como instrucción de pago, nunca en catálogo, evidencia genérica o correo.

**Alternatives considered**: Autorización por role sin vínculo o ACL enviada por cliente,
rechazadas. Nueva tabla de asignaciones directas, innecesaria con las relaciones existentes.

## R06. Archivos privados y PDF

**Decision**: Nuevo flujo financial-media separado del uploader/endpoint público de imágenes.
R2 privado y `media_objects.visibility='PRIVATE'`; purpose propio PAYMENT_PROOF/REFUND_PROOF/
PAYMENT_QR ligado a medio y, para pruebas de pago/devolución, a acuerdo desde el staging.
No extender CHECK de context: usar PAYMENT y una relación propia de payments.
Todos ≤5 000 000 bytes; QR solo JPEG/JFIF/PNG/WebP; pruebas además PDF.

Normalizar pjpeg→image/jpeg usando inspector JPEG ya existente. Para PDF seleccionar
**pdf-lib 1.17.1** como dependencia solo infrastructure: comprobar cabecera %PDF, EOF final,
parsear documento completo con cifrado no ignorado y objetos inválidos rechazados,
exigir al menos una página y rechazar errores/truncamiento/encriptación. No equivale a
antivirus ni sanitización. Verificar tamaño de bundle y ejecución real en Workers al implementar.
Entregar PDF como attachment con nosniff/no-store, sin visor HTML ni redirección R2.

**Rationale**: Una extensión o una firma aislada no prueba estructura válida. El uploader
actual solo representa imágenes. El bucket no debe tener r2.dev o dominio público; metadata
`visibility` no implementa autorización. GET autenticado decide antes de leer bytes de R2.

**Alternatives considered**: URLs públicas/firmadas que evitan autorización actual, PDF como
imagen o validar solo MIME, rechazados. Native bindings/servidor Node PDF, incompatibles.

Fuentes: [registro pdf-lib](https://registry.npmjs.org/pdf-lib/1.17.1),
[opciones de carga](https://pdf-lib.js.org/docs/api/interfaces/loadoptions),
[PDFDocument](https://pdf-lib.js.org/docs/api/classes/pdfdocument),
[binding R2](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/),
[acceso público R2](https://developers.cloudflare.com/r2/buckets/public-buckets/).

## R07. Snapshots e instrucciones históricas

**Decision**: Añadir versión/QR/fecha de actualización al medio de cobro; cada reporte
preserva snapshot cifrado de titular/destino/medio y referencia QR vigentes al reportar.
El formulario envía paymentDetailsId y expectedDetailsVersion; datos editados mientras el
comprador prepara el reporte producen409 antes de vincularlo, no una sustitución silenciosa.
Se conserva el reporte y su snapshot inmutable aunque el medio se desactive posteriormente.

**Rationale**: Consultar siempre instrucciones actuales reescribiría evidencia histórica.
No incluir destinos en eventos, auditoría, idempotencia o listados generales.

**Alternatives considered**: Guardar solo ID mutable o copiar destino sin cifrar, rechazados.

## R08. Sesión, UX y comunicaciones

**Decision**: Extraer middleware privado reutilizable: las rutas actuales solo protegen /me.
Montar explícitamente todas las nuevas rutas. Reutilizar SessionProvider, cookie HttpOnly,
Origin/CSRF, borradores en memoria y errores. Añadir allowedActions calculado por servidor,
sin sustituir autorización. Blobs privados y URLs locales revocadas al cerrar/logout.

**Rationale**: No habrá confirmaciones optimistas ni aceptación automática tras409. Mostrar
acuerdo/pago/entrega y devolución separados, monto reportado vs confirmado y motivo de bloqueo.
Aviso persistente/auditoría dentro del batch; no nuevos eventos de correo sin selección aprobada.

**Alternatives considered**: Mensajería, QR público, guardar JWT o PDFs en localStorage,
correo con cuentas/comprobantes, rechazados. No añadir caché financiera a ADR-10.

## Resultado

Decisiones del corte resueltas. Las políticas de retención/borrado, respaldo, selección
adicional de correos, despliegue/capacidad y flujos de reservas no se automatizan ni se
declaran aprobadas. Este documento registra investigación/diseño, no pruebas de implementación.
