<!--
Sync Impact Report (material temporal de revisión; retirar antes del commit)
- Cambio de versión: plantilla sin versión ratificada -> 1.0.0.
- Motivo: primera adopción; no existe una constitución previa con versión efectiva.
- Principios definidos en sustitución de los cinco espacios de la plantilla:
  I. Plataforma Cloudflare y stack obligatorio.
  II. Monolito modular y Arquitectura Limpia.
  III. Acuerdos versionados y pagos P2P externos.
  IV. Tutorías con integridad transaccional.
  V. Seguridad, trazabilidad y calidad verificable.
- Secciones incorporadas: Restricciones y alcance; Flujo de desarrollo y puertas de calidad;
  Governance concretada para el proyecto.
- Secciones eliminadas: ninguna sección estructural; retirados ejemplos y marcadores.
- Sustitución técnica del PDF: Express, Supabase y PostgreSQL, junto con Vercel/Render como
  alojamiento previsto, ceden ante Workers/Hono, D1 y R2 en Cloudflare.
- Plantillas y comandos dependientes: sin modificaciones; leen la constitución en ejecución.
- TODOs de plantilla: ninguno. Se conservan las políticas pendientes del anexo A en
  Restricciones y alcance; no equivalen a requisitos implementados.
-->

# UniMarket (UNSCH) Constitution

## Core Principles

### I. Plataforma Cloudflare y stack obligatorio

El frontend DEBE residir en `/apps/web` y usar React, TypeScript, Vite y Tailwind CSS.
El backend DEBE residir en `/apps/api` y usar Cloudflare Workers, Hono y TypeScript.
La aplicación DEBE alojarse en Cloudflare: activos web en su alojamiento estático y API
en Workers. La persistencia relacional DEBE usar Cloudflare D1 (SQLite), y los archivos,
Cloudflare R2. La autenticación DEBE usar JWT mediante `jose` y primitivas Web Crypto.

Está PROHIBIDO incorporar Supabase, Express, Prisma o Next.js, incluso como solución
transitoria. El backend NO DEBE requerir un servidor Node.js persistente; las herramientas
locales de compilación pueden ejecutarse con Node.js. SQL y migraciones DEBEN corresponder
a SQLite/D1, sin asumir extensiones, rangos ni funciones transaccionales de PostgreSQL.

La plataforma de ejecución, datos y archivos DEBE ser 100% Cloudflare. Resend se permite
exclusivamente como proveedor externo de correo mediante un adaptador de infraestructura;
no sustituye alojamiento, autenticación ni almacenamiento. Yape, Plin, bancos y plataformas
de reuniones son servicios usados externamente por los participantes, sin integración para
mover dinero o crear reuniones.

Esta decisión sustituye las alternativas técnicas del PDF y evita introducir servicios o
dependencias incompatibles con el entorno de ejecución elegido.

### II. Monolito modular y Arquitectura Limpia

La API DEBE constituir un único monolito modular desplegable con exactamente ocho módulos
funcionales en `/apps/api/src/modules`: `users`, `catalog`, `tutoring`, `agreements`,
`payments`, `trust`, `notifications` y `administration`. No se permiten microservicios ni
despliegues independientes por módulo.

Cada módulo DEBE contener las cuatro capas siguientes:

- `domain`: entidades, objetos de valor e invariantes en TypeScript puro, sin dependencias
  externas ni imports de Hono, `jose`, SDK de Cloudflare, SQL o APIs de infraestructura.
- `application`: casos de uso, autorización de negocio, coordinación y puertos de entrada
  y salida. Depende del dominio y de contratos, nunca de adaptadores concretos.
- `infrastructure`: adaptadores D1, R2, Resend e identidad según la responsabilidad del
  módulo. Implementa puertos definidos en `application` sin decidir reglas de negocio.
- `presentation`: rutas Hono, validación HTTP y transformación de DTO; invoca casos de uso
  y no contiene SQL ni invariantes de negocio.

La composición DEBE inyectar adaptadores desde fuera del núcleo. Los módulos DEBEN
colaborar mediante contratos públicos, identificadores y eventos; NO DEBEN importar
repositorios internos ajenos ni modificar sus tablas por acceso directo no coordinado.
Compartir D1 no elimina la propiedad lógica de datos por módulo. Las operaciones entre
módulos DEBEN coordinarse mediante puertos y una unidad de trabajo explícita.

Las responsabilidades son: `users`, identidad y perfiles; `catalog`, publicaciones y
consulta; `tutoring`, disponibilidad y reservas; `agreements`, condiciones y cumplimiento;
`payments`, seguimiento P2P; `trust`, reputación e incidencias; `notifications`, avisos y
correo; `administration`, moderación, gestión de categorías, métricas, exportación y
auditoría. Administración DEBE gestionar categorías mediante el contrato público del
catálogo, sin duplicar su propiedad. Esta separación mantiene comprobables las reglas sin
infraestructura y permite reemplazar adaptadores sin alterar el dominio.

### III. Acuerdos versionados y pagos P2P externos

Los acuerdos DEBEN conservar versiones de monto, condiciones y plazo, junto con la
identidad, fecha y versión de cada aceptación. Ambos participantes DEBEN ser distintos;
el vendedor o prestador DEBE corresponder al propietario de la publicación. Solo la
aceptación de ambos sobre la misma versión vigente habilita el acuerdo y la consulta de
datos de pago por el comprador. Una modificación DEBE crear otra versión y exigir nuevas
aceptaciones; NO DEBE reutilizar consentimientos de versiones anteriores ni sobrescribir
su historial. El backend DEBE rechazar aceptaciones sobre una versión ya sustituida.

Los pagos DEBEN realizarse directamente entre participantes fuera de UniMarket. Está
PROHIBIDO incorporar pasarelas bancarias, APIs de verificación bancaria, custodia,
transferencias, cobro de comisiones o ejecución de reembolsos. El sistema solo DEBE
registrar reportes con monto, fecha, medio, referencia cuando exista y comprobante privado
en R2. NO DEBE solicitar contraseñas bancarias, PIN ni credenciales de billeteras.

Un comprobante solo acredita un reporte. Únicamente el receptor autorizado DEBE confirmar
manualmente la recepción tras revisar su cuenta; ni administración ni un proceso
automático pueden sustituirlo. Las observaciones y aclaraciones DEBEN conservar versiones
y requerir una nueva revisión del receptor. Una cancelación NO DEBE implicar reembolso;
las devoluciones externas solo se registran con evidencia y seguimiento.

Acuerdo, pago, entrega, reserva e incidencia DEBEN tener estados independientes. Completar
una operación exige acuerdo aceptado, recepción del pago confirmada y recepción del
producto o servicio confirmada por el comprador después del cumplimiento informado por
el vendedor. Solo una operación completada habilita una valoración por participante y
acuerdo, en escala de 1 a 5. La separación impide confundir declaraciones con hechos
confirmados o resoluciones administrativas con consentimientos de los participantes.

### IV. Tutorías con integridad transaccional

Aceptar una solicitud o adjuntar un comprobante NO DEBE confirmar una reserva. La reserva
solo DEBE confirmarse con acuerdo vigente aceptado por ambos, recepción del pago
confirmada manualmente por el receptor y disponibilidad validada transaccionalmente.

La validación y escritura de la confirmación DEBEN constituir una operación atómica en D1,
protegida por restricciones o mecanismos transaccionales compatibles con D1/SQLite.
Consultar disponibilidad y escribir después sin protección de concurrencia está PROHIBIDO.
La implementación DEBE impedir reservas confirmadas superpuestas del mismo tutor,
incluso entre publicaciones distintas. Dos confirmaciones concurrentes incompatibles NO
DEBEN completarse ambas; los reintentos DEBEN ser idempotentes. Un bloqueo en memoria de
un Worker NO DEBE usarse como garantía de exclusión.

Si el receptor confirma dinero recibido y el horario ya está ocupado, el hecho de pago
DEBE persistir como confirmado, la reserva incompatible NO DEBE confirmarse y el conflicto
DEBE quedar registrado para incidencia, reprogramación o seguimiento de devolución externa.
La coordinación transaccional DEBE preservar este resultado alternativo sin perder el
pago por un rollback de reserva ni solicitar otro pago automáticamente. Una confirmación
tardía NO DEBE reactivar reservas canceladas ni desplazar reservas confirmadas.

La reprogramación DEBE conservar el horario vigente hasta la aceptación de la contraparte
y la validación transaccional del nuevo horario. Un cambio económico DEBE generar una
nueva versión del acuerdo. El tutor crea la reunión fuera de UniMarket y puede registrar
su lugar o enlace antes; el acceso del estudiante solo DEBE habilitarse con reserva
confirmada. Los demás accesos se restringen a participantes y al administrador autorizado
para una incidencia. Estas reglas protegen la asignación del horario y la evidencia real
del dinero sin atribuir a la plataforma capacidades bancarias.

### V. Seguridad, trazabilidad y calidad verificable

Toda operación privada DEBE validar en backend sesión, rol, propiedad, participación y
estado; las transacciones de estudiantes exigen cuenta registrada, correo verificado y
cuenta habilitada. La identidad del actor DEBE derivarse del JWT validado, nunca de un
identificador libre enviado por el cliente. La validación JWT DEBE comprobar firma,
algoritmo permitido, expiración, emisor y audiencia; el diseño DEBE permitir cierre de
sesión y revocación. Las contraseñas DEBEN almacenarse mediante derivación criptográfica
con sal individual y parámetros explícitos usando Web Crypto, nunca en texto plano.
Verificación y recuperación DEBEN usar secretos de duración limitada y un solo uso.
Administración DEBE exigir segundo factor. Verificar correo NO acredita matrícula vigente.

Comprobantes y evidencias DEBEN permanecer privados en R2 y autorizarse por contexto
antes de su entrega; conocer una clave de objeto no concede acceso. Los archivos DEBEN
validarse por tipo y tamaño. Secretos y credenciales privilegiadas NO DEBEN exponerse en
frontend, repositorio, avisos o registros. La auditoría DEBE registrar actor, acción,
entidad y fecha de acciones sensibles, sin contraseñas, tokens completos ni datos
financieros privados. La API y los archivos privados NO DEBEN servirse desde caché pública;
solo el contenido público puede cachearse, con invalidación al cambiar la publicación.

Los avisos DEBEN persistirse y los envíos de correo DEBEN poder reintentarse sin duplicar
efectos de negocio. Un fallo de Resend NO DEBE revertir acuerdos, pagos o reservas ya
registrados. Los correos solo DEBEN dirigir al detalle autenticado, sin comprobantes,
datos bancarios ni enlaces privados de sesión.

Todo código generado o modificado DEBE pasar `tsc --noEmit` sin errores antes de completar
una tarea. El control DEBE cubrir todos los proyectos TypeScript afectados, incluidos
frontend, backend y código compartido aplicable; omitir archivos del proyecto para ocultar
errores está PROHIBIDO. Si el comando falla o no se puede ejecutar, la tarea NO DEBE
declararse completada. Este control no sustituye las pruebas funcionales, de permisos o
de concurrencia exigidas por el cambio.

## Restricciones y alcance

La fuente funcional es `docs/UniMarket_Propuesta_v4_1_2.pdf`, versión 4.1.2: 54 requisitos
RF, 29 historias HU, 54 criterios CA y nueve escenarios de calidad. Esta constitución
mantiene su alcance funcional y reemplaza sus decisiones de stack y proveedores conforme
al principio I; las menciones a Express, Supabase, PostgreSQL, Vercel o Render del documento
NO DEBEN interpretarse como autorización técnica vigente.

El catálogo, la búsqueda, los filtros y los perfiles públicos DEBEN poder consultarse sin
cuenta y sin exponer información privada. Una sola cuenta de estudiante puede comprar y
vender; no se exige suscripción de pago. La API DEBE ser REST JSON bajo `/api/v1`.
La interfaz DEBE ser adaptable y ofrecer etiquetas, estados claros y navegación por teclado.
Administración DEBE disponer de moderación, métricas y exportación Excel con permisos;
los montos reportados y confirmados DEBEN distinguirse sin presentarlos como verificación
bancaria.

Quedan PROHIBIDOS la IA, asistentes, recomendaciones o búsqueda mediante IA, el chat y
la mensajería interna. Las interacciones DEBEN usar solicitudes y acciones estructuradas;
los avisos internos no constituyen un chat. Quedan fuera de alcance reservas de salas,
carrito, logística de reparto, videoconferencias propias, creación automática de reuniones,
grabaciones y repositorios educativos. No se exige app nativa, PWA ni push; tampoco se
permite integración académica o SSO institucional sin autorización y documentación.

Las políticas del anexo A aún no aprobadas DEBEN permanecer explícitas como pendientes:
dominios institucionales admitidos; bloqueo y duración de franjas pendientes; vencimientos
por falta de pago o revisión; cancelaciones e inasistencias; conformidad y cierre de
reembolsos externos; diferencias económicas por reprogramación; retención, respaldo y
eliminación; límites de archivos y duración de accesos temporales; selección de eventos
enviados por correo y viabilidad de despliegue. Resend queda seleccionado como proveedor
por esta constitución, pero los eventos de correo adicionales siguen pendientes.
NO DEBEN inventarse dominios válidos, plazos, penalizaciones ni automatizaciones para
resolver estas políticas. La funcionalidad dependiente DEBE esperar su definición aprobada.

Las cifras del PDF son metas por validar: al menos 10 000 cuentas registradas, prueba de
500 usuarios concurrentes, p95 de API menor a 300 ms, disponibilidad mensual de 99.5%,
recuperación en dos minutos y operación de hasta S/ 100 mensuales. Las 15 000 personas de
comunidad potencial no son una concurrencia garantizada. Toda afirmación de cumplimiento
DEBE apoyarse en mediciones con entorno, datos, carga, duración, errores y recursos;
costos, dominio, impuestos y límites DEBEN revisarse antes del despliegue.

## Flujo de desarrollo y puertas de calidad

Cada especificación, plan y conjunto de tareas DEBE citar los principios y requisitos
aplicables y registrar las políticas pendientes que lo bloquean. La revisión arquitectónica
DEBE comprobar stack, ocho módulos, dirección de dependencias, contratos públicos y
propiedad de datos antes de aprobar implementación.

Antes de declarar completada una tarea con código, su responsable DEBE:

1. Ejecutar `tsc --noEmit` en cada proyecto TypeScript afectado y registrar comando,
   alcance y resultado sin errores. Un build de Vite o Workers no sustituye este control.
2. Verificar los criterios funcionales aplicables y permisos de backend con evidencia
   reproducible de actor, datos iniciales, acción y resultado.
3. Probar transiciones inválidas, reintentos e idempotencia cuando el cambio los afecte.
   Los cambios en reservas y pagos DEBEN incluir confirmaciones concurrentes con
   solapamiento, preservación del pago ante conflicto y rechazo de acceso privado ajeno.
4. Comprobar compatibilidad real con D1/SQLite para migraciones y operaciones atómicas
   afectadas, sin trasladar garantías de PostgreSQL ni simularlas solo en el frontend.
5. Revisar privacidad de R2, auditoría y persistencia de avisos cuando proceda, incluyendo
   fallo de correo sin reversión de negocio. Actualizar contratos y documentación afectados.

Las tareas exclusivamente documentales DEBEN validar coherencia, marcadores, versión y
fechas; no requieren ejecutar TypeScript si no generan ni modifican código. No se permite
afirmar que un control técnico se ejecutó cuando solo se definió como requisito.

## Governance

Esta constitución gobierna especificaciones, planificación, implementación y revisión de
UniMarket. Ante discrepancias técnicas con la propuesta 4.1.2 prevalecen las sustituciones
expresas aquí registradas. Los requisitos funcionales del PDF siguen vigentes dentro del
alcance y las reglas obligatorias de esta constitución.

Toda enmienda DEBE documentar motivo, principios afectados, impacto en artefactos y plan
de migración cuando proceda; requiere aprobación explícita del equipo responsable antes
de aplicarse como nueva norma. Cada revisión o PR DEBE comprobar conformidad y registrar
incumplimientos; una tarea incumplidora NO DEBE cerrarse como terminada. Las excepciones
a reglas obligatorias requieren una enmienda aprobada, no una justificación local.

Las versiones DEBEN seguir SemVer: MAJOR para eliminación o redefinición incompatible
de principios o gobierno; MINOR para nuevos principios, secciones o ampliaciones materiales;
PATCH para aclaraciones sin cambio normativo. La fecha de ratificación original DEBE
conservarse y la fecha de última enmienda DEBE actualizarse en formato ISO `YYYY-MM-DD`.
La versión `1.0.0` constituye la adopción inicial de esta constitución el 2026-12-06.

Los informes temporales de impacto DEBEN describir el cambio y los pendientes sin
confundirse con normas permanentes; el informe superior se retira antes del commit.
Las políticas pendientes DEBEN resolverse y quedar trazadas antes de implementar su
automatización, sin declarar anticipadamente aprobación docente, despliegue o metas cumplidas.

**Version**: 1.0.0 | **Ratified**: 2026-12-06 | **Last Amended**: 2026-12-06
