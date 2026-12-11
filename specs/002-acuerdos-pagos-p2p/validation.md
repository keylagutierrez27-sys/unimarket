# Validación de implementación — Slice 2

Registro inicial del backend: 2026-12-07. La sección de cierre frontend (2026-12-11)
actualiza el alcance y los resultados; los apartados anteriores conservan evidencia histórica.

## Implementación comprobada

- 31 parejas método/ruta Hono montadas y ejecutadas con éxito; DTO contrastados contra
  `contracts/openapi.json`, autenticación anónima rechazada en las 31 y `no-store`.
- Solicitudes estructuradas desde oferta disponible, resolución del propietario y un
  acuerdo por solicitud. No se crea una reserva ni aceptación al continuar.
- Condiciones y aceptaciones inmutables por versión, consentimiento bilateral de la
  vigente, estados separados de acuerdo/pago/entrega y cierre explícito elegible.
- Medios Yape/Plin/Transferencia con destino cifrado; instrucciones/QR únicamente para
  comprador de acuerdo ACCEPTED. Los reportes conservan snapshot cifrado del medio.
- Reporte externo, observación motivada, aclaraciones sin borrar revisiones y confirmación
  manual del receptor. SQL `RECEIVED` se presenta como `CONFIRMED`, sin cambiar vocabulario legado.
- Cancelación unilateral condicionada, propuesta MUTUAL que no congela hechos, rechazo
  o consentimiento de contraparte con snapshot vigente. Historial preservado.
- Una devolución externa total por pago, incluso si quedó REPORTED; el vendedor reporta
  y el comprador confirma REFUNDED. El estado del pago original permanece independiente.
- R2 privado, tamaño máximo 5 000 000 bytes, JPEG/JFIF (`image/pjpeg` normalizado), PNG,
  WebP y PDF; QR solo imagen. Inspección estructural de bytes con `pdf-lib@1.17.1` en
  infraestructura. No se declara antivirus ni sanitización de documentos.
- Evidencia CLAIMED solo para las partes o ADMIN con MFA y asignación justificada,
  vigente y revocable a incidente de ese acuerdo; lectura administrativa auditada.
  Preview del dueño, QR y descarga de comprobantes son operaciones distintas.
- Idempotencia con hash HMAC y referencia de resultado reautorizada; guardas de sesión,
  rol, actor, versiones y estado dentro del mismo batch D1 que negocio, historia,
  auditoría y notificaciones. Concurrencia y fallos intermedios probados en D1 real de test.

## Migración local

`apps/api/migrations/0006_slice2_operations.sql` se aplicó con
`npm run db:migrate --workspace apps/api`: 78 sentencias, resultado correcto.
La segunda ejecución confirmó **No migrations to apply**. No se tocaron recursos remotos.
Las migraciones 0001–0005 conservan su contenido.

Comprobación posterior sobre la D1 de desarrollo local:

```powershell
npm exec --workspace apps/api -- wrangler d1 execute DB --local --command 'PRAGMA foreign_key_check; PRAGMA quick_check;'
```

Resultado: `foreign_key_check` sin filas y `quick_check = ok`.
Las pruebas aisladas reconstruyen 0001–0005, insertan historia sintética y aplican 0006:
conservan identificadores/filas y derivan una revisión confirmada solo si es determinista.
Un RECEIVED ambiguo aborta todo el batch, incluidos ALTER, sin eliminar el pago.
La base limpia se reconstruye desde las seis migraciones antes de cada prueba Workers.

## Verificaciones automáticas

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | Verde: API, web app/config/tests, contratos y tooling; todos con `tsc --noEmit` |
| `npm run test:unit` | 23 pruebas API en 6 archivos y 23 pruebas web en 7 archivos, verdes |
| `npm run test:integration` | 81 pruebas Workers/D1/R2 en 22 archivos, verdes, incluidos contratos |
| `npm run test:contracts` | 6 pruebas en 3 archivos, verdes; incluye las 31 operaciones Slice 2 |
| `npm test` | 104 pruebas API (28 archivos) y 23 pruebas web (7 archivos), verdes; total 127 |
| `npm run build` | SPA y Worker en verde; API usa Wrangler `--dry-run`, sin despliegue |
| `git diff --check` | Sin errores de espacios |

El último bundle de API mide 1 871,54 KiB sin comprimir y 398,80 KiB gzip.
El build avisa de que hay varios entornos Wrangler sin selección explícita; el comando
es dry-run y termina sin publicar. Los fixtures PDF se ejecutan dentro de Workers.

Baseline anterior: 75 pruebas API y 23 web. Durante el desarrollo se observaron y
corrigieron errores por módulos aún ausentes, el import de AppError al extraer middleware
y la resolución CommonJS de pdf-lib/pako en Vitest. Las suites finales no omiten esos
archivos ni usan passWithNoTests. Las suites de Slice 1, acceso a medios, caché pública y
restricciones transaccionales de tutorías permanecen en la regresión.

## Trazabilidad y organización

| Historia | Evidencia principal bajo `apps/api/tests` |
| --- | --- |
| US1 solicitudes | `domain/operation-request.test.ts`, `integration/slice2-conflicts.test.ts`, contratos |
| US2 versiones/aceptación | `domain/slice2-rules.test.ts`, `integration/slice2-operations.test.ts`, contratos |
| US3 medios/privacidad | `integration/slice2-security.test.ts`, `slice2-operations.test.ts`, contratos |
| US4 pagos/revisión | `integration/slice2-operations.test.ts`, `slice2-conflicts.test.ts`, contratos |
| US5 entrega/cierre | `domain/slice2-rules.test.ts`, `integration/slice2-operations.test.ts`, contratos |
| US6 cancelación/devolución | `domain/agreement-cancellation.test.ts`, `slice2-rules.test.ts`, integración de operaciones/conflictos |
| US7 bandeja/historia | `integration/operation-history.test.ts`, contratos |
| Base/seguridad | `slice2-migration.test.ts`, `slice2-session.test.ts`, `slice2-unit-of-work.test.ts`, arquitectura |

Los nombres de archivos por historia del diseño se consolidaron por responsabilidad:
`agreements-service.ts`, `payments-service.ts`, `financial-media-service.ts`, repositorio
y participante D1 de cada módulo y un archivo de rutas por módulo. Los puertos del núcleo
siguen siendo TypeScript puro; SDK, SQL, cifrado y parsing de PDF están fuera del núcleo.
La suite de arquitectura recorre también los archivos nuevos y los ocho módulos.

86 tareas completadas y 35 pendientes en `tasks.md`. Las pendientes corresponden al
frontend, E2E, verificaciones mixtas y evaluación humana; los contratos y backend US1–US7
están implementados.

## Pendientes registrados al cerrar el backend (2026-12-07)

Frontend Slice 2, cliente mutante/Blob y recorridos Playwright de las siete historias:
pendientes. No se ejecutaron ni se declaran aprobadas pruebas E2E de estos flujos.
T002, T118 y T119 conservan pendiente su parte de UI/E2E; la porción API y los comandos
ya ejecutados figuran arriba. No se cambió el frontend Slice 1 ni se detuvieron servidores
del usuario.

T120 y T103 del Slice 1: evaluación real SC-006/SC-007 con diez participantes pendiente,
según la indicación expresa del usuario. Las pruebas automáticas no acreditan estas metas,
usabilidad móvil/teclado ni resultados de producción. No se habilitan operaciones M03,
chat, IA, pasarela bancaria ni administración ajena a la lectura autorizada de evidencia.

No existe `.specify/extensions.yml`; no hay hooks before/after_implement que ejecutar.

## Cierre frontend US1–US7 — 2026-12-11

Implementados React/TypeScript/Vite/Tailwind v4 y navegación privada:
`/operaciones`, `/solicitudes/:id`, `/acuerdos/:id`, `/acuerdos/:id/versiones` y
`/medios-de-cobro`. El CTA desde publicación usa retorno interno validado y diálogo
con consentimiento explícito. La bandeja conserva tipo, participación, estado y página
en query string. Versiones previas y aceptaciones se comparan sin heredar consentimiento.

Los cuatro indicadores de acuerdo, pago, entrega y reembolso son independientes. Los
medios/QR solo se consultan como comprador de ACCEPTED; el vendedor gestiona sus propios
medios. Reporte, revisión, observación, aclaración, cumplimiento/recepción, cierre,
cancelación y anulación mutua/reembolso usan las acciones autorizadas por el backend.
El reporte muestra instrucciones históricas y discrepancia de importe sin reescribirlos.

Los formularios retienen borradores en memoria ante 401/409 y reutilizan Idempotency-Key
tras fallo de red para el mismo envío. No reintentan confirmaciones automáticamente.
Campos cambiados generan otra clave; el botón queda bloqueado mientras hay envío.
Ante 409 se requiere recargar y revisar; un medio de cobro obsoleto exige seleccionarlo
de nuevo. Cambiar de cuenta o salir limpia los borradores.

EvidenceUploader acepta JPG/JFIF/PNG/WebP/PDF de hasta 5 000 000 bytes; QR solo imágenes.
PrivateEvidence descarga con sesión, muestra imágenes o descarga PDF mediante Blob,
con no-store y revocación de URL al cerrar, desmontar, vencer sesión o cambiar cuenta.
La prueba de logout comprueba explícitamente la revocación de URLs.

Suites nuevas en `apps/web/tests`: operation-client, operation-requests, agreement-versions,
payment-details, private-evidence, payment-reports, agreement-completion,
cancellations-refunds y operation-history. Los recorridos `e2e/slice2-*.spec.ts` usan dos
sesiones reales, fixtures sintéticos y Workers/D1/R2 locales; incluyen ADMIN con MFA,
asignación justificada y revocación. Hay ejecución de escritorio y 360 px, comparador
sin overflow y acceso a detalle por teclado. Son pruebas automáticas, no evaluación humana.

Durante verificación se corrigieron selectores ambiguos entre indicadores/historial,
espera del medio de cobro en el test y tipado de selectores Testing Library. Un bloqueo
SQLITE_BUSY en sembrado sintético tiene reintento acotado solo en ese fixture. La primera
regresión bajo carga agotó el timeout de 5 s de una prueba con contraseñas reales y D1;
se fijó presupuesto Workers de 15 s, sin omitir archivos ni cambiar aserciones.

Las migraciones y el backend de negocio conservan su implementación; este corte amplía
la configuración de pruebas API, no introduce migraciones nuevas ni despliegues remotos.

La ejecución completa también detectó una carrera real en el acceso: una respuesta
anónima de `/auth/session` iniciada antes del login podía llegar después y reemplazar la
sesión nueva. SessionProvider invalida esas respuestas con una revisión de autenticación;
una prueba con respuesta diferida verifica que no se pierda el login. El presupuesto de
espera de login de los fixtures es 15 s; los controles de sesión y MFA conservan sus reglas.

Resultados finales del código frontend:

| Comando | Resultado observado |
| --- | --- |
| `npm run typecheck` | Cero errores: API, web app/config/tests, contratos y tooling |
| `npm test` | 104 API en 28 archivos + 42 web en 16 archivos = 146 pruebas aprobadas |
| `npm run test:unit` | 23 API y 41 web aprobadas; la nueva prueba de carrera de sesión se añade al cierre de web (42) |
| `npm run test:integration` | 81 pruebas en 22 archivos aprobadas |
| `npm run test:contracts` | 6 pruebas en 3 archivos aprobadas |
| `npm run build` | SPA y Worker dry-run aprobados; sin desplegar |
| Playwright | 36 recorridos únicos validados en escritorio/móvil: 32 de la ejecución completa y 6 aprobados al repetir los dos archivos afectados y añadir PDF/JFIF (2 casos ya aprobados repetidos) |

La ejecución Playwright usa `playwright.config.ts`, puertos aislados 5189/8789 y
persistencia `.wrangler/e2e`. Se conserva el servidor de desarrollo del usuario.
La ejecución completa inicial fue `npm run test:e2e` (34 casos: 32 aprobados y 2 fallos
por la carrera de acceso). Después de corregir SessionProvider, se ejecutó:

```powershell
npm run test:e2e -- e2e/slice2-admin-evidence.spec.ts e2e/slice2-completion.spec.ts e2e/slice2-evidence.spec.ts
```

Resultado **6/6 aprobados**: los dos fallos móviles resueltos, los dos casos de escritorio
revalidados y dos nuevos recorridos PDF/JFIF. En total se validaron 36 casos distintos,
sin fallos pendientes. No se repitieron los demás casos que ya estaban aprobados. Se
revisaron visualmente las capturas `acuerdo-reportes.png` de escritorio y 360 px,
generadas en test-results (ignorado por Git). Comparador, indicadores, reportes y acciones
se adaptan al ancho móvil; también hay aserción automática de ancho y acceso por teclado.

**Estado de tareas:** 120 de 121 completadas; solo T120 requiere participantes reales.
El código y los comandos locales están listos. T103 humana del Slice 1 permanece pendiente.
`git diff --check` y Prettier sobre los archivos TypeScript/TSX/CSS cambiados: aprobados.
Hooks after_implement: no existe `.specify/extensions.yml`, por lo que no hay hooks que ejecutar.

La evaluación humana SC-006/SC-007 continúa pendiente: T103 del Slice 1 y T120 de Slice 2.
T103 de Slice 2 corresponde a pruebas automáticas de cancelación/reembolso y se distingue
de la tarea humana del Slice 1. Ningún test automático sustituye participantes reales.
