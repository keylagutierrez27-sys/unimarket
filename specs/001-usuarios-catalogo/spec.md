# Feature Specification: Slice 1 — Usuarios, acceso y catálogo público

**Feature Branch**: Sin rama creada; identificador de feature `001-usuarios-catalogo`.

**Created**: 2026-12-06

**Status**: Draft

**Input**: Especificar M01 y M02 de UniMarket (UNSCH), RF-01 a RF-13: registro institucional,
verificación, acceso y recuperación, perfil, roles, publicaciones propias y catálogo público
con búsqueda, filtros y privacidad. Fuente: `docs/UniMarket_Propuesta_v4_1_2.pdf`, secciones
4.2, 4.3 y 8.1; restricciones explícitas del usuario y constitución v1.0.0.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Explorar ofertas sin crear cuenta (Priority: P1)

Como visitante quiero buscar productos y servicios y consultar al oferente para comparar
alternativas antes de registrarme. Corresponde a HU-06 y RF-10 a RF-13.

**Why this priority**: Entrega el valor público del marketplace y permite descubrir ofertas.

**Independent Test**: Con publicaciones y perfiles de prueba, navegar sin cuenta y comparar
resultados, detalle y perfil público sin ejecutar compras ni publicar.

**Acceptance Scenarios**:

1. **Given** ofertas disponibles y otras pausadas, vendidas, no disponibles o restringidas,
   **When** se consulta catálogo sin sesión, **Then** solo las disponibles aparecen como ofertas.
2. **Given** títulos y descripciones conocidos, **When** se busca texto y se combinan tipo,
   categoría, precio, modalidad, facultad y valoración mínima, **Then** todos los resultados
   satisfacen la búsqueda y cada filtro según FR-021 a FR-026.
3. **Given** un servicio por cotización y un producto con precio fijo, **When** se aplica un
   rango numérico, **Then** el servicio sin precio definido queda excluido y no se trata como cero.
4. **Given** una oferta disponible, **When** se consulta detalle y oferente, **Then** se muestran
   los datos públicos, la condición de correo verificado y reputación disponible, sin correo
   completo, credenciales, datos de pago, comprobantes ni accesos privados.
5. **Given** un oferente sin valoraciones, **When** se consulta su perfil, **Then** aparece
   “Sin valoraciones”; al filtrar por valoración mínima, sus ofertas no satisfacen ese filtro.
6. **Given** una búsqueda sin coincidencias o una oferta retirada, **When** se consulta,
   **Then** se muestra un estado vacío o de no disponible, sin exponer información privada.

### User Story 2 - Crear y verificar una cuenta institucional (Priority: P1)

Como estudiante quiero registrar y verificar mi correo para obtener una cuenta habilitada
para publicar. Corresponde a HU-01 y RF-01, RF-02 y RF-06.

**Why this priority**: Establece identidad y elegibilidad antes de cualquier acción privada.

**Independent Test**: Registrar una dirección de prueba, recibir el mensaje de verificación
y verificarla sin depender de publicaciones ni operaciones comerciales.

**Acceptance Scenarios**:

1. **Given** nombre, contraseña válida y correo nuevo `alumno@unsch.edu.pe`, **When** se
   registra, **Then** se crea una sola cuenta STUDENT sin verificar y se envía verificación.
2. **Given** un registro con dominio ajeno, **When** opera la configuración normal,
   **Then** se rechaza; solo la excepción explícita de pruebas permite otros dominios.
3. **Given** una cuenta pendiente, **When** su titular presenta un token válido de verificación,
   **Then** se verifica ese correo; un token inválido, vencido o ya usado no modifica la cuenta.
4. **Given** una cuenta existente, **When** se repite el registro con diferencias de mayúsculas
   o espacios exteriores en el correo, **Then** no se crea una cuenta duplicada.
5. **Given** una cuenta sin verificar, **When** solicita publicar, **Then** se deniega y se ofrece
   verificar; puede solicitar reenvío, que invalida el token previo y respeta límites de abuso.
6. **Given** dos registros simultáneos del mismo correo, **When** se procesan,
   **Then** existe como máximo una cuenta y los errores no revelan secretos.

### User Story 3 - Acceder, cerrar sesión y recuperar el acceso (Priority: P1)

Como titular quiero acceder con seguridad, terminar mi sesión y recuperar mi contraseña.
Corresponde a HU-02 y RF-03, RF-04 y RF-06.

**Why this priority**: Evita acceso no autorizado y pérdida permanente de acceso a la cuenta.

**Independent Test**: Usar cuentas preparadas, iniciar sesión, acceder al perfil, cerrar sesión
y recuperar acceso sin crear publicaciones.

**Acceptance Scenarios**:

1. **Given** una cuenta verificada y habilitada, **When** ingresa credenciales correctas,
   **Then** obtiene sesión; credenciales incorrectas no permiten acceder y producen un mensaje genérico.
2. **Given** una cuenta no verificada o restringida, **When** intenta acceder a funciones privadas,
   **Then** se deniega; verificar correo no levanta una restricción de cuenta.
3. **Given** una sesión activa, **When** se cierra, **Then** deja de autorizar peticiones incluso
   si se reutiliza su credencial; repetir el cierre no causa efectos adicionales.
4. **Given** correo existente o inexistente, **When** solicita recuperación, **Then** recibe
   una respuesta equivalente; solo el correo registrado recibe instrucciones utilizables.
5. **Given** una solicitud válida, **When** se cambia contraseña mediante su token vigente,
   **Then** la nueva contraseña funciona, la anterior y las sesiones previas dejan de funcionar.
6. **Given** token vencido, alterado, reutilizado o destinado a verificación de correo,
   **When** se intenta recuperar contraseña, **Then** no se cambia ninguna contraseña.
7. **Given** una cuenta ADMIN, **When** intenta obtener acceso administrativo,
   **Then** se exige segundo factor; un STUDENT no puede asignarse ese rol mediante registro o perfil.

### User Story 4 - Mantener el perfil propio (Priority: P2)

Como estudiante quiero actualizar mi nombre visible, escuela, descripción y foto para
presentarme ante otros participantes. Corresponde a HU-03 y RF-05, RF-06.

**Why this priority**: Proporciona contexto público del oferente y mantiene sus datos vigentes.

**Independent Test**: Con una cuenta verificada preparada, editar el perfil y consultar su
vista pública desde otra sesión y como visitante.

**Acceptance Scenarios**:

1. **Given** el titular autenticado, **When** cambia campos permitidos, **Then** persisten y se
   reflejan en su perfil público; omitir foto o descripción no impide guardar un nombre válido.
2. **Given** una imagen válida, **When** se añade, reemplaza o retira la foto,
   **Then** el perfil muestra la versión elegida sin vincular archivos ajenos.
3. **Given** otro estudiante o una sesión inválida, **When** intenta editar el perfil,
   **Then** se rechaza sin cambios; tampoco pueden alterarse correo verificado, rol o habilitación.
4. **Given** una escuela elegida del directorio académico, **When** se guarda,
   **Then** queda asociada a su facultad y permite filtrar las ofertas del estudiante por ella.

### User Story 5 - Publicar y gestionar productos propios (Priority: P2)

Como estudiante vendedor quiero ofrecer libros, separatas y artículos usados y mantener su
disponibilidad. Corresponde a HU-04 y RF-07, RF-09 y RF-06.

**Why this priority**: Habilita la oferta de productos y evita anuncios de artículos ya vendidos.

**Independent Test**: Con cuenta verificada y categorías preparadas, crear un producto,
consultarlo como visitante y recorrer sus cambios de estado sin acuerdos ni pagos.

**Acceptance Scenarios**:

1. **Given** un titular habilitado, **When** envía título, descripción, categoría activa, precio,
   conservación e imágenes válidos, **Then** se publica el producto asociado a ese titular.
2. **Given** datos obligatorios ausentes, precio inválido o archivo rechazado,
   **When** intenta publicar, **Then** recibe errores de campos y no aparece una oferta incompleta.
3. **Given** una oferta propia disponible, **When** la edita o pausa, **Then** guarda cambios
   válidos o sale del catálogo; al reactivarla vuelve a aparecer si continúa habilitada.
4. **Given** un producto propio disponible o pausado, **When** lo marca vendido o no disponible,
   **Then** deja de ofrecerse; no se genera automáticamente una venta, pago ni valoración.
5. **Given** una oferta ajena o restringida, **When** un estudiante intenta modificarla o
   reactivarla, **Then** se rechaza; las referencias históricas no se reescriben por una edición.

### User Story 6 - Ofrecer servicios con tarifas claras (Priority: P2)

Como estudiante prestador quiero publicar tutorías, programación, diseño e impresiones con
modalidad y precio fijo o por cotización. Corresponde a HU-05 y RF-08, RF-09 y RF-06.

**Why this priority**: Completa la oferta de servicios sin anticipar reservas ni negociación interna.

**Independent Test**: Crear servicios de cada tipo con cuenta verificada, consultar su precio
y modalidad públicamente y cambiar su disponibilidad.

**Acceptance Scenarios**:

1. **Given** datos válidos y modalidad, **When** publica con precio fijo,
   **Then** la oferta identifica al prestador y muestra importe y moneda.
2. **Given** un servicio por cotización, **When** se publica sin importe fijo,
   **Then** se muestra “Por cotización”, sin presentarlo como gratuito.
3. **Given** tarifa ambigua o mezcla de importe fijo y cotización, **When** intenta publicar,
   **Then** se rechaza hasta elegir una sola forma de precio.
4. **Given** un servicio propio, **When** se edita, pausa, reactiva o marca no disponible,
   **Then** se aplican permisos y visibilidad equivalentes a los productos; marcar vendido
   se reserva a productos. Una tutoría publicada no crea horarios ni reservas.

### Edge Cases

- Correos con formato inválido, subdominios no autorizados o sufijos engañosos se rechazan;
  `unsch.edu.pe.ejemplo.com` no es el dominio institucional admitido.
- La excepción de correo no omite verificación, contraseña, unicidad ni control de permisos;
  se rechaza su habilitación en producción y nunca la activa una petición del visitante.
- Token consumido simultáneamente solo permite una confirmación; los propósitos de
  verificación y recuperación no son intercambiables. Un reenvío invalida el token anterior.
- Fallo al enviar correo deja cuenta pendiente y permite reintentar sin duplicarla;
  los mensajes no contienen contraseñas ni información privada de operaciones.
- Expiración, cierre o revocación de sesión mientras se edita impide guardar y evita pérdida
  silenciosa de datos; una cuenta restringida no recupera permisos por conservar su sesión.
- Precio negativo, cero, más de dos decimales, mínimo mayor al máximo o filtros fuera del
  dominio admitido producen validación clara, sin transformar datos inválidos silenciosamente.
- La búsqueda vacía equivale a no filtrar texto; páginas fuera de rango muestran estado vacío.
  Cambiar filtros reinicia la página y conserva el criterio visible.
- Oferente sin escuela no coincide con una facultad específica; sin reputación no coincide
  con valoración mínima; sin precio fijo no coincide con límites numéricos.
- Publicación retirada durante la navegación no puede presentarse como contratable mediante
  enlace directo. Restringir la cuenta oculta sus ofertas públicas sin borrar historial.
- Archivo que supera límites, contenido incompatible con imagen o identificador ajeno se
  rechaza sin reemplazar la foto vigente ni publicar imágenes incompletas.
- Ediciones concurrentes de una publicación o perfil no sobrescriben cambios sin avisar:
  el segundo editor recibe conflicto y puede recargar antes de volver a guardar.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001 / RF-01**: Registrar nombre, correo institucional y contraseña en una cuenta
  STUDENT única; normalizar espacios exteriores y mayúsculas del correo antes de verificar
  unicidad, incluso frente a solicitudes concurrentes.
- **FR-002 / RF-01**: Admitir exactamente `@unsch.edu.pe` en operación normal; la excepción
  de pruebas es explícita, desactivada por defecto y no admisible en producción.
- **FR-003 / RF-02**: Enviar verificación al correo registrado mediante token de un solo uso,
  con vencimiento; solo su validación marca el correo como verificado.
- **FR-004 / RF-02**: Permitir reenvío con control de abuso, invalidar tokens anteriores y
  reintentar envíos fallidos sin duplicar cuenta ni declarar verificación inexistente.
- **FR-005 / RF-03**: Permitir acceso con correo y contraseña correctos únicamente a cuentas
  verificadas y habilitadas; comunicar errores sin revelar contraseñas ni existencia de cuentas
  mediante los mensajes de credenciales inválidas.
- **FR-006 / RF-03**: Cerrar e invalidar la sesión actual de forma efectiva e idempotente;
  no basta con ocultar la interfaz o borrar una credencial del dispositivo.
- **FR-007 / RF-04**: Solicitar recuperación con respuesta equivalente para correos existentes
  e inexistentes; enviar al titular un token específico, temporal y utilizable una sola vez.
- **FR-008 / RF-04**: Cambiar contraseña solo con token de recuperación válido, invalidando
  contraseña anterior, tokens de recuperación pendientes y sesiones existentes de la cuenta.
- **FR-009 / RF-05**: Permitir al titular editar nombre visible, escuela profesional,
  descripción y foto opcional, incluyendo sustitución o retirada de foto; un nombre vacío no es válido.
- **FR-010 / RF-05**: Asociar cada escuela a una facultad del directorio académico; admitir
  perfil inicialmente sin escuela y descripción sin exigir una foto.
- **FR-011 / RF-06**: Reconocer STUDENT como cuenta única compradora y vendedora y ADMIN como
  rol privilegiado. Registro y edición ordinarios no conceden ni cambian roles administrativos.
- **FR-012 / RF-06**: Rechazar toda modificación privada sin sesión vigente, cuenta verificada
  y habilitada, propiedad y permisos. El identificador enviado por un cliente no concede propiedad.
- **FR-013 / RF-06**: Exigir segundo factor para acceso administrativo; la provisión de ADMIN
  es un procedimiento controlado ajeno al registro público, sin panel M08 en este slice.
- **FR-014 / RF-07**: Publicar productos de libros, separatas o artículos usados con título,
  descripción, categoría activa, precio fijo positivo en soles, conservación e imágenes.
- **FR-015 / RF-07, RF-08**: Asociar de forma inalterable la propiedad al autor autorizado;
  validar datos y archivos antes de mostrar la oferta como disponible.
- **FR-016 / RF-08**: Publicar tutorías, programación, diseño e impresiones con título,
  descripción, categoría activa, modalidad presencial, virtual o ambas y forma de precio.
- **FR-017 / RF-08**: Exigir exactamente una forma de precio: fijo con importe positivo en
  soles y hasta dos decimales, o por cotización sin importe fijo; mostrar esta distinción.
- **FR-018 / RF-09**: Permitir al propietario editar campos de contenido y pausar/reactivar
  ofertas disponibles/pausadas; marcar productos como vendidos y productos o servicios como
  no disponibles. No permitir cambiar propietario, tipo producto/servicio ni restricciones.
- **FR-019 / RF-09**: Conservar historial y referencias previas; no ofrecer eliminación
  destructiva. Las ediciones no reescriben condiciones de futuros acuerdos ya registrados.
- **FR-020 / RF-09, RF-10**: Mantener separados disponibilidad y restricción: solo ofertas
  disponibles de titulares habilitados y sin restricción son públicas y contratables;
  otras son visibles al propietario autorizado en su gestión y no publican detalle comercial.
- **FR-021 / RF-10, RF-11**: Consultar catálogo y detalles disponibles sin sesión, con
  resultados paginados, orden estable por publicación más reciente y desempate por identificador;
  buscar texto en título y descripción sin distinguir mayúsculas ni tildes.
- **FR-022 / RF-11**: Interpretar la búsqueda como coincidencia de todos los términos
  separados por espacios, presentes en título o descripción; texto vacío no restringe resultados.
- **FR-023 / RF-12**: Combinar mediante intersección búsqueda y filtros por tipo
  producto/servicio, categoría, precio mínimo/máximo inclusivos, modalidad, facultad del
  oferente y valoración mínima inclusiva de 1 a 5. Cada filtro es opcional e independiente.
- **FR-024 / RF-12**: Excluir ofertas por cotización de cualquier filtro numérico de precio;
  no asignarles cero. Sin filtro de precio pueden aparecer junto a las de precio fijo.
- **FR-025 / RF-12**: Aplicar modalidad a servicios: presencial incluye presencial y ambas,
  virtual incluye virtual y ambas, ambas solo ambas. Productos sin modalidad quedan fuera
  al seleccionar dicho filtro; facultad usa la asociación de escuela del oferente.
- **FR-026 / RF-12, RF-13**: Consultar reputación válida disponible sin permitir crearla
  en este slice; mostrar promedio y cantidad, o “Sin valoraciones”. Un oferente sin
  valoraciones no satisface valoración mínima; no se inventan puntuaciones iniciales.
- **FR-027 / RF-13**: Mostrar perfil público con nombre visible, escuela/facultad cuando
  existan, descripción, foto, indicador de correo verificado y reputación disponible;
  no divulgar dirección completa de correo, datos de pago ni detalles privados de cuenta.
- **FR-028 / RF-05 a RF-13**: Exponer únicamente imágenes autorizadas del perfil y catálogo,
  rechazando vinculación de objetos ajenos. Ninguna vista pública, búsqueda, error o
  referencia de archivo concede acceso a comprobantes, evidencias o enlaces privados.
- **FR-029 / RF-05, RF-07, RF-08**: Validar imágenes por contenido, tipo, tamaño y cantidad
  conforme a límites publicados; los rechazos preservan los datos válidos existentes.
- **FR-030 / RF-01 a RF-13**: Informar validaciones, conflictos, falta de permisos y estados
  vacíos de manera comprensible; formularios y filtros deben funcionar desde celular y teclado.
- **FR-031 / RF-05, RF-09**: Detectar ediciones concurrentes para evitar pérdida silenciosa
  de cambios y permitir al titular recargar la versión vigente antes de reintentar.

### Key Entities *(include if feature involves data)*

- **Cuenta**: identidad única, correo normalizado, nombre, credencial protegida, verificación,
  habilitación y rol STUDENT o ADMIN. Comprar/vender no crea cuentas separadas.
- **Verificación y recuperación**: autorización temporal de un solo propósito y uso,
  vinculada a cuenta, vencimiento y consumo; sin exposición pública.
- **Sesión**: acceso autenticado asociado a cuenta, vigencia e invalidación.
- **Perfil**: nombre visible, escuela, descripción y foto opcionales; proyección pública
  diferenciada de credenciales y datos privados.
- **Escuela y facultad**: directorio académico de escuelas y su facultad para clasificación.
- **Categoría**: clasificación activa/inactiva de productos o servicios; usada por catálogo
  sin incluir aquí su administración.
- **Publicación**: propietario, tipo, título, descripción, categoría, fecha, disponibilidad,
  restricción y versión de edición; historial preservado.
- **Producto**: publicación con precio fijo, conservación e imágenes.
- **Servicio**: publicación con clase de servicio, modalidad y precio fijo o por cotización.
- **Imagen**: archivo validado asociado al titular y contexto, usado como foto o imagen de oferta.
- **Resumen de reputación**: promedio y cantidad de valoraciones verificadas del oferente,
  provisto por el módulo correspondiente cuando exista, sin escritura en este slice.

### Alcance, trazabilidad y restricciones vinculantes

| Fuente | Historia de este slice | Requisitos derivados | Evidencia de aceptación |
| --- | --- | --- | --- |
| RF-01 / CA-01 / HU-01 | US2 | FR-001, FR-002 | US2.1, US2.2, US2.4, US2.6 |
| RF-02 / CA-02 / HU-01 | US2 | FR-003, FR-004 | US2.3, US2.5; tokens concurrentes y fallo de correo |
| RF-03 / CA-03 / HU-02 | US3 | FR-005, FR-006 | US3.1 a US3.3 |
| RF-04 / CA-04 / HU-02 | US3 | FR-007, FR-008 | US3.4 a US3.6 |
| RF-05 / CA-05 / HU-03 | US4 | FR-009, FR-010, FR-029, FR-031 | US4.1 a US4.4; archivos y edición concurrente |
| RF-06 / CA-06 / HU-03 | US2, US3, US4 | FR-011 a FR-013 | US2.5, US3.2, US3.7, US4.3 |
| RF-07 / CA-07 / HU-04 | US5 | FR-014, FR-015, FR-029 | US5.1, US5.2 |
| RF-08 / CA-08 / HU-05 | US6 | FR-015 a FR-017, FR-029 | US6.1 a US6.3 |
| RF-09 / CA-09 / HU-04 | US5, US6 | FR-018 a FR-020, FR-031 | US5.3 a US5.5, US6.4; edición concurrente |
| RF-10 / CA-10 / HU-06 | US1 | FR-020, FR-021 | US1.1, US1.6 |
| RF-11 / CA-11 / HU-06 | US1 | FR-021, FR-022 | US1.2; búsqueda vacía y paginación |
| RF-12 / CA-12 / HU-06 | US1 | FR-023 a FR-026 | US1.2, US1.3, US1.5; límites de filtros |
| RF-13 / CA-13 / HU-06 | US1 | FR-026 a FR-028 | US1.4, US1.5; archivos privados ajenos |

FR-030 aplica transversalmente a las seis historias. La implementación debe respetar los
principios I y II de la constitución para stack y límites de módulos; III y IV preservan
contratos para siguientes slices sin implementar operaciones; V gobierna seguridad y calidad.

Restricciones técnicas solicitadas, separadas de los resultados de negocio: sesión con JWT
según constitución; foto e imágenes en R2; excepción de dominio mediante
`DEV_ALLOW_ANY_EMAIL`, ausente o falsa por defecto, efectiva solo en desarrollo/pruebas y
rechazada en producción. No se define aquí su mecanismo de implementación. El futuro código
debe superar `tsc --noEmit` sin errores antes de cerrar tareas según la constitución.

Quedan fuera del slice RF-14 en adelante: horarios, reservas, solicitudes de operación,
acuerdos, pagos, comprobantes, valoraciones nuevas, incidencias y panel administrativo.
Publicar una tutoría solo crea una oferta de servicio. No se implementan IA ni chat.
La verificación/recuperación incluye el correo indispensable para M01, sin ampliar al centro
de notificaciones de M07. Se reconocen roles y restricciones, sin implementar moderación M08.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 100% de los casos de aceptación de RF-01 a RF-13 tiene resultado reproducible
  con actor, datos, acción y evidencia; ningún caso de rechazo crea cambios no autorizados.
- **SC-002**: En pruebas de registro concurrente existe como máximo una cuenta por correo
  normalizado; el 100% de tokens inválidos, vencidos, reutilizados o de otro propósito se rechaza.
- **SC-003**: El 100% de intentos probados con sesiones cerradas, vencidas o revocadas,
  cuentas restringidas o propiedad ajena se rechaza; no existe escalamiento de STUDENT a ADMIN.
- **SC-004**: El 100% de ofertas visibles en el conjunto de prueba satisface todos los
  filtros activos; ningún precio por cotización se compara como cero ni se inventa reputación.
- **SC-005**: Ninguna consulta pública o intento probado de acceso a archivo ajeno revela
  correo completo, secretos, información de pago, comprobantes o enlaces privados.
- **SC-006**: Al menos 9 de 10 participantes representativos pueden registrarse y verificarse,
  publicar una oferta válida y localizar otra mediante filtros sin asistencia, usando datos
  preparados y entrega de correo operativa; se registra tiempo y puntos de dificultad.
- **SC-007**: Las seis historias pueden recorrerse en pantalla móvil y con teclado sin perder
  acciones; en la evaluación anterior al menos 9 de 10 participantes reconocen disponibilidad,
  precio fijo frente a cotización y condición “Sin valoraciones” sin explicación del evaluador.

## Assumptions

- El usuario confirma `unsch.edu.pe` como dominio admitido para esta feature; no se presenta
  como comprobación externa de matrícula. La excepción de pruebas no modifica esa regla en producción.
- La cuenta no verificada puede consultar catálogo, verificar y recuperar acceso, pero no
  obtiene sesión privada ordinaria hasta verificar. No se incluye cambio de correo en este slice.
- Los precios son en soles, positivos y con hasta dos decimales. La conservación usa opciones
  de catálogo “Como nuevo”, “Buen estado” y “Con detalles”; título y descripción aclaran defectos.
- Los productos requieren al menos una imagen; las imágenes de servicio y la foto de perfil
  son opcionales. La modalidad de servicios permite presencial, virtual o ambas.
- Vendido (productos) y no disponible son estados finales en este slice; reactivar solo
  revierte una pausa. Cambiar una oferta de producto a servicio exige una publicación nueva.
- Categorías, escuelas/facultades y cuenta ADMIN de prueba deben estar disponibles como datos
  controlados; la gestión de esos directorios y la asignación pública de ADMIN no forman parte del slice.
- La reputación de producción será provista por M06; mientras no exista historial se muestra
  ausencia de valoraciones. Los filtros se validan con resúmenes preparados de prueba,
  sin crear valoraciones ficticias de producción ni implementar M06.
- La evaluación de usabilidad y las pruebas de permisos no acreditan las metas de capacidad,
  rendimiento, costo o disponibilidad del proyecto; se heredan para planificación posterior.
- Dependencias de planificación: canal de correo operativo, directorio académico validado,
  política de contraseña, duración de sesiones y tokens, mecanismo de segundo factor y
  límites de abuso. Deben quedar definidos con valores verificables antes de implementar
  los flujos afectados, sin introducir aquí contratos técnicos ni secretos.
- Continúan pendientes de aprobación según el anexo A los tipos, tamaños y máximo de archivos,
  duración de accesos temporales y política de retención/eliminación. FR-029 se verifica
  contra los valores que se aprueben; su aprobación bloquea completar la carga de archivos,
  no la planificación. Este slice no establece borrado automático ni plazos comerciales.

## Ajustes autorizados posteriores — 2026-12-06

Se admite JFIF declarado como image/jpeg o image/pjpeg, validando bytes JPEG reales.
El alias pjpeg se normaliza a image/jpeg antes de guardar en R2/D1; no requiere migración
ni amplía el límite de 5 000 000 bytes ni los cupos. Frontend incluye .jfif en accept.

Excepción de desarrollo solicitada expresamente: APP_ENV development/test junto con
MAIL_MODE=test devuelve verificationToken al registrar/reenviar y resetToken al recuperar,
solo cuando realmente se emite un token. No hay token en duplicados, cuentas inexistentes
o no elegibles. Respuestas no-store; los tokens conservan propósito, 24 h y un solo uso.
Con Resend no se exponen; staging/producción rechazan MAIL_MODE=test.
El frontend los mantiene exclusivamente en memoria, sin URL ni storage, y ofrece el botón
«Verificar ahora (Modo Prueba)» en /verificar y atajo a /restablecer. Este modo permite
activar cuentas de prueba sin acreditar control real del correo; no se utiliza en producción.
Esta excepción sustituye las afirmaciones anteriores de respuesta siempre genérica en modo
de prueba; en operación real la respuesta permanece genérica y no incluye tokens.
