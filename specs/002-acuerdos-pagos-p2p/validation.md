# Validación del corte backend — Slice 2

Fecha de cierre: 2026-12-07. Alcance autorizado: base compartida de API, migración
0006 y backend US1–US7. El Slice 2 completo todavía requiere frontend y E2E.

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

## Pendientes fuera de este corte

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
