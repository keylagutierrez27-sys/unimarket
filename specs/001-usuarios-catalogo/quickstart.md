# Quickstart de validación — Slice 1

Este archivo es una guía para la implementación posterior. Los comandos descritos deben
quedar disponibles al crear el monorepo; todavía no existe aplicación ejecutable y no se
presentan como ejecutados. Contratos: [HTTP](contracts/openapi.json),
[users](contracts/users.md), [catalog](contracts/catalog.md), [modelo](data-model.md).

## Prerrequisitos

Node 24.x compatible con versiones bloqueadas de Vite y Wrangler, npm, navegador moderno
y cuenta Cloudflare con permisos para D1, R2 y Worker de staging. Para correo real: Resend
con remitente validado; local usa adaptador de correo de prueba en proceso que captura
enlaces para tests, sin escribir tokens/contraseñas en logs del servidor. Provisión de ADMIN
con segundo factor se realiza mediante herramienta local controlada, sin contraseña seed.

La implementación debe crear scripts raíz: dev:web, dev:api, build, typecheck,
test:unit, test:integration, test:contracts y test:e2e. `typecheck` ejecuta
`tsc --noEmit` en web (app y config), api y contracts, con strict y sin ocultar exclusiones.

## Configuración prevista

| Variable / binding | Valor o responsabilidad |
| --- | --- |
| DB | binding D1; local separado de staging/producción |
| MEDIA | binding R2 privado; no habilitar r2.dev |
| ASSETS | directorio compilado apps/web/dist servido por Worker |
| APP_ENV | development, test, staging o production |
| APP_ORIGIN | origen exacto permitido, p. ej. http://localhost:5173 local |
| DEV_ALLOW_ANY_EMAIL | false por defecto; true solo development/test |
| JWT_ISSUER / JWT_AUDIENCE | identificadores estables por entorno, validados exactamente |
| JWT_PRIVATE_JWK / JWT_PUBLIC_JWKS / JWT_ACTIVE_KID | secretos de firma ES256 y claves públicas con rotación |
| PASSWORD_PEPPER / PASSWORD_PEPPER_VERSION | secreto separado de D1 y versión |
| CSRF_SECRET | secreto HMAC de CSRF separado del pepper |
| AUTH_DATA_KEY / AUTH_DATA_KEY_VERSION | clave AES-GCM para MFA y payload sensible outbox |
| ABUSE_KEY_SECRET | HMAC de claves de limitación, no direcciones IP en claro |
| RESEND_API_KEY / MAIL_FROM | secreto y remitente verificado, nunca variables VITE_* |
| MAIL_MODE | test en local, resend en staging/producción |

Valores no secretos en configuración Wrangler; secretos locales en `.dev.vars` ignorado;
secretos remotos mediante Wrangler secrets. Nunca usar producción para pruebas ni copiar
usuarios reales al fixture. Las constantes aprobadas de 5 MB/4 imágenes/1 foto y TTL24h se
validan en configuración y contratos; no pueden ampliarse desde el cliente.

## Instalación y arranque futuros

Desde la raíz del repositorio, una vez implementados los scripts:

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
D1 local, pruebas válidas y compilación sin desplegar. La migración operacional provendrá
del contrato `contracts/0001_initial.sql` y residirá en `apps/api/migrations/0001_initial.sql`.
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

La implementación debe ejecutar migraciones en D1 local y staging; `foreign_key_check`
sin filas y `integrity_check` igual a ok. Validar conteos seed y consultas parametrizadas.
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

La tarea de código solo termina con typecheck y pruebas aplicables satisfactorias; esta
entrega de diseño solo acredita las validaciones documentales/SQL expresamente informadas.
