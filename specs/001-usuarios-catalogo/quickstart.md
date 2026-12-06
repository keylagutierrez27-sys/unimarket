# Quickstart de validación — Slice 1

API y SPA funcionales de US1–US6. La evidencia de comandos ejecutados está en
[validation.md](validation.md). La evaluación con 10 participantes permanece pendiente.
Contratos: [HTTP](contracts/openapi.json), [users](contracts/users.md),
[catalog](contracts/catalog.md), [modelo](data-model.md).

## Prerrequisitos

Node 24.x compatible con versiones bloqueadas de Vite y Wrangler, npm, navegador moderno
para ejecutar en local (sin cuenta Cloudflare). Staging requiere cuenta y recursos
D1/R2/Worker provisionados. Para correo real: Resend
con remitente validado; local usa adaptador de correo de prueba en proceso que captura
enlaces para tests, sin escribir tokens/contraseñas en logs del servidor. Provisión de ADMIN
con segundo factor se realiza mediante herramienta local controlada, sin contraseña seed.

Scripts raíz disponibles: dev:web, dev:api, build, typecheck,
test:unit, test:integration, test:contracts y test:e2e. `typecheck` ejecuta
`tsc --noEmit` en web (app y config), api y contracts, con strict y sin ocultar exclusiones.

## Configuración

| Variable / binding                                 | Valor o responsabilidad                                     |
| -------------------------------------------------- | ----------------------------------------------------------- |
| DB                                                 | binding D1; local separado de staging/producción            |
| MEDIA                                              | binding R2 privado; no habilitar r2.dev                     |
| ASSETS                                             | directorio compilado apps/web/dist servido por Worker       |
| APP_ENV                                            | development, test, staging o production                     |
| APP_ORIGIN                                         | origen exacto permitido, p. ej. http://localhost:5173 local |
| DEV_ALLOW_ANY_EMAIL                                | false por defecto; true solo development/test               |
| JWT_ISSUER / JWT_AUDIENCE                          | identificadores estables por entorno, validados exactamente |
| JWT_PRIVATE_JWK / JWT_PUBLIC_JWKS / JWT_ACTIVE_KID | secretos de firma ES256 y claves públicas con rotación      |
| PASSWORD_PEPPER / PASSWORD_PEPPER_VERSION          | secreto separado de D1 y versión                            |
| CSRF_SECRET                                        | secreto HMAC de CSRF separado del pepper                    |
| AUTH_DATA_KEY / AUTH_DATA_KEY_VERSION              | clave AES-GCM para MFA y payload sensible outbox            |
| ABUSE_KEY_SECRET                                   | HMAC de claves de limitación, no direcciones IP en claro    |
| RESEND_API_KEY / MAIL_FROM                         | secreto y remitente verificado, nunca variables VITE_*      |
| MAIL_MODE                                          | test en local, resend en staging/producción                 |

Valores no secretos en configuración Wrangler; secretos locales en `.dev.vars` ignorado;
secretos remotos mediante Wrangler secrets. Nunca usar producción para pruebas ni copiar
usuarios reales al fixture. Las constantes aprobadas de 5 MB/4 imágenes/1 foto y TTL24h se
validan en configuración y contratos; no pueden ampliarse desde el cliente.

## Instalación y arranque local

Desde la raíz del repositorio, después de `npm ci` generar secretos locales con
`npm exec --workspace apps/api -- tsx scripts/setup-local.ts` (no reemplaza .dev.vars).
Los scripts siguientes están disponibles:

```powershell
npm ci
npm run typecheck
npm run test:unit
npm exec --workspace apps/api -- wrangler d1 migrations apply DB --local
npm run test:integration
npm run test:contracts
npm run build
```

Resultado: instalación reproducible, cero errores de tipos, migración inicial aplicada a
D1 local, pruebas válidas y compilación sin desplegar. La migración operacional es copia
del contrato `contracts/0001_initial.sql` en `apps/api/migrations/0001_initial.sql`.
No ejecutar las dos copias contra la misma DB: es una única migración versionada.

En dos terminales independientes:

```powershell
npm run dev:api
```

```powershell
npm run dev:web
```

Resultado: Wrangler local 8787 y Vite 5173 con proxy `/api`; recargar una ruta pública funciona.
La API inexistente `/api/v1/desconocido` devuelve error JSON 404 y nunca index.html.

```powershell
npm run test:e2e
```

Primera vez: `npm exec playwright -- install chromium`. Playwright inicia API y Vite
en 8789/5189, aplica las migraciones a `apps/api/.wrangler/e2e` y crea datos sintéticos.
No reutiliza servidores ni modifica la base de desarrollo `.wrangler/state`.
Las seis historias se ejecutan en escritorio y móvil; las claves locales solo se leen
en el proceso de prueba para recuperar correo cifrado sin endpoint público.

Para el uso manual, `MAIL_MODE=test` no entrega correos. Configurar Resend y remitente
verificado en local si se necesita recibir enlaces reales de verificación/recuperación.
El catálogo inicial no tiene publicaciones; las semillas son solo directorios.

## Escenarios reproducibles

1. **Directorio y catálogo público (US1)**: verificar 7 categorías, 9 facultades y 28 escuelas;
   sin cookie consultar catálogo, detalle y oferente con fixtures de ofertas. Todos los filtros
   se combinan. Precio NULL y reputación ausente no se convierten en cero; q ignora tildes.
2. **Registro y tokens (US2)**: dominio institucional exacto, unicidad con mayúsculas/espacios
   y concurrencia; token correcto verifica una sola vez. A 86399 s desde emisión es válido,
   a 86400 s no. Probar reenviar e invalidar anterior y propósito incorrecto.
3. **Acceso y recuperación (US3)**: login STUDENT verificado, lectura privada, logout y
   reutilización del JWT anterior rechazada; recuperación revoca todas las sesiones y
   contraseña anterior. Dos usos simultáneos del mismo token no modifican dos veces.
   Probar ADMIN sin OTP, OTP válido, paso reutilizado, reto vencido y bloqueo de intentos.
4. **Perfil (US4)**: asignar escuela, derivar facultad, editar solo campos permitidos;
   sesión ajena no modifica. Confirmar que 2 ediciones con igual versión dejan un éxito y
   un conflicto, sin cambiar foto/historial del intento rechazado.
5. **Productos (US5)**: crear con una imagen, máximo cuatro, editar/pausar/reactivar/vender;
   fotos propias y categoría PRODUCT; sin imágenes no se publica; SOLD no se reactiva.
6. **Servicios (US6)**: crear cuatro clases y modalidades con precio fijo o por cotización;
   datos incompatibles se rechazan y no se crean horarios, reservas ni operaciones.
7. **Archivos (FR-029)**: JPG/PNG/WebP de 5000000 bytes o menos válidos; 5000001 rechazado;
   GIF/SVG y MIME engañoso rechazados. Quinta imagen y segundo vínculo de foto incompatibles
   no se guardan. Referencia ajena, STAGED público o contexto financiero devuelve 404.
8. **Fallos de coordinación**: simular R2 put fallido y D1 fallido tras put; ningún objeto
   queda público sin vínculo. Fallo Resend deja tarea reintentable, no otra cuenta. CAS con
   cero filas no deja cambios de medio, historial ni perfil. Recuperación del mismo token
   simultánea deja un único efecto gracias a la guarda SQL.
9. **Privacidad y seguridad**: inspeccionar respuestas públicas, cookies, logs y URLs.
   Sin email completo, secretos ni archivos privados; Origin/CSRF incorrectos rechazados,
   cuenta restringida con JWT anterior denegada. Config producción con excepción email
   activada falla al iniciar/configurar. Probar límites 429 y Retry-After.
10. **UI y usabilidad**: a 360 px y con teclado recorrer seis historias; documentar resultados
    de los 10 participantes para SC-006/007, no sustituirlos por un test unitario.

## Comprobación SQL y D1

Las migraciones se ejecutan en D1 local; staging requiere validación adicional: `foreign_key_check`
sin filas y `quick_check` igual a ok (PRAGMA admitido por D1). Validar conteos seed y consultas parametrizadas.
Las tablas futuras se prueban como restricciones de esquema: aceptación por versión,
finalización con pago/entrega y exclusión de reservas por tutor incluso entre ofertas,
incluidos intervalos adyacentes permitidos. Esto no habilita endpoints fuera de Slice 1.

D1 `batch` tiene rollback ante fallo de sentencia; una escritura de cero filas no falla.
Probar específicamente las guardas de consumo y edición contra este caso. Pruebas SQLite
pueden orientar pero no sustituyen ejecución sobre D1/Workers.

## Puertas previas a producción

Verificar KDF y consumo de CPU en runtime Workers con parámetros R03; límites de secretos,
R2 y D1, correo y dominio reales. Carga con entorno, dataset, concurrencia, duración,
percentiles y tasa de errores; comparar contra metas sin declarar cumplimiento anticipado.
Medir costo con servicios/dominio/impuestos. Verificar que ningún endpoint privado se cachea.
No desplegar desde esta guía como consecuencia automática del comando de planificación.

La tarea de código exige typecheck y pruebas aplicables satisfactorias. Consultar
validation.md para resultados de ejecución y el pendiente humano T103.

## Ajuste de implementación

GET `/api/v1/catalog` es canónico y usa caché pública versionada por D1.
GET `/api/v1/listings` permanece como alias no-store. La migración 0002 incrementa
la revisión en el mismo commit de los cambios de catálogo/perfil/habilitación/directorio/reputación.
TTL interno 60 s; navegador revalida con max-age=0,must-revalidate. Rutas privadas y medios no-store.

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
