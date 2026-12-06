# Feature Specification: Slice 2 — Acuerdos, operaciones y pagos P2P

**Feature Branch**: Sin rama nueva; identificador `002-acuerdos-pagos-p2p`. Rama actual: `main`.

**Created**: 2026-12-06

**Status**: Draft — lista para planificación; políticas de cancelación, reembolso externo y acceso administrativo a comprobantes resueltas por instrucción expresa del usuario.

**Input**: M04/M05 de UniMarket: RF-22 a RF-40 y RN-03, RN-04, RN-05, RN-10, RN-12.
Solicitudes estructuradas, acuerdos versionados y aceptación conjunta, seguimiento separado,
datos de cobro restringidos, pagos externos con comprobantes privados y confirmación manual,
cumplimiento, recepción, finalización e historial. Fuente: [propuesta 4.1.2](../../docs/UniMarket_Propuesta_v4_1_2.pdf),
pp. 10–11, 13–15, 25–29, 31–32 y 35; constitución v1.0.0 y decisiones expresas del usuario.
Las políticas operativas aprobadas durante `$speckit-plan` prevalecen sobre los pendientes
originales de cancelación y reembolso, sin aprobar plazos, penalizaciones o retención.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Solicitar una operación y resolver el interés (Priority: P1)

Como estudiante quiero solicitar un producto o servicio disponible; como propietario quiero
aceptar continuar o rechazar y dejar constancia sin iniciar una conversación.
HU-13/HU-14, RF-22/RF-23, CA-22/CA-23.

**Why this priority**: Establece quién puede iniciar y continuar una operación.

**Independent Test**: Dos estudiantes habilitados y una publicación disponible permiten
probar solicitud, rechazo y aceptación para continuar sin depender de pagos.

**Acceptance Scenarios**:

1. **Given** una oferta disponible de otra cuenta, **When** un estudiante verificado y habilitado solicita la operación, **Then** se registran interesado, publicación, propietario y fecha, sin chat ni datos de cobro.
2. **Given** una solicitud pendiente, **When** el propietario acepta continuar o rechaza, **Then** queda resolución con actor/fecha y aviso persistente al solicitante. Continuar habilita definir condiciones, sin equivaler a acuerdo aceptado, pago o reserva.
3. **Given** una oferta propia, pausada, retirada o restringida, **When** se intenta solicitarla, **Then** se rechaza sin cambios parciales. Un tercero no resuelve solicitudes ajenas.
4. **Given** una resolución registrada, **When** se reintenta la misma acción, **Then** no se duplican efectos ni avisos; una decisión incompatible devuelve conflicto. Antes de continuar se comprueba disponibilidad actual.

---

### User Story 2 - Definir y aceptar la misma versión de condiciones (Priority: P1)

Como participante quiero conocer y aceptar expresamente el monto, condiciones y plazo de
la misma versión que mi contraparte. HU-15, RF-24–26, CA-24–26; RN-03/RN-04.

**Why this priority**: El consentimiento conjunto debe preceder a cualquier instrucción de pago.

**Independent Test**: Con una solicitud aprobada para continuar, preparar dos versiones y
aceptaciones de cada participante; comprobar vigencia e historial sin ejecutar pagos.

**Acceptance Scenarios**:

1. **Given** una solicitud autorizada para continuar, **When** un participante registra condiciones completas, **Then** existe un acuerdo PENDING_ACCEPTANCE con participantes distintos, vendedor igual al propietario, monto positivo en soles, condiciones y plazo o fecha de cumplimiento.
2. **Given** un acuerdo pendiente, **When** cualquiera de sus participantes propone cambios, **Then** se crea una versión nueva y se conservan las anteriores y sus aceptaciones. La nueva versión requiere las aceptaciones de ambos otra vez.
3. **Given** una sola aceptación o aceptaciones de versiones distintas, **When** se consulta seguimiento o instrucciones de cobro, **Then** el acuerdo sigue pendiente y los datos de pago permanecen ocultos. Aceptar una versión ya no vigente se rechaza.
4. **Given** una aceptación vigente, **When** el otro participante acepta esa misma versión, **Then** el acuerdo pasa a ACCEPTED una sola vez, conservando autor y fecha de ambos consentimientos.
5. **Given** nueva versión y aceptación concurrentes, **When** se procesan ambas, **Then** no se combinan consentimientos incompatibles: se respeta el estado vigente o se devuelve conflicto sin efectos parciales.
6. **Given** acuerdo ACCEPTED, CANCELLED o COMPLETED, **When** alguien intenta editar las condiciones o sustituir participantes, **Then** se rechaza; no se cambia unilateralmente el compromiso aceptado.

---

### User Story 3 - Gestionar instrucciones de cobro con privacidad (Priority: P1)

Como receptor quiero registrar Yape, Plin o transferencia y QR opcional; como comprador
quiero consultarlos solo después de aceptar conjuntamente. HU-19, RF-33/34, CA-33/34; RN-04.

**Why this priority**: Hace posible el pago directo sin publicar datos financieros personales.

**Independent Test**: Preparar acuerdos pendiente y aceptado; consultar instrucciones como
receptor, comprador, tercero, visitante y administrador sin autorización de incidencia.

**Acceptance Scenarios**:

1. **Given** un receptor autenticado, **When** registra su medio, **Then** guarda titular, número/cuenta necesario y QR opcional; nunca se solicitan PIN, contraseñas o claves financieras.
2. **Given** acuerdo ACCEPTED, **When** su comprador consulta datos de cobro, **Then** solo recibe instrucciones del vendedor/receptor correspondiente y su QR autorizado.
3. **Given** acuerdo pendiente, cancelado o completado, **When** se intentan obtener instrucciones para iniciar pago, **Then** no se entregan. El receptor conserva la gestión privada de sus propios medios.
4. **Given** medios registrados, **When** se consulta catálogo o perfil público, o un tercero o administrador intenta consultar instrucciones o QR, **Then** no se exponen destino, titular de cobro ni QR. La autorización administrativa de comprobantes no autoriza QR.
5. **Given** un pago reportado, **When** el receptor cambia o desactiva su medio, **Then** no se reescriben las instrucciones referidas en el reporte histórico.

---

### User Story 4 - Reportar, revisar y aclarar un pago externo (Priority: P1)

Como comprador quiero reportar mi transferencia externa con evidencia; como receptor
quiero contrastarla con mi cuenta y confirmarla u observarla con motivo.
HU-20–22, RF-35–39, CA-35–39; RN-05.

**Why this priority**: Distingue un comprobante aportado del dinero reconocido por el receptor.

**Independent Test**: Con un acuerdo aceptado, ejecutar reporte, observación, aclaración y
confirmación; probar permisos y acceso privado a cada comprobante.

**Acceptance Scenarios**:

1. **Given** acuerdo ACCEPTED y pago UNREPORTED, **When** el comprador informa monto, fecha, medio, referencia si existe y comprobante válido, **Then** pasa a REPORTED sin ejecutar una transferencia ni confirmar dinero.
2. **Given** un reporte vigente, **When** el receptor confirma tras revisar su cuenta, **Then** pago pasa a CONFIRMED con actor, fecha y revisión confirmada; entrega no cambia.
3. **Given** un reporte inconsistente, **When** el receptor lo observa con motivo, **Then** pasa a OBSERVED sin cancelar acuerdo, confirmar entrega ni declarar fraude.
4. **Given** un pago observado, **When** el comprador aporta una revisión con aclaración/corrección y comprobante, **Then** vuelve a REPORTED conservando todos los reportes, archivos y eventos anteriores y exige revisión nueva del receptor.
5. **Given** JPG, JFIF, PNG, WebP o PDF válido de hasta 5 MB, **When** se adjunta a una operación autorizada, **Then** queda privado. Un archivo ajeno, falso, vacío o mayor se rechaza; conocer el identificador no concede acceso. Su entrega exige sesión y participación o autorización administrativa vinculada al acuerdo.
6. **Given** observar y confirmar concurrentes sobre un reporte, **When** se procesan, **Then** solo se aplica una transición compatible con la revisión vigente; la otra no sobrescribe el resultado. Una decisión sobre revisión antigua se rechaza.
7. **Given** pago CONFIRMED, **When** se repite confirmación o se intenta observar/borrar el hecho, **Then** no se duplica ni retrocede. Comprador, terceros y administrador no confirman dinero en nombre del receptor.
8. **Given** un administrador con segundo factor y permiso activo de una incidencia vinculada al acuerdo, **When** consulta un comprobante de pago o reembolso, **Then** obtiene acceso de solo lectura a ese contexto. Sin vínculo, con permiso revocado o sin segundo factor se rechaza; ese permiso no permite consultar QR ni confirmar, cancelar, aceptar o reembolsar por las partes.

---

### User Story 5 - Informar cumplimiento, recibir y completar (Priority: P1)

Como vendedor/prestador quiero informar cumplimiento; como comprador quiero confirmar
recepción y ver un cierre basado en hechos distintos. HU-16/HU-17, RF-27–30, CA-27–30; RN-10.

**Why this priority**: Evita confundir dinero recibido con producto o servicio recibido.

**Independent Test**: Preparar combinaciones de estados y comprobar condiciones ausentes
y el recorrido completo con los actores correctos.

**Acceptance Scenarios**:

1. **Given** acuerdo ACCEPTED, **When** el vendedor informa cumplimiento, **Then** entrega pasa de PENDING a FULFILLMENT_REPORTED con actor/fecha sin confirmar recepción por el comprador.
2. **Given** cumplimiento informado, **When** el comprador confirma recepción, **Then** pasa a RECEIPT_CONFIRMED con su actor/fecha. El vendedor no puede confirmarla por él.
3. **Given** acuerdo ACCEPTED, pago CONFIRMED y entrega RECEIPT_CONFIRMED, **When** cualquiera de los participantes solicita completar, **Then** acuerdo pasa una sola vez a COMPLETED con constancia de las tres condiciones.
4. **Given** al menos una condición ausente, **When** se intenta completar, **Then** se rechaza y no se presenta como operación completada elegible para valoración.
5. **Given** pago confirmado sin recepción de entrega, **When** se consulta seguimiento, **Then** los tres estados se distinguen y el acuerdo no se completa.

---

### User Story 6 - Cancelar, acordar anulación y cerrar la devolución externa (Priority: P2)

Como participante quiero cancelar cuando la operación aún admite cancelación unilateral,
o acordar una anulación con mi contraparte; como vendedor quiero reportar una devolución
externa y como comprador confirmar su recepción sin perder la historia del pago original.
HU-18/HU-23, RF-31/RF-40, CA-31/CA-40; RN-12.

**Why this priority**: Permite resolver operaciones con reglas explícitas y distingue
cancelación de dinero efectivamente devuelto.

**Independent Test**: Preparar acuerdos pendientes/aceptados con estados distintos de pago
y entrega; probar cancelación unilateral, consentimiento bilateral, devolución total y
confirmación del comprador, sin pasarela ni transferencia ejecutada por UniMarket.

**Acceptance Scenarios**:

1. **Given** acuerdo PENDING_ACCEPTANCE o ACCEPTED, pago distinto de CONFIRMED y entrega PENDING, **When** cualquiera de sus participantes cancela con motivo, **Then** acuerdo pasa a CANCELLED y se conserva actor, motivo, fecha e historia; no se registra un reembolso por cancelar.
2. **Given** pago CONFIRMED o entrega FULFILLMENT_REPORTED/RECEIPT_CONFIRMED, **When** alguien intenta cancelar unilateralmente, **Then** se rechaza sin efectos parciales. También se rechaza cancelar o anular un acuerdo COMPLETED.
3. **Given** acuerdo PENDING_ACCEPTANCE o ACCEPTED, **When** un participante propone anulación MUTUAL con motivo, **Then** se conserva la propuesta pero no se cancela todavía. Solo el consentimiento explícito de la contraparte sobre la misma propuesta vigente permite pasar a CANCELLED, aun con pago CONFIRMED o cumplimiento reportado.
4. **Given** acuerdo CANCELLED y pago original REPORTED o CONFIRMED, **When** el vendedor registra un reembolso externo con motivo, fecha y comprobante privado por el importe total de la revisión original fijada al cancelar, **Then** se crea el único reporte de devolución de ese pago y queda pendiente de recepción del comprador. Si el pago estaba REPORTED no se exige confirmarlo previamente para poder devolverlo.
5. **Given** un reembolso reportado, **When** su comprador confirma haber recibido la devolución total, **Then** el seguimiento del reembolso pasa a REFUNDED con actor/fecha. El pago original conserva REPORTED o CONFIRMED y sus evidencias; acuerdo permanece CANCELLED y entrega no se reescribe.
6. **Given** devolución pendiente, **When** vendedor, administrador o tercero intenta confirmar recepción en nombre del comprador, **Then** se rechaza. Un importe parcial o distinto del original fijado, otro reporte para el mismo pago, comprobante ajeno o ausencia de evidencia se rechaza; reintentar la misma acción no duplica el reembolso.
7. **Given** una cancelación concurrente con confirmación de pago o cumplimiento, **When** se procesan, **Then** nunca se aplica una cancelación unilateral que incumpla las condiciones vigentes; un conflicto no pierde un pago confirmado ni su historia. Anulación y finalización incompatibles tampoco se completan ambas.
8. **Given** acuerdo cancelado y reembolso reportado o REFUNDED, **When** se consulta el seguimiento, **Then** cancelación, pago, entrega y devolución se distinguen; no se reactiva ni completa la operación por reembolsarla. Sin confirmación del comprador el ciclo financiero permanece abierto, sin cierre por silencio o vencimiento inventado.

---

### User Story 7 - Consultar únicamente el historial autorizado (Priority: P2)

Como participante quiero consultar solicitudes, compras, ventas y acuerdos propios para
comprender su avance y revisar decisiones. HU-17, RF-32 y CA-32.

**Why this priority**: Permite verificar qué ocurrió sin divulgar operaciones de terceros.

**Independent Test**: Con operaciones entre varias cuentas, comparar listados y detalle de
cada participante con los intentos de un tercero que conoce sus identificadores.

**Acceptance Scenarios**:

1. **Given** varias operaciones, **When** un participante consulta por participación o estado, **Then** ve solo las propias, paginadas, con fechas e historial autorizado.
2. **Given** una operación propia, **When** abre detalle, **Then** distingue acuerdo/pago/entrega y consulta versiones, consentimientos y eventos sin borrar anteriores.
3. **Given** una referencia futura de reserva asociada, **When** aparece en historia, **Then** no se considera reserva confirmada ni acceso a sesión por la sola aceptación o comprobante.
4. **Given** visitante, tercero o cuenta restringida, **When** intenta datos o acciones no autorizados, **Then** se deniegan sin depender de ocultar controles en pantalla.

### Edge Cases

- Doble clic y reintento no duplican solicitud, acuerdo por solicitud, aceptación, confirmación o aviso. Un nuevo interés legítimo no se confunde con el reintento del mismo envío.
- Oferta retirada antes de resolver impide continuar desde una lectura antigua; pausar o moderar después no borra acuerdos existentes ni cancela obligaciones automáticamente.
- Cambio de versión, aceptación, revisión de pago, cancelación/anulación y cierre concurrentes respetan estado vigente, sin resultados parcialmente visibles. Una cancelación unilateral no gana una carrera contra un pago ya confirmado o cumplimiento ya informado.
- Nadie puede cambiar participantes, aceptar por ambos o confirmar en nombre de la contraparte editando los datos enviados.
- Cotización no equivale a cero; requiere monto positivo acordado. Más de dos decimales no se redondea silenciosamente.
- Reportar monto distinto del acordado identifica una discrepancia para el receptor; no salda automáticamente ni crea cuotas o pagos adicionales.
- Tipo declarado o extensión no basta para validar comprobantes; conocer una ubicación o reutilizar archivo de contexto ajeno no permite vincularlo o descargarlo.
- Fallo de almacenamiento/registro no produce un reporte exitoso ficticio ni archivo público. Fallo de correo conserva evento y aviso con posibilidad de reintento.
- Cambiar instrucciones de cobro no reescribe el contexto histórico de un reporte. Las evidencias no se reutilizan en operaciones ajenas.
- Restricción posterior de cuenta no borra obligaciones; no concede acciones especiales para resolverlas sin política autorizada.
- Un conflicto de reserva, entrega o cancelación nunca elimina un pago confirmado. Tampoco REFUNDED reescribe el pago original; una devolución de pago REPORTED no exige declararlo CONFIRMED. No se confirma una reserva de tutoría desde este slice.
- Devolución parcial, segundo reembolso del mismo pago o importe distinto de la revisión original fijada al cancelar quedan fuera del corte; solo se registra una devolución total y se confirma su recepción por el comprador.
- Una vinculación administrativa revocada, ajena a la incidencia/acuerdo o sin segundo factor no permite descargar comprobantes. La vinculación no permite QR, acceso a otras operaciones ni decisiones de las partes.
- Silencio, demora de revisión y vencimiento del plazo pactado no equivalen a aceptación, recepción, reembolso ni cancelación automática.

## Requirements _(mandatory)_

### Alcance y trazabilidad

M04/M05 dependen de cuentas y catálogo del Slice 1. Comprador y vendedor/prestador son
participaciones de STUDENT, no roles nuevos. ADMIN no sustituye aceptaciones ni
confirmaciones. Solo puede leer comprobantes cuando tenga segundo factor y permiso
activo de una incidencia vinculada al acuerdo; no se implementa un panel nuevo de
incidencias ni acceso administrativo genérico.
Se aplican los principios II–V y las restricciones de alcance de la [constitución](../../.specify/memory/constitution.md):
responsabilidades separadas, consentimiento, seguimiento P2P, privacidad y calidad.
Las decisiones técnicas corresponden al plan, no a esta especificación funcional.

| Fuente y criterio de la propuesta | Historia | Requisitos         |
| --------------------------------- | -------- | ------------------ |
| RF-22 / CA-22 / HU-13             | US1      | FR-001–003         |
| RF-23 / CA-23 / HU-14             | US1      | FR-004–005         |
| RF-24 / CA-24 / HU-15 / RN-03     | US2      | FR-006–007         |
| RF-25 / CA-25 / HU-15             | US2      | FR-008–009         |
| RF-26 / CA-26 / HU-15 / RN-04     | US2      | FR-010–011         |
| RF-27 / CA-27 / HU-16             | US5, US7 | FR-012             |
| RF-28 / CA-28 / HU-16             | US5      | FR-013             |
| RF-29 / CA-29 / HU-16             | US5      | FR-014             |
| RF-30 / CA-30 / HU-17 / RN-10     | US5      | FR-015             |
| RF-31 / CA-31 / HU-18 / RN-12     | US6      | FR-016, FR-034     |
| RF-32 / CA-32 / HU-17             | US7      | FR-017             |
| RF-33 / CA-33 / HU-19             | US3      | FR-018             |
| RF-34 / CA-34 / HU-19 / RN-04     | US3      | FR-019–020         |
| RF-35 / CA-35 / HU-20             | US4      | FR-021             |
| RF-36 / CA-36 / HU-20             | US4      | FR-022–023, FR-036 |
| RF-37 / CA-37 / HU-21 / RN-05     | US4      | FR-024             |
| RF-38 / CA-38 / HU-21             | US4      | FR-025             |
| RF-39 / CA-39 / HU-22             | US4      | FR-026             |
| RF-40 / CA-40 / HU-23 / RN-12     | US6      | FR-027, FR-035     |

### Functional Requirements

- **FR-001**: Toda acción transaccional DEBE exigir cuenta autenticada, verificada, habilitada y autorización para la participación y estado; no requiere cuenta separada para vender.
- **FR-002**: La solicitud DEBE identificar interesado, publicación disponible, propietario y fecha; ambos participantes deben ser distintos. No crea conversaciones ni mensajes encadenados.
- **FR-003**: Reintentar el mismo envío NO DEBE crear otra solicitud; no se prohíbe permanentemente una futura solicitud legítima a la misma oferta.
- **FR-004**: Solo el propietario DEBE resolver una solicitud pendiente como continuar o rechazar con actor/fecha. Continuar comprueba disponibilidad actual y permite como máximo un acuerdo por solicitud aprobada; rechazar no lo habilita.
- **FR-005**: La resolución DEBE generar aviso persistente al solicitante sin datos financieros; fallo de correo no pierde el aviso ni revierte la decisión.
- **FR-006**: El acuerdo DEBE preservar solicitud, publicación y participantes distintos e inmutables; vendedor corresponde al propietario identificado en la solicitud autorizada.
- **FR-007**: Las condiciones DEBEN contener monto positivo en PEN con hasta dos decimales, condiciones no vacías y plazo o fecha de cumplimiento comprensible para ambas partes. El plazo pactado no genera sanciones automáticas.
- **FR-008**: Cambios permitidos mientras PENDING_ACCEPTANCE DEBEN crear versiones nuevas con autor/fecha, conservando las anteriores sin edición/borrado. Las versiones, denominadas `agreement_versions` por el usuario, representan condiciones históricas y no mensajes.
- **FR-009**: Cada aceptación DEBE registrar participante, versión concreta y fecha, como máximo una por participante/versión. Una versión nueva no hereda consentimientos anteriores.
- **FR-010**: El acuerdo DEBE pasar a ACCEPTED solo con las aceptaciones de ambos sobre la misma versión vigente; aceptación aislada, antigua o ajena no habilita pago.
- **FR-011**: Versionar y aceptar DEBEN resolver concurrencia sin combinar consentimientos incompatibles. ACCEPTED, CANCELLED y COMPLETED no permiten sustituir condiciones unilateralmente; renegociación posterior fuera del corte.
- **FR-012**: El seguimiento DEBE mostrar estados de acuerdo, pago y entrega independientes, según la tabla inferior, sin inferir un hecho a partir del otro.
- **FR-013**: Solo el vendedor/prestador de un acuerdo ACCEPTED DEBE informar cumplimiento con actor/fecha; puede hacerlo aunque pago siga pendiente, sin afirmar recepción ni cierre.
- **FR-014**: Solo el comprador DEBE confirmar recepción después del cumplimiento informado; se conservan actor/fecha de ambos hechos, sin inferir aceptación por silencio.
- **FR-015**: Cualquiera de los participantes DEBE poder solicitar completar; solo se completa una vez desde ACCEPTED, con pago CONFIRMED y entrega RECEIPT_CONFIRMED comprobados conjuntamente. No se implementan valoraciones, pero una operación incompleta no se presenta como elegible.
- **FR-016**: Cualquiera de los participantes DEBE poder cancelar unilateralmente un acuerdo PENDING_ACCEPTANCE o ACCEPTED solo si pago no está CONFIRMED y entrega permanece PENDING. Motivo obligatorio, actor, fecha e historia auditable; la cancelación cambia únicamente acuerdo a CANCELLED y no registra ni acredita devolución. Las precondiciones se comprueban sobre el estado vigente de forma conjunta.
- **FR-017**: El usuario DEBE consultar solicitudes, acuerdos, compras y ventas propios con paginación, participación, estados, fechas e historia autorizada. Referencias futuras de reservas no habilitan gestión de tutorías o acceso a sesiones aquí.
- **FR-018**: El receptor DEBE gestionar YAPE, PLIN o TRANSFERENCIA con titular, destino necesario y QR opcional privado, sin credenciales financieras. QR admite imágenes JPG/JFIF, PNG o WebP de hasta 5 MB.
- **FR-019**: Instrucciones y QR DEBEN entregarse solo al receptor en su gestión privada y al comprador del acuerdo ACCEPTED correspondiente; nunca en catálogo/perfil público, a terceros ni a ADMIN. Un permiso administrativo para comprobantes no autoriza instrucciones o QR.
- **FR-020**: El reporte DEBE identificar las instrucciones utilizadas conservando contexto histórico ante ediciones posteriores. Solo participantes autorizados consultan el contexto histórico de su operación; esto no habilita instrucciones para nuevos pagos tras cancelar/completar.
- **FR-021**: Solo el comprador de un acuerdo ACCEPTED DEBE reportar pago externo con monto positivo, fecha, medio, referencia opcional y comprobante. UNREPORTED pasa a REPORTED, sin transferencia o verificación bancaria. Discrepancia con monto acordado debe ser visible y no conciliarse automáticamente.
- **FR-022**: Comprobante obligatorio DEBE admitir JPG, JFIF, PNG, WebP y PDF de hasta 5 000 000 bytes inclusive, validando contenido además de declaración, conservando privacidad por operación y marcándose como PRIVATE. JFIF incluye declaraciones JPEG/pjpeg; renombrar un archivo no lo convierte en admitido.
- **FR-023**: Comprobantes de pago y reembolso DEBEN entregarse únicamente mediante acceso autenticado, validando que el solicitante es comprador, vendedor o ADMIN vinculado a ese acuerdo según FR-036. Conocer identificador/ubicación no concede acceso; no se incluyen en catálogo, perfil, correo, avisos o registros generales ni se convierten en objetos públicos al vincularlos.
- **FR-024**: Solo vendedor/receptor DEBE confirmar manualmente el reporte vigente REPORTED tras revisar su cuenta, guardando actor, fecha y revisión confirmada; pasa a CONFIRMED. Comprobante o QR no confirman dinero.
- **FR-025**: Solo receptor DEBE observar el reporte vigente REPORTED con motivo no vacío; pasa a OBSERVED sin cancelar, confirmar entrega ni declarar fraude.
- **FR-026**: Solo comprador DEBE aclarar OBSERVED añadiendo revisión completa con aclaración y comprobante, sin borrar anteriores; vuelve a REPORTED y exige revisión del receptor. Decidir sobre una revisión antigua se rechaza.
- **FR-027**: Solo el vendedor DEBE registrar el reembolso externo de un acuerdo CANCELLED cuyo pago original estuviera REPORTED o CONFIRMED al cancelar. Exige motivo, fecha, comprobante PRIVATE válido y monto positivo exactamente igual al importe total de la revisión original fijada al cancelar: revisión vigente si REPORTED o revisión confirmada si CONFIRMED. Se permite una sola devolución total por pago, sin cuotas ni importes parciales; si estaba REPORTED no se exige confirmar previamente la recepción del pago. Evidencia admite los formatos y límite de 5 MB de FR-022, con acceso de FR-023. Registrar no confirma recepción ni mueve dinero.
- **FR-028**: Reintentos y concurrencia DEBEN evitar efectos, avisos e historia duplicados y sobrescritura de decisiones posteriores. Conflictos requieren consultar estado vigente, sin reintentar decisiones incompatibles automáticamente.
- **FR-029**: Historia DEBE conservar actor, acción, entidad y fecha. Cancelación o conflicto de reserva/entrega nunca borra pago recibido ni su evidencia; completar comprueba las tres condiciones sobre el estado actual.
- **FR-030**: Interfaz DEBE presentar carga, vacío, error corregible, denegación y conflicto sin fingir éxito; conservar datos ante errores recuperables y permitir acciones por teclado y móvil de 360 px. Monto reportado y confirmado deben distinguirse.
- **FR-031**: Acuerdos, instrucciones, QR, pagos, comprobantes e historia privada NO DEBEN tratarse como contenido público reutilizable; respuestas o enlaces previos no eluden autorización actual.
- **FR-032**: Acciones sensibles DEBEN conservar auditoría y avisos pertinentes a los participantes sin datos financieros privados. Fallos de canal no revierten hechos; los eventos adicionales enviados por correo esperan selección aprobada del Anexo A.
- **FR-033**: NO DEBEN incorporarse pasarela, integración bancaria, custodia, ejecución de reembolsos, IA, chat, aceptación automática, penalizaciones o vencimientos por falta de pago/revisión. No se amplía a M03/M06 ni paneles M08 salvo referencias e integración mínima descritas.
- **FR-034**: Cualquier participante DEBE poder proponer anulación MUTUAL motivada de un acuerdo PENDING_ACCEPTANCE o ACCEPTED. Solo el consentimiento explícito del otro participante sobre la misma propuesta vigente ejecuta CANCELLED, aun con pago CONFIRMED o entrega reportada/recibida. El proponente no puede consentir por ambos. Rechazo o falta de consentimiento mantiene el estado vigente; COMPLETED y CANCELLED no se anulan otra vez. Propuesta, consentimientos y resolución conservan autor/fecha y no borran pago ni entrega.
- **FR-035**: Solo el comprador DEBE confirmar recepción de un reembolso reportado y válido; pasa a REFUNDED en el eje de reembolso con actor/fecha y cierra el ciclo financiero de devolución. REFUNDED no es un estado nuevo del pago original, no lo confirma ni lo revierte, no cambia entrega, no reactiva el acuerdo ni equivale a COMPLETED. Sin recepción confirmada permanece reportado; no hay confirmación por administrador, vendedor, silencio o plazo.
- **FR-036**: ADMIN DEBE tener sesión vigente con segundo factor y permiso de lectura activo de una incidencia vinculada al acuerdo antes de leer sus comprobantes. La autorización se comprueba en cada acceso y deja auditoría sin datos financieros; revocación bloquea accesos posteriores. La vinculación se reutiliza desde incidencias mediante su contrato público, sin panel ni autovinculación nuevos. No permite QR/instrucciones de cobro ni aceptar, cancelar, confirmar pagos, cumplimiento, recepción o devolución por los participantes.

### Estados y transiciones observables

| Eje       | Estados y transiciones                             | Condición y límites                                                                                                                                                                                                                 |
| --------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Solicitud | PENDING → CONTINUE o REJECTED                      | Propietario; resolución terminal, continuar no significa aceptar acuerdo.                                                                                                                                                           |
| Acuerdo   | PENDING_ACCEPTANCE → ACCEPTED                      | Ambas aceptaciones de versión vigente; versiones nuevas solo mientras pendiente.                                                                                                                                                    |
| Acuerdo   | ACCEPTED → COMPLETED                               | Pago CONFIRMED y entrega RECEIPT_CONFIRMED, comprobados al completar.                                                                                                                                                               |
| Acuerdo   | PENDING_ACCEPTANCE o ACCEPTED → CANCELLED          | Unilateral: pago distinto de CONFIRMED y entrega PENDING, motivo obligatorio. MUTUAL: consentimiento explícito de ambas partes sobre propuesta vigente, aun con pago CONFIRMED o entrega informada. CANCELLED/COMPLETED terminales. |
| Pago      | UNREPORTED → REPORTED                              | Reporte del comprador en acuerdo aceptado con comprobante válido.                                                                                                                                                                   |
| Pago      | REPORTED → OBSERVED o CONFIRMED                    | Receptor; motivo al observar, constancia de revisión al confirmar.                                                                                                                                                                  |
| Pago      | OBSERVED → REPORTED                                | Nueva revisión del comprador, sin borrar historia. CONFIRMED no retrocede ni se borra al cancelar.                                                                                                                                  |
| Entrega   | PENDING → FULFILLMENT_REPORTED → RECEIPT_CONFIRMED | Primero vendedor/prestador, después comprador; sin alterar por sí solo el pago.                                                                                                                                                     |

El reembolso tiene un eje separado: solo con acuerdo CANCELLED y pago original REPORTED
o CONFIRMED se reporta una devolución total; pasa de REPORTED a REFUNDED exclusivamente
por confirmación del comprador. Se mantiene el pago original y no se afirma verificación
bancaria. Una propuesta MUTUAL sin consentimiento de la contraparte no cancela, y cancelar
por sí mismo no acredita devolución ni COMPLETED.

### Key Entities _(include if feature involves data)_

- **Solicitud**: interesado, propietario, oferta, datos estructurados, estado, resolución y fechas; sin conversación.
- **Acuerdo**: solicitud, publicación, participantes, versión vigente y estado; uno por solicitud aprobada.
- **Versión de condiciones**: número, monto/moneda, condiciones, plazo, autor y fecha, inmutable.
- **Aceptación**: participante, versión y fecha; única por participante/versión.
- **Entrega**: estado, cumplimiento y recepción con sus actores/fechas distintos.
- **Medio de cobro**: receptor, medio, titular, destino y QR privado; referencia histórica a instrucciones usadas.
- **Pago y revisión de reporte**: acuerdo, comprador/receptor, monto, fecha, medio, referencia, comprobante y aclaración, con revisión vigente y estado propio.
- **Evento de pago**: reporte, observación, aclaración o confirmación, actor y fecha, sin reemplazar anteriores.
- **Comprobante/evidencia**: archivo validado ligado al propietario y operación autorizados, tipo/tamaño y contexto privado; separado de imágenes públicas.
- **Cancelación/anulación**: acuerdo, modo UNILATERAL o MUTUAL, motivo, proponente, fecha, propuesta vigente, consentimiento de la contraparte cuando corresponda y resolución auditable. Conserva estados e importes originales utilizados para decidir su elegibilidad.
- **Seguimiento de reembolso**: una devolución total por pago original, revisión/importe fijados al cancelar, motivo, fecha, evidencia PRIVATE del vendedor, estado REPORTED o REFUNDED y recepción confirmada con actor/fecha del comprador; sin transferencia ejecutada por el sistema.
- **Vinculación administrativa de lectura**: permiso activo de una incidencia referida al acuerdo que autoriza al administrador concreto a leer comprobantes con segundo factor, sin autorización para QR o decisiones de las partes.
- **Aviso y auditoría**: destinatarios/actor autorizados, evento y fecha, sin datos financieros privados.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: El 100% de RF-22–40 tiene escenarios reproducibles con actor, estado inicial, acción, resultado e historia; cancelación unilateral, anulación bilateral y devolución total aplican las políticas aprobadas y rechazan estados o actores no autorizados.
- **SC-002**: En el 100% de intentos probados con aceptación aislada, versiones distintas, versión antigua o tercero, los datos de pago siguen inaccesibles y no se acepta el acuerdo.
- **SC-003**: Todo reporte conserva pago sin confirmar hasta revisión manual del receptor; dinero confirmado no confirma entrega y ninguna operación se completa si falta una de las tres condiciones.
- **SC-004**: En todos los reintentos y pares concurrentes ensayados hay como máximo un efecto legítimo por acción, sin pérdida de versiones, comprobantes o pago confirmado ni consentimiento atribuido a otra persona. Ninguna cancelación unilateral incompatible gana frente a pago confirmado o entrega informada, ni se duplica devolución.
- **SC-005**: Ninguna consulta pública o acceso ajeno del conjunto de pruebas revela datos de cobro, QR, evidencia o historia privada. ADMIN sin vínculo activo o segundo factor no accede a comprobantes, y ningún permiso administrativo entrega QR. Archivos válidos de 5 MB se admiten; mayores o falsificados se rechazan.
- **SC-006**: Al menos 9 de 10 participantes representativos completan solicitud, aceptación conjunta, reporte, revisión y recepción con datos de prueba sin asistencia; se registran tiempos y dificultades, sin declarar ejecutada la evaluación antes de observarla.
- **SC-007**: Al menos 9 de 10 participantes distinguen reportado/confirmado y pago/entrega y reconocen que cancelar no acredita reembolso. Los recorridos esenciales conservan acciones a 360 px y mediante teclado.

## Assumptions

- Se reutilizan identidad única, habilitación y catálogo del Slice 1. Oferente es vendedor/prestador y receptor; interesado es comprador/solicitante. No se opera consigo mismo.
- Activa significa disponible y no restringida. Cambios posteriores de disponibilidad conservan acuerdos e historia; no cancelan obligaciones automáticamente.
- Primera versión completa constituye acuerdo pendiente; continuar por sí solo no crea compromiso sin condiciones. Renegociación de acuerdos ya ACCEPTED queda fuera del corte.
- Tanto ofertas fijas como cotizadas requieren monto positivo explícito en PEN. Se sigue un pago por acuerdo y, cuando procede, una sola devolución total por ese pago; no se automatizan cuotas, reembolsos parciales, diferencias económicas, cambio de moneda ni pagos adicionales.
- Cumplimiento/recepción pueden preceder a confirmar dinero; completar siempre exige pago y recepción confirmados y acuerdo aceptado. Informar cumplimiento no infiere dinero recibido.
- La instrucción expresa del usuario durante planificación resuelve cancelaciones y reembolsos antes pendientes en Anexo A: cancelación unilateral bajo FR-016, anulación MUTUAL bajo FR-034 y devolución total del vendedor con recepción del comprador bajo FR-027/FR-035. La falta de conformidad deja la propuesta o devolución sin cerrar; no se inventan arbitraje, plazos, penalizaciones o cierre por silencio.
- Se aprueba límite 5 000 000 bytes y formatos solicitados para comprobantes; QR solo admite imágenes. Retención, respaldo, eliminación y duración de accesos temporales siguen pendientes: no se programa borrado ni se inventa vigencia de enlaces privados.
- RF-32 contempla referencias históricas a reservas cuando M03 exista. Aquí no se crean franjas, reservas, accesos o reprogramaciones; una tutoría anunciada como servicio no reserva un horario por aceptar condiciones o reportar pago.
- Avisos persistentes y auditoría se integran solo para eventos necesarios de M04/M05; se reutiliza la vinculación de lectura de incidencias para comprobantes. No se implementan bandeja completa de avisos, gestión de incidencias, panel administrativo ni selección de nuevos correos fuera de su alcance/política posteriores.
- ADMIN no obtiene acceso genérico a evidencias ni sustituye participantes: solo lectura de comprobantes con segundo factor y permiso activo de una incidencia vinculada al acuerdo. Se reutilizan los datos existentes de vinculación de incidencias y sus permisos mediante un contrato público de consulta, sin panel nuevo ni acceso administrativo a QR.
- Las metas de carga, costo y disponibilidad del PDF requieren medición; esta especificación no acredita implementación del Slice 2 ni evaluación humana, aprobación docente o producción. T103 del Slice 1 permanece pendiente.
