# UniMarket — UNSCH

**Informe final oficial:** [UNIMARKET-Propuesta-V.5.0](docs/UNIMARKET-Propuesta-V.5.0.md).
Incluye los dieciséis criterios, arquitectura, esquema, evidencia de pruebas y pendientes reales.

Monorepo TypeScript: React/Vite/Tailwind v4 en `apps/web`, API Hono en Cloudflare Workers
en `apps/api`, contratos HTTP en `packages/contracts`. D1 conserva datos y el almacenamiento
ligero; R2 es opcional para archivos.
Identidad y catálogo implementados en API y SPA: consulta pública, detalle/oferente, registro
institucional directo, login/recuperación, perfil y productos/servicios. La verificación por
correo inicial fue sustituida por activación directa; ver diferencias de alcance en el informe final.
La evaluación humana de SC-006/SC-007 con 10 participantes queda pendiente.

Slice 2: backend M04/M05 implementado (31 operaciones HTTP), acuerdos versionados,
pagos P2P manuales, pruebas privadas en R2, entrega, cancelaciones y devoluciones.
La migración `0006_slice2_operations.sql` está disponible y aplicada en D1 local.
Frontend Slice 2: solicitudes, acuerdos versionados, medios de cobro privados, reportes,
entrega, cancelaciones/reembolsos y bandeja en `/operaciones`.
[Validación y alcance](specs/002-acuerdos-pagos-p2p/validation.md).

## Ejecutar en local

Requiere Node 24 y npm. Desde la raíz:

```powershell
npm ci
npm exec --workspace apps/api -- tsx scripts/setup-local.ts
npm run build
npm run db:migrate --workspace apps/api
```

El script de claves se ejecuta desde el workspace API y crea `.dev.vars`, ignorado por Git;
no imprime secretos ni reemplaza un archivo existente. Si se invoca npm desde otra carpeta,
entrar primero en `apps/api` antes de `npm exec tsx scripts/setup-local.ts`.

Abrir dos terminales y ejecutar `npm run dev:api` y `npm run dev:web`. Vite sirve
`http://localhost:5173` y reenvía `/api` a Wrangler, puerto 8787.

El registro exige siempre el dominio exacto `@unsch.edu.pe`, incluso si se configura
`DEV_ALLOW_ANY_EMAIL=true`. Las cuentas STUDENT nuevas se crean activas con `verified_at`
(fecha de activación del esquema existente), sin token ni correo de verificación.
Tras registrarte, pulsa **Iniciar sesión**. No se crea sesión hasta introducir las credenciales.
Esta activación valida el formato del correo institucional; no demuestra titularidad del buzón.
La migración `0011_direct_institutional_registration.sql` activa las cuentas institucionales
STUDENT habilitadas que estaban pendientes; no reactiva cuentas suspendidas ni cambia roles.
Los endpoints antiguos de verificación permanecen para compatibilidad, sin participar en el alta.

La recuperación de contraseña y las notificaciones siguen usando la cola cifrada
`notifications_email_tasks`. Para enviar correos configura `MAIL_MODE=brevo`, `BREVO_API_KEY`
y `MAIL_FROM` verificado en `apps/api/.dev.vars`, o `MAIL_MODE=resend` con `RESEND_API_KEY`.
`APP_BASE_URL` indica el origen público de la SPA. Reinicia `dev:api` tras modificar variables.
La falta de claves de correo no bloquea el registro/login: los envíos que las requieran fallan
y permanecen registrados para reintento. En producción configura el proveedor para que
recuperación y notificaciones lleguen a los usuarios. `MAIL_MODE=test` sigue siendo solo para
pruebas/desarrollo; los tests automatizados no envían correos reales.
ADMIN local: [herramientas](apps/api/scripts/README.md).

El catálogo inicial vacío es esperado: las semillas solo contienen directorios. E2E crea
cuentas/publicaciones sintéticas en una persistencia separada. El Slice 2 está especificado
en [acuerdos y pagos P2P](specs/002-acuerdos-pagos-p2p/spec.md) e implementado en API y SPA.

## Verificación

```powershell
npm run typecheck
npm test
npm run test:unit
npm run test:integration
npm run test:contracts
npm run build
npm exec playwright -- install chromium
npm run test:e2e
```

`typecheck` ejecuta `tsc --noEmit` en API, web (app/config/tests), contratos y tooling.
`npm test` ejecuta reglas/arquitectura, endpoints D1/R2/Web Crypto/Cache API en Workers
y pruebas de interfaz con Vitest/JSDOM. Playwright recorre los tres slices (US1–US8 del Slice 3) en Chromium de
escritorio y móvil, con API real local, puertos 8789/5189 y persistencia separada
`apps/api/.wrangler/e2e`. Requiere `.dev.vars` y el build previos; aplica migraciones
automáticamente. Lee correo sintético cifrado desde el fixture local, sin envío real.
Cada caso D1 reconstruye solo su binding sintético; no toca persistencia local del desarrollador.
`build` compila web y ejecuta Wrangler **dry-run**, sin publicar en Cloudflare.

## Backend

- `/api/v1/catalog`: catálogo público con búsqueda/filtros y caché por revisión D1;
  `/api/v1/listings` comparte la caché pública como alias. Perfil público y detalle son allowlist, sin email completo.
- `/api/v1/auth/*`: alta institucional, tokens opacos 24 h, JWT ES256 en cookie HttpOnly,
  cierre revocable, recuperación y segundo factor ADMIN.
- `/api/v1/me` y `/api/v1/me/listings`: perfil y ofertas propias con guardas CAS, propiedad
  y sesiones actuales. Productos y servicios fijos o por cotización.
- `/api/v1/me/media`: imágenes JPG/JFIF/PNG/WebP privadas hasta vincular, 5 MB decimales,
  una foto por perfil y hasta cuatro imágenes de publicación. R2 nunca es público.

SQL inicial de los ocho módulos en `apps/api/migrations/0001_initial.sql`; migraciones
aditivas preparan revisión de caché, guardas MFA/sesión, vista pública y elegibilidad.
Los slices 2 y 3 incorporan acuerdos, pagos P2P externos, reservas, reputación, incidentes,
notificaciones y administración. No hay chat interno, IA ni pasarela bancaria.

El Worker predeterminado está desplegado en https://unimarket.unimarket-unsch.workers.dev.
Cada entorno requiere recursos, orígenes y secretos propios; DEV_ALLOW_ANY_EMAIL se rechaza
fuera de desarrollo/tests. Se midió carga de lectura productiva de 2000 VUs; no hay medición
mensual de disponibilidad ni costo real certificado. Ver el informe final y las evidencias k6.

Diseño, contratos y tareas: [Slice 1](specs/001-usuarios-catalogo/plan.md).
Resultados reproducibles: [validación](specs/001-usuarios-catalogo/validation.md).

### Slice 3: tutorías, confianza y gestión

El backend incorpora 48 operaciones de tutorías, reseñas/incidentes, notificaciones y administración. La migración `0007_slice3_tutoring_trust_admin.sql` ya fue aplicada en la base local de esta sesión. En una copia nueva, ejecutar desde la raíz:

```powershell
npm install
npm run db:migrate --workspace apps/api
npm run typecheck
npm test
npm run build
```

Para desarrollo, usar dos terminales: `npm run dev:api` y `npm run dev:web` (configuración y secretos locales descritos arriba). MAIL_MODE=test simula la entrega y registra simulated_at sin contactar al proveedor. El backend de administración exige una sesión ADMIN con MFA; los comprobantes/evidencias se descargan por endpoints autenticados, nunca por URL pública de R2. Excel genera archivos .xlsx reales con un máximo agregado de 5000 filas/100000 celdas, incluido resumen y criterios.

La SPA incorpora `/tutorias` (catálogo y detalle), `/mis-tutorias` (especialización y horarios),
`/tutorias/reservas` (reservas y reprogramaciones), `/incidentes`, `/notificaciones` y
`/administracion` (moderación, usuarios, incidentes, categorías, auditoría, reportes y correo).
Las reservas parten de un acuerdo aceptado; el acceso a la sesión se consulta explícitamente
tras confirmar el pago. Se admiten como máximo dos reprogramaciones con consentimiento y
solicitud al menos 12 h antes. Reseñas y reputación se muestran en acuerdos completados y
perfiles públicos. Las evidencias de incidentes admiten hasta cinco archivos privados de
5 MB; el administrador necesita asignación al caso para verlos.

Para E2E: `python -m pip install openpyxl==3.1.5`, `npm exec playwright -- install chromium`
y `npm run test:e2e`. Python se usa solo para verificar el Excel descargado, fuera del runtime.
La suite reinicia únicamente los contadores de abuso de su D1 aislado al empezar cada caso;
los límites siguen activos dentro del caso. Las evaluaciones humanas T103 (Slice 1), T120
(Slice 2) y T162 (Slice 3) siguen pendientes.

Detalles, resultados y límites de validación: [validation.md](specs/003-tutorias-confianza-gestion/validation.md). Para comprobar un archivo con tooling independiente: `python scripts/verify-xlsx.py reporte.xlsx` (requiere openpyxl 3.1.5).

## Preparación del despliegue y sustentación

Antes del despliegue, confirma el identificador de D1 y los orígenes HTTPS (R2 es opcional)
por entorno en `apps/api/wrangler.toml`. La URL publicada usa el Worker predeterminado
`unimarket` (`--env=""`); `--env production` selecciona otro Worker. Configura únicamente
los secretos que falten con `wrangler secret put --env=""`: claves JWT, cifrado,
CSRF, credenciales de seguridad y proveedor de correo descritas en `.dev.vars.example`.
Nunca copies `.dev.vars` al repositorio. Valida y migra el entorno de destino antes de desplegar:

```powershell
npm ci
npm run typecheck
npm test
npm run build
# Ejecutar desde apps/api con el entorno y la cuenta Cloudflare preparados:
npx wrangler d1 migrations list DB --remote --env=""
npx wrangler d1 migrations apply DB --remote --env=""
npx wrangler deploy --env=""
```

El workflow [CI](.github/workflows/ci.yml) ejecuta instalación, tipos, Vitest y build en push/PR
a `main`; el build solo hace dry run del Worker y no despliega automáticamente.
La guía [k6](tests/load/README.md) incluye un perfil mixto 90 % lectura pública / 10 % sesión,
calentamiento de 20 VUs y rampas para 2000, 5000 y 10000 VUs.
La [campaña real del Criterio 13](docs/k6-results/README.md) acredita **2000 VUs durante dos minutos**,
p95 global **411,91 ms**, **0 % de fallos** y todos los thresholds en verde. Los intentos de 5000 y
10000 quedaron bloqueados por **HTTP 429 / Cloudflare Error 1027 (cuota diaria de Workers Free)**;
el criterio completo sigue pendiente. El perfil `budget-v3` prepara la repetición con 15 s de meseta,
mezcla 95/5 y máximo de 52.622 peticiones entre ambos escenarios. La última precomprobación
sigue recibiendo 429; no se lanzó carga nueva. La producción permanece afectada hasta disponer de cuota.
Las evidencias históricas y las repeticiones, incluidos fallos y abortos, se conservan en JSON/Markdown.
Las evaluaciones humanas siguen pendientes. La caché pública usa memoria de 20 s, Edge TTL de 120 s
y política HTTP 30/120/SWR 300; invalida localmente tras mutaciones y consulta revisión D1 como
máximo cada 20 s entre isolates. No almacena sesiones ni información privada.

## Despliegue sin bucket R2

`apps/api/wrangler.toml` no exige ningún binding `MEDIA`/`r2_buckets`. Los valores de
producción son `APP_ENV=production` y `JWT_ISSUER=unimarket-prod`; el script `dev` de la API
fuerza `APP_ENV=development` para trabajar localmente. El binding D1 existente se conserva.
El frontend compilado se sirve mediante `ASSETS` desde `apps/web/dist`.

Sin `MEDIA`, imágenes y archivos se guardan de forma duradera en D1, usando las tablas de
`0012_optional_r2_fallback.sql` y bloques BLOB de 256 KiB (máximo 5 MB por archivo).
Las mismas validaciones y controles de propietario/participante/ADMIN siguen aplicándose.
No se publican comprobantes como Data URL o enlaces externos: se descargan mediante los
endpoints autenticados existentes. Este fallback consume almacenamiento y consultas D1;
R2 sigue siendo la opción para grandes volúmenes de archivos.

```powershell
# Desde la raíz: preparar el esquema local y recompilar los assets.
npm run db:migrate --workspace apps/api
npm run build --workspace apps/web
# Desde apps/api, con la cuenta Cloudflare preparada, antes de desplegar:
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

Para `--env production`, añade ese flag tanto a la migración remota como al despliegue.
Las migraciones locales no cambian la base remota. No se ha ejecutado despliegue ni
migración remota como parte de este ajuste. Las credenciales de seguridad se mantienen
en secretos de Wrangler; `.dev.vars` solo configura desarrollo local.

`APP_ORIGIN=auto` toma el origen real de la petición en el Worker (sin confiar en el header
`Origin` o `X-Forwarded-Host`). Así funciona al servir la app en su URL HTTPS de Workers/Pages.
`APP_ALLOWED_ORIGINS` añade orígenes exactos separados por comas, por ejemplo:

```toml
APP_ORIGIN = "auto"
APP_ALLOWED_ORIGINS = "http://localhost:5173,https://mi-proyecto.pages.dev"
```

Se permite localhost y el origen HTTPS propio del Worker/Pages. No se autoriza cualquier
proyecto ajeno por terminar en `.workers.dev` o `.pages.dev`. Los preflight CORS de los
orígenes admitidos están soportados; los controles de sesión, CSRF y MFA permanecen.
Si Pages está separado del Worker, usa un proxy `/api` en ese mismo origen para conservar
el flujo de cookies de la SPA. Configura `APP_BASE_URL` con el origen público canónico
para enlaces de correo y reintentos programados; las notificaciones nuevas también
conservan la URL de la app dentro del sobre cifrado.

Puedes reactivar R2 añadiendo un bloque `[[r2_buckets]]` con `binding="MEDIA"` y el bucket
real en el entorno elegido. Los archivos guardados en D1 seguirán siendo legibles.
Los bytes que existieran únicamente en un bucket antiguo no se copian automáticamente a
D1 al retirar el binding; para conservarlos hay que mantener acceso a R2 o migrarlos.

### API 503 por secretos ausentes

Que ASSETS sirva la interfaz no implica que los secretos de la API estén configurados.
El Worker usa ES256: `JWT_SECRET` aislado no sustituye `JWT_PRIVATE_JWK` y `JWT_PUBLIC_JWKS`.
También requiere `PASSWORD_PEPPER`, `AUTH_DATA_KEY`, `CSRF_SECRET` y `ABUSE_KEY_SECRET`.
`apps/api/.dev.vars` solo afecta desarrollo local y nunca se publica automáticamente.
Para una recuperación autorizada del Worker predeterminado existente, consulta
[la herramienta de provisión remota](apps/api/scripts/README.md#recuperación-de-secretos-del-worker-remoto).
Conserva las claves existentes cuando haya cuentas o contenido cifrado.
El frontend utiliza `/api/v1` relativo al origen actual: no requiere `VITE_API_BASE_URL`
para servir API y SPA desde el mismo Worker.
