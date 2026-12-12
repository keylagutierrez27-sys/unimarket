# UniMarket — UNSCH

Monorepo TypeScript: React/Vite/Tailwind v4 en `apps/web`, API Hono en Cloudflare Workers
en `apps/api`, contratos HTTP en `packages/contracts`. D1 y R2 son los únicos almacenes.
RF-01 a RF-13 implementados en API y SPA: catálogo público, detalle/oferente, registro,
verificación, login/recuperación, perfil y gestión de productos/servicios.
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

`MAIL_MODE=test` con `APP_ENV=development` o `test` devuelve el `verificationToken`
al registrar o reenviar verificación y `resetToken` al solicitar recuperación. El frontend
conserva esos tokens solo en memoria: tras registrar, pulsa **Verificar correo ahora (Modo Prueba)**
para activar la cuenta en esa misma pantalla. Si intentas ingresar con contraseña válida y correo
pendiente, el login ofrece ese mismo botón con un token nuevo; tras verificar, pulsa **Ingresar**.
No se crea sesión antes de confirmar el token. También puedes abrir
`/verificar` y reenviar para una cuenta pendiente. Recuperación ofrece **Restablecer ahora
(Modo Prueba)**. Recargar pierde el atajo en memoria; se puede volver a solicitar con los
límites de abuso habituales. Los tokens siguen siendo de un uso y válidos por 24 horas.

No se envían correos reales en este modo; el outbox permanece cifrado y no se imprimen
claves/tokens en logs. Este atajo omite la prueba real de control del correo y es exclusivo
de desarrollo/pruebas. `MAIL_MODE=resend` nunca devuelve tokens; staging/producción rechazan
`MAIL_MODE=test`. Para correo real, configurar Resend, remitente verificado y secreto
`RESEND_API_KEY`. ADMIN local: [herramientas](apps/api/scripts/README.md).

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
  `/api/v1/listings` es alias no-store. Perfil público y detalle son allowlist, sin email completo.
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

Para staging/producción se deben provisionar recursos, completar APP_ORIGIN/MAIL_FROM,
database_id y secretos por entorno; DEV_ALLOW_ANY_EMAIL se rechaza fuera de desarrollo/tests.
No se ha desplegado ni medido capacidad, costos o disponibilidad de producción.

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
