# Research — Slice 1

Fecha: 2026-12-06. Decisiones cerradas para planificación, sin despliegue ni aplicación ejecutable.
Las reglas funcionales proceden de `spec.md` y constitución v1.0.0. Este documento resuelve
sus parámetros técnicos para el corte; las políticas comerciales de otros slices siguen pendientes.

## R01. Plataforma y herramientas

**Decision**: npm workspaces con `apps/web`, `apps/api` y `packages/contracts`. TypeScript
estricto, módulos ESM. React y Vite para SPA, Tailwind con plugin Vite, `react-router-dom`
en modo declarativo. Hono y Zod validan HTTP; `jose` y Web Crypto implementan identidad.
Wrangler y Workers Vitest ejecutan pruebas en runtime Workers. La base de versiones se
fija abajo y se materializará en `package-lock.json`, sin usar `latest` en CI.

**Rationale**: Un lockfile y scripts raíz dan compilación reproducible. Zod queda en contratos
HTTP/presentación; el dominio no depende de esquemas externos. BrowserRouter no requiere SSR.

**Alternatives considered**: Next.js, Express, Prisma y Supabase están prohibidos; no se añade
ORM ni gestor monorepo adicional. `react-router-dom` se conserva por instrucción del usuario.

Base consultada en el registro npm el 2026-12-06: Node 24.x como herramienta; TypeScript
7.0.2; React/react-dom 19.3.1; Vite 8.4.1; Tailwind y @tailwindcss/vite 4.3.5;
react-router-dom 7.18.7; Hono 4.13.23; Zod 4.6.7; jose 6.3.0; Wrangler 4.171.0;
@vitejs/plugin-react 6.3.1; Playwright 1.65.2. **Vitest 4.1.0** y su runner/snapshot
4.1.0 con @cloudflare/vitest-pool-workers 0.23.0: no elegir Vitest 5.1.2 aunque sea latest,
porque el pool declara peers ^4.1.0. Se verificará instalación completa/peers al implementar,
sin usar --force ni --legacy-peer-deps para ocultar conflictos.
Fuentes de versiones/peers: [registro del pool](https://registry.npmjs.org/@cloudflare%2fvitest-pool-workers/0.23.0),
[registro de Vitest](https://registry.npmjs.org/vitest/4.1.0),
[registro Vite](https://registry.npmjs.org/vite/8.4.1),
[registro TypeScript](https://registry.npmjs.org/typescript/7.0.2).

Fuentes: [Hono Workers](https://hono.dev/docs/getting-started/cloudflare-workers),
[validación Hono](https://hono.dev/docs/guides/validation),
[Tailwind Vite](https://tailwindcss.com/docs/installation/using-vite),
[React Router declarativo](https://reactrouter.com/start/declarative/installation),
[Zod](https://zod.dev/), [jose](https://github.com/panva/jose).

## R02. Un origen y un backend modular

**Decision**: Producción usa un Worker API que sirve `/api/*` primero y distribuye los
activos compilados de `apps/web/dist` mediante binding `ASSETS`; fallback SPA solo fuera de
`/api/*`. Los ocho módulos viven en esa API, sin Workers separados por módulo. Desarrollo:
Vite en 5173 con proxy `/api` a Wrangler en 8787. No se habilita CORS abierto.

**Rationale**: El mismo origen simplifica cookies y evita que una URL API desconocida reciba
HTML. La plataforma ofrece static assets y modo SPA.

**Alternatives considered**: Dos dominios y autenticación cross-site añaden complejidad
innecesaria; no se usa Workers Sites, ni servidores Node persistentes.

Fuentes: [Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[SPA](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/),
[binding y prioridad Worker](https://developers.cloudflare.com/workers/static-assets/binding/).

## R03. Autenticación, contraseñas y revocación

**Decision**: JWT ES256 con `kid`, `iss`, `aud`, `sub`, `sid`, `iat`, `exp`, `authVersion` y `amr`.
Sesión absoluta de 24 h sin refresh automático. Cookie `um_session`, HttpOnly, Secure en
producción, SameSite=Lax, Path=/api; nunca localStorage. Cada petición privada valida JWT y
consulta sesión y cuenta en D1 primario; cierre revoca `sid`, recuperación revoca todas las
sesiones. El rol se lee de D1, no se confía en un rol enviado por el navegador.

Contraseñas de 12 a 128 caracteres Unicode, sin truncar ni normalizar y sin reglas arbitrarias
de composición. PBKDF2-SHA-256, 100000 iteraciones, sal individual aleatoria de 16 bytes,
salida de 32 bytes, prehash HMAC-SHA-256 con pepper secreto versionado. Se guardan algoritmo,
iteraciones, sal, resultado y versión de pepper; el pepper no está en D1. Rehash tras login
cuando cambien parámetros. Comparación de tiempo constante. Credenciales inexistentes usan
una derivación ficticia y respuesta genérica. Medir coste en Workers antes de producción.

**Rationale**: Workers soporta Web Crypto, pero hay un límite reportado de 100000 iteraciones
PBKDF2 en producción. El pepper separa un secreto del almacén, sin equivaler a aumentar el
factor de trabajo. No se promete una configuración superior que solo funcione en Node local.
Las pruebas de runtime, seguridad y tiempo de CPU son una puerta previa a producción.

**Alternatives considered**: JWT completamente stateless no permite revocar inmediatamente;
PBKDF2 600000 se descarta sin soporte real comprobado; bcrypt/SDK Node y autenticación externa
no corresponden al stack autorizado. Si el runtime cambia se versionan parámetros y se reevalúa.

Fuentes: [Web Crypto Workers](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/),
[restricción reportada workerd #1346](https://github.com/cloudflare/workerd/issues/1346).

## R04. Tokens, CSRF, segundo factor y límites de abuso

**Decision**: Verificación y recuperación usan tokens opacos de 32 bytes criptográficos,
base64url, distintos por propósito, válidos exactamente 86400 segundos (24 h) desde emisión;
solo se acepta `now < expiresAt`. D1 conserva SHA-256, nunca el token plano. Reenvío invalida
los anteriores del mismo propósito. Enlaces con fragmento (`/verificar#token=...` y
`/restablecer#token=...`), que React retira de la barra antes de enviar el POST. Ningún GET
consume tokens, para evitar consumo por previsualizadores de correo.

Toda petición insegura exige Origin exacto de `APP_ORIGIN`, tipo JSON salvo carga multipart;
las privadas además `X-CSRF-Token` calculado con HMAC sobre `sid` y secreto separado.
`GET /auth/session` devuelve el valor CSRF al mismo origen. Sin credenciales CORS ni secretos
en URLs de API. `Cache-Control: no-store` para identidad y recursos privados.

ADMIN completa contraseña y TOTP antes de recibir sesión administrativa: RFC 6238 SHA-1,
6 dígitos, paso 30 s, ventana ±1; contador usado no puede repetirse. Challenge de 5 min,
5 intentos; secreto cifrado AES-GCM por clave de Worker. Alta ADMIN y enrolamiento TOTP son
procedimientos locales controlados, sin endpoint de asignación pública ni semillas con claves.

Rate limiting persistente en D1 con ventanas atómicas, claves HMAC de IP/email: login
10 intentos/15 min por cuenta normalizada y 50/15 min por IP; registro 10/h/IP; reenvío y
recuperación 3/h/correo y 20/h/IP; cargas 30/h/cuenta. Responder 429 y Retry-After. Registrar
solo hashes de claves de abuso, sin correo/token en logs. Ventanas vencidas pueden reutilizarse;
no se inventa retención automática de evidencias o auditoría.

**Rationale**: Tokens específicos previenen intercambios de propósito; cookie y controles de
origen evitan exposición al código cliente y peticiones cruzadas. TOTP cumple la constitución.

**Alternatives considered**: Token plano en D1, JWT en localStorage, rol autodeclarado,
verificación consumida por GET y límites solo en memoria se descartan por sus garantías insuficientes.

## R05. Imágenes R2 y coordinación con D1

**Decision**: JPG/JPEG, PNG y WebP; máximo decimal de 5000000 bytes por archivo (5 MB),
4 imágenes por publicación y una foto de perfil. Productos: 1 a 4; servicios: 0 a 4.
Una petición carga una imagen; tamaño total del multipart limitado a 5100000 bytes.
Conteo real, MIME, firma y estructura básica de imagen deben coincidir; extensiones por sí
solas no validan contenido. SVG, GIF y otros formatos se rechazan. No se acumulan 4 buffers.

Bucket R2 privado; objetos con identificadores aleatorios, sin nombre original en la clave.
Flujo STAGED -> CLAIMED: validar, put R2 y registrar metadatos; vincular en operación D1
que valida dueño/contexto/cupos. El vínculo `claimed_entity_id` es inmutable: un objeto reclamado no se reutiliza en otra
entidad o contexto. Abandonar una carga STAGED pasa a ABANDONED y quita preview, sin borrar
físicamente objeto ni metadatos; CLAIMED y ABANDONED no vuelven a STAGED.
Las fotos y anuncios vigentes se entregan a través de `/api/v1/media/:id` con comprobación
del vínculo; staged solo tiene preview del dueño autenticado. Se sirven con MIME correcto,
`nosniff` y no-store para preservar cambios de visibilidad. No se habilita bucket público.

**Rationale**: D1 y R2 no comparten transacción. Fallar al guardar metadatos no debe publicar
un objeto huérfano. Compensación registra fallo para revisión; no se programa borrado masivo
hasta aprobar retención. La API de R2 no inspecciona que su contentType describa una imagen real.

**Alternatives considered**: Subida directa con URL presignada omite validación previa en este
corte; enlaces r2.dev públicos y multipart de cuatro imágenes complican seguridad/memoria.

Fuentes: [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/),
[límites Workers](https://developers.cloudflare.com/workers/platform/limits/).

## R06. D1, SQL y concurrencia

**Decision**: SQL preparado, claves TEXT, céntimos INTEGER y timestamps Unix UTC segundos.
Foreign keys, CHECK, UNIQUE, índices y triggers protegen invariantes. D1 `batch()` se usa para
operaciones multi-sentencia; no `BEGIN` ni transacciones interactivas. Un resultado de cero filas
no provoca rollback: las guardas deben condicionar todos los efectos o producir error SQL.
Perfil y publicaciones usan CAS por versión. Tokens se consumen con UPDATE condicionado
`RETURNING` y una unidad atómica que liga el consumo a su efecto, no SELECT seguido de UPDATE.

Las futuras reservas usarán exclusión por tutor y rangos semiabiertos [inicio, fin), con
triggers en INSERT/UPDATE confirmados. Registrar pago real es durable antes de intentar
asignar una franja; conflicto posterior no revierte el pago. No se habilitan esos casos de
uso en Slice 1; el esquema deja sus restricciones preparadas y documentadas.

**Rationale**: Compartir base no vuelve atómicos varios viajes de red. El esquema debe impedir
solapamientos incluso desde diferentes publicaciones del mismo tutor.

**Alternatives considered**: PostgreSQL EXCLUDE, locks de memoria y batch sin comprobar
precondiciones no ofrecen las garantías requeridas en D1.

Fuentes: [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/),
[SQL admitido](https://developers.cloudflare.com/d1/sql-api/sql-statements/),
[actualizaciones condicionales](https://developers.cloudflare.com/d1/best-practices/query-d1/),
[reintentos](https://developers.cloudflare.com/d1/best-practices/retry-queries/).

## R07. Catálogo, búsqueda y reputación

**Decision**: SQL parametrizado con texto de búsqueda normalizado (Unicode NFD, sin marcas,
minúsculas); todos los términos deben coincidir en título o descripción. Coincidencia literal mediante `instr(search_text, término)>0`, sin operadores SQL del usuario. Paginación page/pageSize (20 por defecto, máximo 50), orden createdAt DESC,
id DESC. Consulta por intersección; precio en céntimos, cotización NULL, límites inclusivos.
No hay modalidad de producto; filtrar modalidad lo excluye. BOTH satisface presencial/virtual.
Facultad se deriva de la escuela actual del oferente, no de un campo libre de publicación.

Reputación se obtiene por contrato público de trust, con proyección/consulta agregada de
valoraciones válidas. Ausencia devuelve average=null, count=0. Los fixtures de prueba pueden
simular resúmenes; producción no recibe estrellas semilla. No se crean valoraciones en este slice.

**Rationale**: Permite cumplir los filtros sin desarrollar los flujos de M06. El coste de la búsqueda literal
se mide con datos reales; no se afirma capacidad antes de medir.

**Alternatives considered**: FTS o motor externo se posponen hasta demostrar necesidad;
valoración cero y precio de cotización cero distorsionan los resultados.

## R08. Directorio UNSCH y semillas

**Decision**: Sembrar las 7 categorías solicitadas y 9 facultades del directorio institucional,
además de sus 28 escuelas para habilitar edición de perfil y filtro consistente. Identificadores
estables y nombres legibles, sin vincularse a matrícula ni a padrones de estudiantes.

**Rationale**: El directorio oficial enumera nueve facultades y sus escuelas. El mapeo evita
combinaciones imposibles de escuela y facultad. Consulta realizada el 2026-12-06; el equipo
revisará cambios institucionales antes de actualizar semillas en producción.

**Alternatives considered**: Inventar una décima facultad o permitir facultad independiente
del directorio se descarta. No se usa un estatuto antiguo como única fuente actual.

Fuente: [Directorio oficial de facultades y escuelas UNSCH](https://enlinea.unsch.edu.pe/index.php/facultades/).

## R09. Parámetros pendientes fuera del corte

**Decision**: Están resueltos los límites de imágenes y duración de enlaces pedidos, junto con
contraseñas, sesión, CSRF, segundo factor, correo y abuso necesarios para diseñar M01/M02.
Retención/eliminación, reservas temporales, cancelaciones, penalizaciones y reembolsos siguen
fuera del corte: no hay automatización de dichas políticas. La entrega del comando es diseño,
no código fuente, migración aplicada ni funcionalidad operativa.

**Rationale**: No bloquear el diseño con políticas ajenas ni presentar valores nuevos como aprobados
por la propuesta. Los límites concretos suministrados ahora prevalecen sobre la condición pendiente
anterior en `spec.md`; la especificación conserva su historial sin reescritura de alcance.

**Alternatives considered**: Implementar automáticamente todo el backend en este comando
contradice el final de fase de la skill; se prepara para `$speckit-tasks` y `$speckit-implement`.

## Ajuste de implementación

GET `/api/v1/catalog` es canónico y usa caché pública versionada por D1.
GET `/api/v1/listings` permanece como alias no-store. La migración 0002 incrementa
la revisión en el mismo commit de los cambios de catálogo/perfil/habilitación/directorio/reputación.
TTL interno 60 s; navegador revalida con max-age=0,must-revalidate. Rutas privadas y medios no-store.

## Resoluciones verificadas durante implementación

Vitest 4.1.12 sustituye 4.1.0 con correcciones compatibles. Se usa
`@cloudflare/vitest-plugin` 1.10.3 y su API `cloudflareTest`, compatible con Vitest 4.1+,
en lugar de la antigua configuración de pool. La integración corre en Workers locales
con D1/R2 reales de Miniflare. El plugin aísla archivos; se reconstruye explícitamente
el esquema sintético entre casos para que no compartan registros. No se cargan secretos
locales en ese entorno de pruebas. jsonschema se agrupa mediante deps.optimizer.ssr
para validar DTO HTTP sin depender de resolución CommonJS dentro del Worker.

La configuración y versiones completas están fijadas en package-lock.json.
Fuentes: [integración Workers](https://developers.cloudflare.com/workers/testing/vitest-integration/write-your-first-test/),
[aislamiento/resolución de módulos](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/),
[PRAGMAs D1](https://developers.cloudflare.com/d1/sql-api/sql-statements/).

Los errores de dominio no contienen códigos HTTP; el borde los traduce. Actor es un
contrato del núcleo compartido. Auditoría es propiedad de administration y se inyecta
para participar en unidades de trabajo D1. Las páginas de catálogo hidratan imágenes y
perfiles por lotes, sin una consulta de imágenes por resultado.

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
