# Feature Specification: Slice 3 — Tutorías, confianza y gestión

**Feature Branch**: `main` (sin crear rama; identificador `003-tutorias-confianza-gestion`).

**Created**: 2026-12-11

**Status**: Planificada; políticas del pedido de planificación y aclaración del usuario del 2026-12-11 incorporadas.

**Input**: Completar el alcance funcional de UniMarket con tutorías académicas, reseñas y reputación, incidencias con evidencia privada, notificaciones y correo, moderación, reportes y auditoría. Fuente: [UniMarket_Propuesta_v4_1_2.pdf](../../docs/UniMarket_Propuesta_v4_1_2.pdf), pp. 9–15, 28–29, 31–33 y 35; constitución v1.0.0 y decisiones aprobadas de Slices 1 y 2.

### Correspondencia de alcance

La numeración de la solicitud difiere de la propuesta. Se conserva la trazabilidad RF/HU/CA del PDF y los ocho módulos existentes; no se crea un noveno módulo.

| Nombre en la solicitud | Módulo del PDF / existente | Requisitos e historias de referencia |
| --- | --- | --- |
| M06 Tutorías Académicas | M03 Servicios y tutorías (`tutoring`) | RF-14–21, HU-07–12, CA-14–21 |
| M07 Reseñas, Reputación e Incidentes | M06 Reputación e incidencias (`trust`) | RF-41–45, HU-24–25, CA-41–45 |
| M08 Notificaciones Internas y Correo | M07 Notificaciones (`notifications`) | RF-46–48, HU-26, CA-46–48 |
| M09 Moderación, Reportes y Auditoría | M08 Administración (`administration`) | RF-49–54, HU-27–29, CA-49–54 |

Tutorías añade RF-14–21 al rango RF-41–54 solicitado: sin ellos no se cubrirían ofertas, horarios, reservas ni accesos. RF-13/32 se amplían solo para reputación e historial de reservas propios. Se integran las reglas RN-06–09, RN-11–12; también RN-04–05/10/13–15 que gobiernan consentimiento, dinero, cierre, valoración y ausencia de vencimientos inventados. El catálogo y los flujos de Slices 1/2 se conservan.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ofrecer tutorías y gestionar disponibilidad (Priority: P1)

Como estudiante tutor quiero ofrecer asesoría por curso y escuela, explicar tema, duración, modalidad y precio, y publicar bloques de disponibilidad sin alterar sesiones ya contratadas. RF-14/15, HU-07.

**Why this priority**: Permite elegir una oferta y un horario concreto antes de negociar una tutoría.

**Independent Test**: Un tutor habilitado publica una tutoría y dos bloques; un visitante consulta la oferta y el horario público sin acceder a información de sesiones ni estudiantes.

**Acceptance Scenarios**:

1. **Given** una cuenta verificada y habilitada, **When** crea o completa su publicación de tutoría con curso, escuela, tema, duración positiva, modalidades y precio fijo o por cotización, **Then** la oferta identifica al tutor y queda disponible en el catálogo con sus datos académicos y filtros aplicables.
2. **Given** un bloque válido de disponibilidad, **When** el tutor lo publica o modifica, **Then** el inicio precede al fin, la zona horaria es comprensible y no se alteran reservas confirmadas existentes.
3. **Given** ofertas distintas del mismo tutor, **When** se consulta disponibilidad, **Then** las sesiones confirmadas se consideran para todas sus ofertas, sin revelar quién reservó ni enlaces o lugares privados.
4. **Given** una oferta propia o ajena pausada, restringida o no disponible, **When** alguien intenta solicitar un nuevo horario, **Then** se impide iniciar esa contratación; el historial previo permanece accesible según permisos.

---

### User Story 2 - Solicitar y confirmar una reserva después del pago (Priority: P1)

Como solicitante quiero elegir horario y modalidad; como tutor quiero continuar o rechazar y confirmar la sesión únicamente después del consentimiento conjunto y de reconocer el dinero recibido. RF-16–18, HU-08/09; RN-06/07.

**Why this priority**: Evita prometer el mismo horario dos veces y conserva el registro real del dinero ante conflictos.

**Independent Test**: Dos estudiantes solicitan franjas incompatibles de un tutor en publicaciones distintas. Se aceptan sus acuerdos y se confirman sus pagos concurrentemente; solo una reserva puede quedar confirmada, manteniendo ambos pagos reconocidos.

**Acceptance Scenarios**:

1. **Given** una tutoría disponible, **When** un estudiante distinto del tutor elige intervalo y modalidad y envía una solicitud estructurada, **Then** se identifican participantes, oferta y horario, y se vincula la contratación con el flujo de solicitud/acuerdo existente sin chat ni reserva confirmada implícita.
2. **Given** una solicitud pendiente, **When** el tutor acepta continuar, **Then** se habilitan condiciones versionadas y aceptación de ambas partes; rechazar conserva decisión, actor, fecha e historial y no crea un compromiso aceptado.
3. **Given** un acuerdo pendiente o pago sin confirmar, **When** se acepta continuar o se adjunta comprobante, **Then** la reserva sigue sin confirmar y no habilita el acceso a la sesión.
4. **Given** acuerdo `ACCEPTED`, pago `CONFIRMED` reconocido por el receptor, horario válido y reserva activa, **When** se confirma o reintenta confirmar la reserva, **Then** la comprobación del horario y la confirmación forman una sola decisión indivisible; no se duplica la reserva ni su aviso.
5. **Given** dos confirmaciones concurrentes superpuestas del mismo tutor, **When** se resuelven, **Then** como máximo una se confirma y el pago recibido de la otra permanece confirmado; el conflicto queda visible para sus participantes y revisión, sin cobrar de nuevo ni desplazar otra reserva.
6. **Given** una reserva rechazada o cancelada, **When** llega confirmación tardía del dinero, **Then** no se reactiva; se conserva el hecho financiero y se registra el seguimiento aplicable.

---

### User Story 3 - Acceder a la sesión y reprogramar sin perder el horario vigente (Priority: P1)

Como tutor quiero registrar el lugar o enlace creado externamente; como estudiante quiero acceder a mi sesión confirmada y acordar cambios de horario con mi contraparte. RF-19–21, HU-10–12; RN-08/09.

**Why this priority**: Protege el acceso y evita que una propuesta de cambio deje al estudiante sin sesión.

**Independent Test**: Con una reserva confirmada se registra acceso, se propone otro horario y se acepta/rechaza. Se verifica acceso ajeno denegado, conservación del horario inicial hasta resolver y rechazo de un horario ocupado.

**Acceptance Scenarios**:

1. **Given** una reserva propia, **When** el tutor registra lugar presencial o enlace de reunión externa coherente con la modalidad, **Then** queda autor/fecha y el tutor puede registrarlo antes de confirmar, sin devolver contenido privado en la respuesta; UniMarket no crea reuniones.
2. **Given** una reserva sin confirmar, **When** el estudiante o un tercero solicita el lugar/enlace, **Then** se deniega sin devolverlo oculto en la página, avisos o correo. Con reserva confirmada su estudiante puede consultarlo; ADMIN no obtiene el enlace de sesión por su rol; la evidencia de incidencias tiene su autorización independiente.
3. **Given** una reserva confirmada, **When** cualquiera de sus participantes propone un nuevo intervalo sin cambio económico, **Then** la propuesta identifica al proponente y conserva horario y acceso vigentes; únicamente la contraparte puede aceptar o rechazar.
4. **Given** una propuesta vigente, **When** la contraparte acepta, **Then** se comprueba disponibilidad frente a todas las ofertas del tutor y se sustituye el intervalo de forma indivisible; si hay conflicto o la propuesta es obsoleta, no cambia la reserva original.
5. **Given** una propuesta rechazada, repetida o pendiente, **When** se consulta la reserva, **Then** se conserva la decisión/historia y no hay consentimiento por silencio ni liberación temporal automática.
6. **Given** un cambio que modificaría importe, **When** se intenta aplicar como simple reprogramación, **Then** se rechaza esta vía y se informa que requiere nuevas condiciones aceptadas; no se reescribe un acuerdo aceptado ni se solicita un pago adicional automáticamente.

---

### User Story 4 - Valorar una operación completada y consultar reputación (Priority: P1)

Como participante quiero valorar a mi contraparte tras completar una operación y consultar valoraciones verificadas para decidir con quién contratar. RF-41/42, HU-24; RN-10/13.

**Why this priority**: La confianza se apoya en operaciones reales y no en comprobantes o opiniones de terceros ajenos.

**Independent Test**: Ambos participantes de un acuerdo completado registran una calificación; un tercero y el mismo autor que reintenta no pueden crear otra. Se comprueba el promedio y el estado sin valoraciones.

**Acceptance Scenarios**:

1. **Given** un acuerdo `COMPLETED`, **When** un participante califica de 1 a 5 y aporta su reseña, **Then** el destinatario es su contraparte y se admite como máximo una valoración por autor y acuerdo, con fecha y relación verificable con la operación.
2. **Given** un acuerdo pendiente, aceptado o cancelado, **When** se intenta valorar, **Then** se rechaza aunque el pago esté confirmado o exista un reembolso o resolución administrativa.
3. **Given** valoraciones válidas, **When** se consulta perfil público, catálogo o filtro por valoración, **Then** se muestran cantidad, promedio e historial público coherentes, sin datos privados del acuerdo; con cero valoraciones se indica «Sin valoraciones» y no una calificación de cero.
4. **Given** dos envíos simultáneos del mismo autor para el mismo acuerdo, **When** se procesan, **Then** solo una valoración afecta el historial y el promedio.

---

### User Story 5 - Reportar incidencias y obtener una resolución protegida (Priority: P1)

Como estudiante quiero reportar un usuario, publicación u operación y seguir mi reporte; como administrador autorizado quiero revisar evidencia y documentar la resolución. RF-43–45/52, HU-25/28; RN-11/12.

**Why this priority**: Permite pedir revisión sin publicar pruebas sensibles ni sustituir decisiones de los participantes.

**Independent Test**: Se crea incidencia con evidencia, se revisa con ADMIN asignado y se resuelve; un tercero o ADMIN no asignado no puede descargar adjuntos; ambas partes sí acceden al caso nuevo de su propio acuerdo conforme a la política aprobada.

**Acceptance Scenarios**:

1. **Given** una cuenta habilitada, **When** reporta un objetivo identificable con motivo y adjuntos permitidos, **Then** se registra reportante, objetivo, estado inicial y fecha, y los archivos permanecen privados.
2. **Given** un reporte propio, **When** el reportante consulta su seguimiento, **Then** ve su estado y resolución; no puede listar incidencias ajenas por ser dueño de una publicación denunciada; en una incidencia nueva de su propio acuerdo, ambas partes tienen el acceso contextual aprobado.
3. **Given** ADMIN con segundo factor y asignación vigente justificada al caso, **When** consulta evidencia o registra revisión/resolución motivada, **Then** se conserva actor, fecha e historial de actuaciones; revocar la asignación impide la siguiente descarga.
4. **Given** un archivo válido JPG/JFIF/PNG/WebP/PDF de hasta 5 MB, **When** se adjunta a un reporte autorizado, **Then** puede consultarse únicamente tras comprobar el permiso contextual. Archivo vacío, falso, mayor, de otra persona o conocido solo por identificador se rechaza sin exposición pública.
5. **Given** un caso resuelto, **When** se consulta el acuerdo/pago/reserva relacionado, **Then** la resolución sigue siendo un hecho independiente: no acepta condiciones, reconoce dinero, acredita reembolso, confirma recepción ni completa operaciones por los participantes.
6. **Given** un acceso adicional a pruebas, **When** se concede por personal autorizado, **Then** requiere motivo, alcance y destinatario concretos, queda auditado y es revocable; no existe permiso general por conocer el caso o poseer rol ADMIN.

---

### User Story 6 - Consultar avisos y recibir los correos seleccionados (Priority: P1)

Como usuario quiero enterarme de cambios relevantes, consultar mis avisos leídos/no leídos y abrir el detalle autorizado. RF-46–48, HU-26.

**Why this priority**: Hace comprensible el seguimiento aunque el correo falle o se consulte tarde.

**Independent Test**: Un evento genera aviso a las partes correctas; el usuario lo marca leído. Se simula fallo/reintento de correo y se verifica que no se pierde el evento ni se duplica su efecto de negocio.

**Acceptance Scenarios**:

1. **Given** un cambio válido de solicitud, acuerdo, pago, entrega, reserva, reprogramación o incidencia, **When** queda registrado, **Then** se genera el aviso interno correspondiente para destinatarios autorizados, con referencia al detalle sin secretos ni archivos incrustados.
2. **Given** avisos propios, **When** se filtra por leídos/no leídos y se marca uno o todos los propios como leídos, **Then** se actualizan estado y contador de forma coherente; repetir es inocuo y nunca afecta avisos ajenos.
3. **Given** un evento con correo aprobado, **When** se despacha o falla el envío, **Then** se conserva una tarea con intentos y resultado, puede reintentarse y no se revierten el pago, reserva, incidencia ni aviso interno ya registrados.
4. **Given** modo de correo de prueba activo, **When** se procesa una tarea, **Then** se registra el resultado simulado sin enviar correo real; este resultado se diferencia de entrega real y no se expone el contenido privado a otras cuentas.
5. **Given** un enlace de un aviso o correo antiguo, **When** se abre, **Then** se revalida sesión y permiso vigente; no concede acceso a evidencia, QR o reunión por contener el enlace.

---

### User Story 7 - Moderar publicaciones, cuentas y categorías (Priority: P1)

Como administrador con segundo factor quiero mantener el catálogo y gestionar restricciones documentadas conservando operaciones anteriores. RF-49–51, HU-27.

**Why this priority**: La moderación debe tener efectos efectivos y trazables sin destruir compromisos previos.

**Independent Test**: ADMIN desactiva categoría, restringe oferta y cuenta con motivo y luego rehabilita; estudiantes y visitantes no pueden ejecutar acciones administrativas.

**Acceptance Scenarios**:

1. **Given** ADMIN autorizado, **When** crea, edita o desactiva una categoría, **Then** conserva referencias históricas y evita eliminar categorías usadas o asignaciones incompatibles; una categoría desactivada no admite nuevas publicaciones contratables.
2. **Given** una publicación disponible, **When** ADMIN la restringe con motivo, **Then** deja de presentarse como contratable y se impiden nuevas solicitudes/reservas, incluso con una página abierta anteriormente; se conservan operaciones, reseñas válidas e historia.
3. **Given** una cuenta restringida con motivo, **When** intenta nuevas acciones transaccionales o reutiliza una sesión previa, **Then** no elude la restricción. La rehabilitación queda auditada y no reactiva publicaciones pausadas, reservas canceladas ni decisiones anteriores por sí sola.
4. **Given** una sesión de estudiante, ADMIN sin segundo factor o sesión administrativa revocada, **When** solicita una acción o reporte administrativo, **Then** se deniega sin cambios parciales ni datos privilegiados.

---

### User Story 8 - Consultar métricas, exportar reportes y auditar intervenciones (Priority: P2)

Como administrador quiero ver actividad por estado, categoría y facultad y exportar resultados para supervisión, con evidencia inmutable de acciones críticas. RF-53/54, HU-28/29.

**Why this priority**: Permite supervisar la actividad registrada sin atribuir confirmación bancaria ni ocultar intervenciones.

**Independent Test**: Se preparan registros de estados conocidos, reportes de pago revisados y reembolsos; los totales y el Excel coinciden bajo los mismos filtros y no incluyen información financiera privada.

**Acceptance Scenarios**:

1. **Given** ADMIN autorizado y datos conocidos, **When** filtra por período, categoría o facultad, **Then** consulta usuarios/publicaciones activos, operaciones por estado y montos reportados/confirmados identificados por separado; revisiones y reembolsos no inflan ni convierten un monto declarado en dinero verificado por un banco.
2. **Given** filtros aplicados, **When** exporta a Excel, **Then** recibe los mismos criterios, fecha de corte y totales, sin comprobantes, destinos de cobro, credenciales, enlaces privados o datos de incidentes no autorizados.
3. **Given** una acción sensible válida o denegada que exige registro, **When** se consulta auditoría, **Then** aparecen actor, acción, entidad, fecha, resultado y motivo pertinente, sin contraseñas, tokens completos ni claves financieras; nadie puede editar o borrar entradas desde la aplicación.
4. **Given** cambio concurrente o fallo de correo durante una intervención, **When** la acción se confirma o rechaza, **Then** no queda una modificación crítica sin su registro; los reintentos no duplican intervención, evento o aviso legítimo.

### Edge Cases

- Franjas adyacentes pueden coexistir; una superposición parcial o total del mismo tutor es incompatible, incluso entre publicaciones distintas. El intervalo debe caber en disponibilidad activa y respetar la duración contratada; no se inventan duraciones por defecto.
- Una solicitud de horario previa a la aceptación es solo una intención. La reserva vinculada al acuerdo no obtiene confirmación por la solicitud, la aceptación conjunta o el comprobante por separado.
- Modificar disponibilidad, pausar oferta o restringir categoría no borra ni desplaza una reserva confirmada. Una carrera con una nueva solicitud debe respetar el estado vigente.
- Un pago confirmado con conflicto horario sigue confirmado, sin duplicarse por reintento. El estudiante ve la necesidad de resolver el horario; la plataforma no inicia devolución ni exige otro pago.
- Cancelación del acuerdo se coordina con la reserva para impedir accesos/reactivaciones indebidos y liberar un horario cancelado; conserva hechos financieros e historial. No se inventan cancelaciones por inasistencia o tiempo transcurrido.
- Propuestas simultáneas de reprogramación, decisión duplicada, autor que intenta aceptar su propia propuesta o cambios sobre reserva cancelada se rechazan o resuelven sin perder el intervalo vigente.
- Enlaces no utilizables como referencia externa y archivos que solo declaran un tipo permitido se rechazan; no se interpreta contenido aportado como código, reunión propia ni instrucciones administrativas.
- Retirar permisos después de abrir una pantalla impide la siguiente lectura/acción; ni un aviso antiguo ni una exportación nueva eluden la autorización actual.
- Una incidencia puede referirse a una publicación retirada u operación histórica accesible legítimamente al reportante; no exige publicar otra vez el objetivo ni revela su información a terceros.
- Cero valoraciones, facultad sin registrar, categoría desactivada y datos legados incompletos tienen representación explícita; no se fabrican opiniones, vínculos de evidencia o facultades históricas.
- Fallo al cargar archivo o persistir la operación no crea un adjunto público o evidencia atribuida a otro contexto. Fallo de correo no cancela el negocio; reintento no duplica el aviso.
- Sin datos en el período, dashboard y Excel muestran cero o «sin datos», con filtros visibles. Una revisión de reporte no suma otra transferencia; un reembolso no cambia el estado histórico de la recepción original.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE aplicar identidad y participación de Slices 1/2: estudiante registrado, correo verificado y cuenta habilitada para acciones transaccionales; ADMIN con segundo factor para administración. La consulta pública nunca expone horarios asociados a personas, evidencia o accesos privados. (RF-06/10/13; transversal)
- **FR-002**: El tutor DEBE poder crear y gestionar una oferta académica propia asociada a una publicación de servicio con curso, escuela profesional, tema, duración positiva, precio fijo o por cotización y modalidades disponibles; cada sesión elige una modalidad. Las condiciones finales conservan importe positivo explícito y aceptación conjunta. (RF-14, CA-14)
- **FR-003**: Los visitantes DEBEN poder encontrar tutorías disponibles por texto, curso/escuela y filtros públicos aplicables; el detalle identifica tutor, datos académicos y disponibilidad libre, sin relación con estudiantes reservantes ni información de sesión. (RF-14/15; integración RF-10–13)
- **FR-004**: Solo el tutor propietario DEBE publicar, modificar o desactivar bloques horarios con inicio anterior al fin. La disponibilidad se evalúa para el tutor a través de todas sus ofertas y no altera intervalos confirmados previamente. (RF-15, CA-15)
- **FR-005**: La solicitud de tutoría DEBE identificar publicación, tutor, solicitante distinto, intervalo dentro de disponibilidad y modalidad; DEBE integrarse con la solicitud estructurada existente, sin duplicar una contratación por reintentar el mismo envío. (RF-16, CA-16)
- **FR-006**: Solo el tutor DEBE resolver continuar o rechazar una solicitud de tutoría. Continuar habilita las condiciones del acuerdo; no constituye consentimiento bilateral, recepción de dinero ni confirmación de reserva. (RF-17, CA-17)
- **FR-007**: La reserva DEBE vincularse inequívocamente a un acuerdo de esa publicación y esos participantes; su confirmación exige acuerdo vigente `ACCEPTED` y pago `CONFIRMED` por el receptor. Un acuerdo no representa más de una sesión reservada en este corte. (RF-16/17; RN-04/05/06)
- **FR-008**: La decisión de confirmar reserva DEBE comprobar disponibilidad y registrar la confirmación indivisiblemente. Dos confirmaciones incompatibles del mismo tutor no pueden completarse ambas, incluso entre ofertas diferentes; los reintentos tienen un único efecto legítimo. (RF-18, CA-18; RN-06)
- **FR-009**: Un conflicto horario DEBE conservar el pago recibido como confirmado y registrar el conflicto accesible a las partes para reprogramación, incidencia o devolución externa. No se pierde el dinero reconocido, no se desplaza una reserva anterior ni se solicita otro pago automáticamente. (RF-17/18; RN-07/12)
- **FR-010**: Confirmar dinero tarde NO DEBE reactivar una reserva rechazada/cancelada. El sistema DEBE coordinar cancelaciones ya autorizadas del acuerdo con la reserva, preservar historial y dinero, impedir su confirmación posterior y no acreditar reembolso por cancelar. (RF-17/18; RN-07/12; integración RF-31/40)
- **FR-011**: El tutor DEBE poder registrar y actualizar lugar presencial o enlace de sesión externa con autor/fecha antes o después de confirmar; la referencia debe corresponder a la modalidad. El sistema no crea reuniones ni almacena grabaciones o material académico. (RF-19, CA-19)
- **FR-012**: El contenido de lugar/enlace DEBE revelarse solo al tutor y estudiante de una reserva CONFIRMED con acuerdo ACCEPTED y pago CONFIRMED. El tutor puede guardarlo antes con respuesta solo de metadatos; ADMIN no accede al contenido por esta ruta. Una condición del acuerdo puede restringir más, nunca eliminar esos requisitos. No se entrega en catálogo, avisos ni correos. (RF-20; RN-06/07/08; política aprobada)
- **FR-013**: Cualquiera de las partes DEBE poder proponer reprogramación sin cambio económico de reserva confirmada, hasta dos cambios aceptados durante su vida. Siempre requiere aceptación de contraparte y propuesta registrada al menos 12 horas antes del inicio vigente; igualdad admite y menor rechaza. Rechazos/conflictos/reintentos no consumen cuota. La propuesta no cambia el horario. (RF-21; RN-09; aclaración del usuario)
- **FR-014**: Aceptar reprogramación DEBE verificar propuesta y reserva vigentes, autorización y disponibilidad indivisiblemente; solo entonces sustituye el intervalo. Un conflicto, rechazo, reintento o cancelación concurrente no deja la reserva sin horario ni combina decisiones incompatibles. (RF-18/21; RN-09)
- **FR-015**: Un cambio económico NO DEBE aplicarse como reprogramación ordinaria ni modificar el importe del acuerdo aceptado. Requiere nuevas condiciones versionadas y aceptación conjunta; su automatización, cobros adicionales o diferencias quedan excluidos hasta aprobar su política y compatibilidad con el flujo vigente. (RF-21/25/26; RN-04/09; Anexo A)
- **FR-016**: Las reservas y propuestas DEBEN aparecer en el historial privado de cada participante, con estado y decisiones separados del acuerdo, dinero y entrega. La reserva confirmada no completa el servicio: permanecen cumplimiento informado, recepción del estudiante y pago confirmado como condiciones del cierre. (RF-32; RN-10)
- **FR-017**: Cada participante DEBE poder calificar una sola vez por acuerdo `COMPLETED` a su contraparte, con puntuación entera de 1 a 5 y reseña. No se permiten autoevaluación, autor ajeno, acuerdo no completado ni duplicados concurrentes. (RF-41, CA-41; RN-13)
- **FR-018**: La reputación DEBE calcularse exclusivamente sobre valoraciones válidas de operaciones completadas: cantidad y promedio coherentes con el historial, sin contar reintentos. Cero valoraciones produce «Sin valoraciones», sin atribuir cero estrellas. No se habilita edición o borrado libre de reseñas en este corte. (RF-42, CA-42)
- **FR-019**: Perfil público, catálogo y filtro por valoración DEBEN reflejar la reputación actual sin divulgar condiciones, datos de pago, identificadores privados o pruebas de la operación origen; la reseña se presenta como texto aportado por el usuario, sin ejecutar contenido. (RF-42; integración RF-12/13)
- **FR-020**: El estudiante DEBE poder reportar un objetivo concreto —usuario, publicación u operación— con motivo, fecha y adjuntos opcionales autorizados; la relación con una operación privada requiere participación o permiso vigente. El registro no publica acusaciones ni declara fraude automáticamente. (RF-43, CA-43)
- **FR-021**: El reportante DEBE consultar su seguimiento. En nuevas incidencias de acuerdos ACCEPTED/CANCELLED/COMPLETED acceden ambas partes del acuerdo; para objetivos usuario/publicación y legado sin esa política, solo reportante y personal asignado, salvo concesión contextual expresa. No se obtiene acceso a otros casos por conocer un identificador. (RF-44; política aprobada)
- **FR-022**: Las incidencias DEBEN admitir como máximo cinco evidencias privadas por caso, JPG/JPEG/JFIF, PNG, WebP o PDF válido de 1 a 5 000 000 bytes cada una. image/pjpeg se normaliza a JPEG; tipos falsos, exceso o archivos ajenos se rechazan. Solo el reportante adjunta antes de resolver; las partes autorizadas pueden leer. (RF-43/45; política aprobada)
- **FR-023**: Cada lectura de evidencia DEBE comprobar contexto: partes de una nueva incidencia de su acuerdo o reportante en los demás casos, y ADMIN con MFA y asignación activa justificada. Concesión/revocación y lectura administrativa quedan auditadas; el rol aislado no concede descarga general. La política nueva no publica retrospectivamente expedientes legados confidenciales. (RF-45; política aprobada)
- **FR-024**: Personal administrativo autorizado DEBE poder registrar revisión y resolución de incidencia con motivo, actor y fecha; el historial previo no se reemplaza ni borra. La resolución NO sustituye aceptaciones de condiciones, confirmación manual del receptor, recepción del comprador, reserva válida o conformidad de reembolso. (RF-52, CA-52; RN-11/12)
- **FR-025**: Se DEBEN generar avisos internos persistentes para solicitud creada/resuelta, versión propuesta/aceptada y acuerdo aceptado, reporte/observación/aclaración/confirmación de pago, cumplimiento/recepción/cierre, cancelación/anulación y seguimiento de reembolso, solicitud/confirmación/conflicto/cancelación de reserva, propuesta/decisión de reprogramación, acceso actualizado e incidencia registrada/en revisión/resuelta. Destinatarios definidos en la tabla de eventos, nunca difusión general. (RF-46, CA-46)
- **FR-026**: Cada usuario DEBE tener un centro paginado de avisos propios con filtros leídos/no leídos, contador y acciones para marcar uno o todos los propios como leídos. Repetir una lectura no duplica cambios; conocer el identificador de otro aviso no habilita consulta ni modificación. (RF-47, CA-47)
- **FR-027**: Los avisos DEBEN registrarse junto con el hecho de negocio o quedar garantizados para su recuperación sin pérdidas; reprocesar un evento no duplica efectos ni avisos legítimos por destinatario. Una acción rechazada no emite aviso de éxito. (RF-46; integridad transversal)
- **FR-028**: Los correos de acceso y los eventos de negocio seleccionados en la matriz de este Slice DEBEN encolarse junto al hecho/aviso con destinatario autorizado, intentos y resultado. Se aprueba enviar correo mínimo para cambios accionables de M04/M05/tutoring/trust/administration según contracts/events.md; lecturas, cargas de archivo y mantenimiento de categorías sin destinatario no generan correo. Un fallo no revierte negocio ni aviso; el reintento no promete entrega exactamente una vez. (RF-48; política aprobada)
- **FR-029**: En MAIL_MODE=test se DEBE persistir la cola y su resultado, simulando solo el despacho en un sink en memoria sin llamadas externas ni envío real. Se distingue SENT de prueba del real; no se expone contenido por endpoint público y se conservan flujos de acceso existentes. (RF-48; política aprobada)
- **FR-030**: Avisos y correos de negocio DEBEN contener únicamente información mínima y referencia al detalle autenticado, sin comprobantes, cuenta de cobro, QR, contenido de evidencia o enlace/lugar de sesión. La apertura revalida permisos, incluso tras revocación; los correos de acceso conservan su procedimiento seguro específico. (RF-45/46/48, CA-48; RN-08)
- **FR-031**: Solo ADMIN autorizado DEBE crear, editar y desactivar categorías, conservando referencias históricas. Una categoría usada no se borra físicamente desde la aplicación; desactivarla impide nuevas ofertas contratables y reactiva únicamente lo que siga cumpliendo reglas al habilitarla. (RF-49, CA-49)
- **FR-032**: ADMIN DEBE restringir o levantar una restricción de publicaciones con motivo y trazabilidad. Una oferta restringida no aparece contratable ni permite nuevas solicitudes/reservas, incluso con pantalla desactualizada; retirar restricción respeta pausa o baja decidida por su propietario. Historial y compromisos previos se conservan. (RF-50, CA-50)
- **FR-033**: ADMIN DEBE restringir y rehabilitar cuentas con motivo, aplicando la restricción también a sesiones existentes y acciones nuevas. Rehabilitar no restaura sesiones revocadas ni reactiva automáticamente publicaciones, reservas o acuerdos. El panel muestra el impacto antes de confirmar y no borra datos históricos. (RF-51, CA-51)
- **FR-034**: La restricción de cuenta DEBE impedir nuevas operaciones y mutaciones privadas ordinarias; las obligaciones y registros existentes se conservan para seguimiento administrativo autorizado. No se introduce un canal de actuación de cuenta restringida sin aprobar una política explícita; el registro público veraz de reputación no se reescribe por la restricción. (RF-51; dependencia del control de acceso vigente)
- **FR-035**: Toda intervención administrativa, cambio de categoría/restricción, concesión/revocación de evidencia, resolución, consulta privilegiada de evidencia y exportación DEBE registrar actor, acción, entidad, fecha, resultado y motivo aplicable. Los hechos financieros y de reserva críticos conservan también su trazabilidad propia. No se permite una modificación crítica confirmada sin su registro. (RF-53, CA-53)
- **FR-036**: La auditoría DEBE ser inmutable desde la aplicación, consultable únicamente con permiso administrativo, y excluir contraseñas, secretos, tokens completos, destinos financieros, archivos y enlaces privados de sesiones. Los intentos denegados relevantes registran resultado sin ejecutar ni simular la acción rechazada. (RF-53, CA-53)
- **FR-037**: El dashboard DEBE mostrar usuarios habilitados/verificados, publicaciones disponibles no restringidas, solicitudes/acuerdos/reservas por estado y pagos/reembolsos por su estado independiente, con filtros explícitos de período, categoría y facultad cuando sean aplicables. Definiciones y fecha de corte DEBEN ser visibles. (RF-54, CA-54)
- **FR-038**: Los montos reportados y confirmados DEBEN presentarse separados en soles, contando cada pago una vez para cada medida y usando su revisión vigente o confirmada correspondiente. Las revisiones anteriores no suman transferencias; los reembolsos se presentan aparte sin borrar recepción original ni llamar verificación bancaria a la declaración del receptor. (RF-54, CA-54; RN-05/12)
- **FR-039**: El administrador DEBE poder exportar un archivo Excel con el mismo período, filtros, definiciones y corte que el reporte mostrado. El archivo DEBE mantener totales y protección de datos, no ejecutar textos aportados como fórmulas ni incluir datos financieros privados o evidencia. Descarga/exportación exige autorización vigente y auditoría. (RF-54)
- **FR-040**: Las listas de reservas, reseñas, incidencias, avisos, moderación y auditoría DEBEN tener orden estable, paginación y filtros acordes a permisos, con estados de carga, vacío, error, denegación y conflicto; los flujos esenciales deben ser utilizables a 360 px y por teclado. (RF-32/42/44/47/49–54)
- **FR-041**: Todas las escrituras sensibles DEBEN comprobar autorización y estado vigente también ante concurrencia y reintentos. Una versión obsoleta requiere recargar y revisar; no se repite automáticamente aceptación, confirmación financiera, reprogramación o resolución con nuevas condiciones. (RN-06/09/11; transversal)
- **FR-042**: No se introducen bloqueos exclusivos temporales, vencimientos, sanciones de inasistencia, borrado programado ni cobros adicionales no aprobados. La antelación de 12 horas y máximo dos cambios son reglas de reprogramación, no vencimientos de pago. La solicitud horaria pendiente no garantiza exclusividad. (RN-14; límites del corte)

### Destinatarios de eventos internos

Los eventos se interpretan como hechos registrados, no como mensajes libres. La revisión o resolución de incidencias nunca revela al denunciado identidad/evidencias del reportante por un aviso automático.

| Familia | Destinatarios autorizados y contenido mínimo |
| --- | --- |
| Solicitudes/acuerdos | Solicitud nueva al oferente; resolución al solicitante; propuesta de condiciones y aceptación al otro participante; aceptación conjunta/cancelación/cierre a las partes afectadas, sin duplicar aviso al mismo destinatario |
| Pagos/entrega/reembolso | Reporte/aclaración al receptor; observación/confirmación al comprador; cumplimiento al comprador; recepción al vendedor; devolución al comprador y conformidad al vendedor; solo estado y detalle autenticado |
| Reserva/reprogramación | Solicitud al tutor; decisión al solicitante; confirmación/conflicto/cancelación a las partes; propuesta a contraparte y decisión al proponente; acceso actualizado solo avisa al estudiante de reserva confirmada, sin incluirlo |
| Incidencias | Registro al reportante y bandeja administrativa autorizada; asignación a personal asignado; cambios visibles y resolución al reportante y responsables del caso; otros destinatarios requieren una actuación explícita autorizada |

La bandeja administrativa puede listar metadatos mínimos para asignar casos; ello no otorga acceso a adjuntos. El personal que concede permisos debe estar habilitado para gestión de incidencias, registrar justificación y someterse a auditoría; no existe autoconcesión silenciosa de evidencia.

### Trazabilidad funcional consolidada

| Requisitos PDF | Historias de este Slice | Requisitos de esta especificación |
| --- | --- | --- |
| RF-14/15 | US1 | FR-002–004 |
| RF-16/17/18 | US2 | FR-005–010 |
| RF-19/20/21 | US3 | FR-011–015 |
| RF-41/42 | US4 | FR-017–019 |
| RF-43/44/45 | US5 | FR-020–024 |
| RF-46/47/48 | US6 | FR-025–030 |
| RF-49/50/51 | US7 | FR-031–034 |
| RF-52 | US5 | FR-024 |
| RF-53/54 | US8 | FR-035–039 |
| RF-06/10–13/32, RN transversales | Integración | FR-001/003/016/019/040–042 |

### Key Entities *(include if feature involves data)*

- **Oferta de tutoría**: publicación académica de un tutor, curso/escuela, tema, duración, modalidades y referencia de precio; aprovecha la publicación de servicio existente.
- **Bloque de disponibilidad**: intervalo y zona horaria comprensible de un tutor, estado activo/inactivo y compatibilidad con reservas existentes.
- **Solicitud y reserva de sesión**: oferta, tutor, estudiante, acuerdo, intervalo, modalidad, estado independiente e historial de decisiones; distingue intención, espera de pago, confirmación, rechazo y cancelación.
- **Acceso a sesión**: lugar o enlace externo por reserva, autor y fecha; su contenido es privado y se entrega según contexto y estado.
- **Propuesta de reprogramación**: reserva y horario vigente de referencia, nuevo intervalo, proponente, decisión de contraparte y fechas; no equivale a cambio de precio.
- **Valoración y reputación**: acuerdo completado, autor y contraparte, puntuación 1–5, reseña y fecha; resumen derivado de cantidad/promedio de valoraciones válidas.
- **Incidencia**: reportante, objetivo concreto, motivo, estado y fechas; actuaciones y resolución se conservan separadas del estado de la operación reportada.
- **Evidencia y autorización contextual**: archivo privado ligado a incidencia, dueño, tipo/tamaño y permisos justificados, vigencia/revocación y actor de la concesión; no hereda permisos de pruebas de pago.
- **Evento y notificación interna**: hecho, destinatario, referencia autorizada, fecha y lectura; no permite conversación ni adjuntos públicos.
- **Tarea de correo**: destinatario, evento aprobado, modo real/prueba, intentos y último resultado; conserva reintento independiente del negocio.
- **Decisión de moderación y categoría**: objetivo, acción, motivo, administrador/fecha y estado de habilitación; no elimina referencias históricas.
- **Entrada de auditoría**: actor, acción, entidad, fecha, resultado y motivo no secreto; registro no editable desde las funciones de la aplicación.
- **Reporte operativo**: período, corte, agrupaciones y definiciones de conteos/importes separados, representados en pantalla y exportación Excel con los mismos permisos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de RF-14–21 y RF-41–54 tiene al menos un escenario reproducible de actor, estado inicial, acción y resultado esperado, incluyendo denegación para personas ajenas.
- **SC-002**: En todos los ensayos de dos confirmaciones concurrentes superpuestas de un tutor se confirma como máximo una reserva, incluso entre ofertas diferentes, y se conserva el 100% de pagos reconocidos. Los reintentos no duplican reserva ni aviso legítimo.
- **SC-003**: El 100% de reprogramaciones rechazadas, obsoletas o con conflicto conserva el horario vigente; las pruebas de límite admiten exactamente dos cambios aceptados, rechazan el tercero y verifican 12h inclusive frente a 11h59m59s; todas las aceptadas requieren decisión de contraparte y horario válido. Ninguna reserva cancelada se reactiva por un pago tardío.
- **SC-004**: Ninguna prueba de acceso sin sesión, sin participación/asignación vigente o tras revocación revela evidencia, destino financiero o acceso de sesión. Archivos permitidos de exactamente 5 MB se admiten y archivos vacíos, falsos o de mayor tamaño se rechazan; incluso ante cargas concurrentes no se vinculan más de cinco evidencias a una incidencia.
- **SC-005**: Para todas las operaciones del conjunto de pruebas se admite como máximo una valoración por autor y acuerdo completado; cantidad/promedio coinciden con las valoraciones válidas. Acuerdos cancelados o no completados aportan cero nuevas valoraciones.
- **SC-006**: En todas las pruebas de fallo y reintento de correo permanecen el hecho de negocio y su aviso; solo destinatarios autorizados consultan/marcan sus avisos. En modo prueba se realizan cero envíos reales y los éxitos simulados son distinguibles.
- **SC-007**: El 100% de intervenciones administrativas críticas del conjunto de pruebas tiene actor, entidad, acción, fecha y motivo/resultado pertinentes, sin secretos; ninguna entrada de auditoría se modifica o elimina desde la aplicación.
- **SC-008**: Dashboard y Excel coinciden en el 100% de totales, filtros y estados del conjunto de referencia, incluidos cero datos, reportes revisados y reembolsos. Ningún reporte confunde dinero declarado con verificación bancaria ni incluye evidencia privada.
- **SC-009**: En una evaluación posterior con 10 participantes representativos, al menos 9 completan solicitud/reserva, consulta de acceso, lectura de aviso y valoración elegible sin asistencia, en menos de 5 minutos por tarea excluyendo espera real de contraparte o pago externo. Se registran tiempos y dificultades; no se declara ejecutada antes de observarla.
- **SC-010**: Al menos 9 de 10 participantes de esa evaluación distinguen solicitud/reserva confirmada y pago/entrega/resolución administrativa, y reconocen que cancelar no acredita reembolso. Los recorridos esenciales conservan todas sus acciones a 360 px y mediante teclado.

## Assumptions

- Es el último corte funcional del alcance base, no una declaración de despliegue, calidad medida o ausencia de pendientes. Solo se crean especificación y checklist; no se implementan rutas ni se aplican migraciones en este comando.
- Se reutilizan cuentas STUDENT/ADMIN y una sola cuenta de estudiante que ofrece o solicita; las restricciones, verificación, sesión, segundo factor y controles de Slices 1/2 siguen vigentes.
- Una reserva representa una sesión, un estudiante y un tutor, ligada a un acuerdo. Paquetes, clases grupales, reservas recurrentes y matrículas académicas quedan fuera del alcance solicitado. Escuela/curso son datos declarados, no verificación de matrícula institucional.
- Las disponibilidades son bloques explícitos, no reglas de recurrencia indefinidas. Los intervalos se comparan por instantes consistentes y se presentan en una zona horaria identificable; los adyacentes son compatibles. La duración se obtiene de lo contratado, no de un valor inventado.
- Una solicitud de horario puede existir antes de aceptar condiciones; la reserva solo se confirma cuando el acuerdo está ACCEPTED, el pago está CONFIRMED y el horario se valida. Esto reconcilia RF-16 con el vínculo a acuerdo aceptado de la solicitud del usuario.
- Las reglas de cancelación unilateral/anulación mutua y devolución externa total aprobadas en Slice 2 se conservan; se coordinan con la reserva sin convertir cancelar en devolver dinero. No se crean sanciones ni resoluciones por inasistencia, plazos de silencio o arbitraje financiero.
- Se admite reprogramar sin cambio económico. La renegociación de un acuerdo ya aceptado y diferencias de precio/pagos adicionales siguen fuera del flujo aprobado; no se implementan unilateralmente por declarar este el último Slice funcional.
- Una reseña es una valoración con texto y puntuación. Validez significa autor participante, contraparte correcta, acuerdo completado, rango permitido y unicidad; no se inventan reseñas iniciales, retractación, edición libre o supresión automática por una incidencia.
- Se aprueba para las evidencias de este corte el límite y formatos pedidos: 5 000 000 bytes, JPG/JPEG/JFIF/PNG/WebP/PDF. Se aprueba máximo cinco evidencias por incidencia; la política de borrado y la vigencia de enlaces temporales no se inventan. El acceso es autenticado por solicitud. Descarga exige permiso vigente en cada solicitud.
- Las autorizaciones de pruebas de pago existentes no equivalen a acceso a todo un expediente de incidencia. La asignación del ADMIN debe poder justificarse y revocarse; cualquier acceso adicional a una parte debe ser explícito y trazable.
- Los avisos de negocio internos tienen la matriz mínima definida. En correo permanecen aprobados verificación/recuperación; el pedido de planificación aprueba los eventos de negocio de la matriz del plan, con destinatarios autorizados y contenido mínimo. `MAIL_MODE=test` significa simulación sin entrega real; el detalle de implementación de la cola existente `notifications_email_tasks` corresponde al plan.
- La auditoría existente `administration_audit_entries` es la referencia de continuidad; esta especificación describe sus resultados observables sin decidir nuevas tablas o contratos técnicos.
- Para reportes, la facultad sin registrar se representa como «Sin facultad». Agrupaciones por facultad usan la afiliación registrada al consultar, identificada como actual, sin inventar una historia académica inexistente. Cada medida aplica período a la fecha del hecho contado, documenta su criterio y evita sumar varias revisiones del mismo pago.
- Bloqueo exclusivo de franjas pendientes y duración, vencimientos, inasistencias, reprogramación económica, retención/respaldo/eliminación, otros eventos no incluidos en la matriz del plan del Anexo A siguen pendientes. No bloquean especificar las funciones anteriores: sí bloquean automatizar cada política hasta su aprobación en planificación.
- Se mantienen prohibiciones de chat, mensajería interna, IA, pasarela bancaria, videoconferencia propia, creación automática de reuniones, grabaciones y repositorios educativos. Los avisos no crean una conversación; la resolución no ejecuta transferencias ni reemplaza a las partes.
- Las metas de carga, disponibilidad, recuperación y costos de la propuesta requieren medición posterior; los SC anteriores son objetivos de aceptación, no resultados observados. La evaluación humana pendiente T103 del Slice 1 y T120 del Slice 2 permanece pendiente y no se cierra con documentos o pruebas automáticas de este corte.

### Aclaraciones incorporadas en planificación (2026-12-11)

- El usuario confirma: «Siempre consentimiento y solicitud con al menos 12 h; dentro de ese plazo se rechaza». Se mide contra inicio vigente; cuenta máximo dos reprogramaciones aceptadas, no intentos. Nuevo horario debe seguir en futuro al resolver.
- Reserva nueva solo tras ACCEPTED. Una intención horaria previa se guarda en la solicitud y en las condiciones aceptadas; no confirma sesión. Pago CONFIRMED sin disponibilidad no revela acceso.
- Enlace de sesión solo a tutor/estudiante con reserva confirmada, pago confirmado y acuerdo aceptado; una regla aceptada puede hacerlo más restrictivo. La lectura ADMIN de evidencia no es acceso a reunión.
- Incidencias de acuerdo solo se abren en ACCEPTED/CANCELLED/COMPLETED; máximo cinco archivos privados y acceso contextual de las partes. Las incidencias usuario/publicación y legado conservan privacidad del reportante; ADMIN exige MFA y asignación auditada.
- Categorías usan desactivación lógica para preservar referencias. Excel es archivo .xlsx válido, no CSV renombrado; solo ADMIN/MFA.
- Persistencia de avisos/cola es transaccional; solo despacho en modo test se simula en memoria. La matriz concreta está en [contracts/events.md](contracts/events.md).
