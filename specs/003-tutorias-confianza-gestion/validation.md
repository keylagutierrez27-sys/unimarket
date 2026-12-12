# Validación Slice 3 — backend y frontend

Alcance: base compartida, backend y frontend US1–US8. Las evaluaciones humanas permanecen pendientes. No se despliega a remoto.

## Migraciones anteriores (baseline)
- `0001_initial.sql`: `663e349c920d2d08417f4e0f6399b1c54b7f2c890bc6c59d163b2e01a2b83cfb`
- `0002_catalog_cache.sql`: `2294974c601d83b7d07da7f04dae761ff8b89869cf49b66177f4334aef14c925`
- `0003_auth_guards.sql`: `53c24013ed4b6764e104b52598aa282a63097c9dd04d25a1acd67c42cb2159a5`
- `0004_public_profiles.sql`: `40fd424fe0f262540fe34d659ec33b2949d3a5a03d8a4e19692d442107164fcc`
- `0005_listing_eligibility.sql`: `abafd2eeaf9a7c6830cb98a1cafd99160dc2cb78f83394b2492462156b53ee56`
- `0006_slice2_operations.sql`: `807f26552c87056fee22c5e8cfb2223dc685fdd2b49c27557161baa4ab6d941a`

Los resultados de Slice 2 son evidencia previa; no equivalen a validar Slice 3.

## Migración local aplicada

Fecha: 11 de diciembre de 2026 (America/Lima). `npm run db:migrate --workspace apps/api` aplicó únicamente `0007_slice3_tutoring_trust_admin.sql`: 100 sentencias, resultado OK. Se exportó antes un respaldo privado y excluido de Git en `apps/api/.wrangler/backups/pre-slice3-0007.sql`. No hubo operación remota ni borrado de datos.

| Entidad | Antes | Después |
| --- | ---: | ---: |
| users_accounts | 1 | 1 |
| catalog_listings | 2 | 2 |
| agreements_agreements | 0 | 0 |
| payments_records | 0 | 0 |
| administration_audit_entries | 9 | 9 |

`PRAGMA foreign_key_check`: cero filas. `PRAGMA quick_check`: `ok`. Los hashes 0001–0006 siguen iguales a los del baseline. Hash SHA-256 0007 aplicada: `848b4b1aafb71fe9b53cfd277157e063eaa393658d100090ba77e54fa54864f2`. El archivo0007 no se modificó después de aplicarlo. Fixtures limpios/legados y rollback se prueban en Workers/D1 aislado, separado de esta base local.

## Evidencia funcional y seguridad

- Registro de las 48 parejas método/ruta de OpenAPI; recorrido integrado con 48 operaciones exitosas comprobadas por operationId y DTO estrictos. Las familias privadas rechazan peticiones sin sesión; ADMIN exige MFA.
- Reserva desde snapshot aceptado; dos pagos externos conservan CONFIRMED aunque solo una reserva pueda ocupar el horario. La otra permanece sin confirmar con SCHEDULE_CONFLICT; el reintento no vuelve a registrar dinero. Disponibilidad activa sin solapamiento, límites de reprogramación, contraparte y 12 h, vínculo cifrado condicionado a acuerdo/pago y prohibición ADMIN.
- Reseñas tras COMPLETED y unicidad SQL; reputación calculada. Incidentes con scope legado REPORTER_ONLY; cupo 5, formatos reales, R2 PRIVATE, replay estable por hash, acceso de partes y asignación ADMIN revocable. Fallos R2/D1 no publican archivos ni autorizan objetos huérfanos.
- Eventos/avisos/cola cifrada dentro del batch de negocio. Dispatcher puro por puertos, codecs auth legados, TEST por defecto sin red, leases concurrentes, TOKEN_EXPIRED, backoff, revisión manual fuera de ventana 24 h y retry ADMIN motivado.
- Moderación con motivo, CAS, revocación de sesiones y authVersion; categorías de baja lógica, auditoría inmutable. Exportación ADMIN por fingerprint ligado a actor/criterios/corte; datos y agregados de períodos por proyecciones propietarias, sin cuentas, QR, comprobantes ni enlace de sesión.

## Excel en Worker y lector independiente

`node_modules/xlsx` es SheetJS CE 0.20.3 desde tarball oficial, fijado con integridad en package-lock; licencia Apache2 conservada en `docs/licenses/SheetJS-CE-0.20.3-LICENSE.txt`. El import de la biblioteca solo está en el adaptador de exportación.

Se ejecutó el fixture local `scripts/xlsx-worker-fixture.ts` en un Worker temporal en 127.0.0.1:8793. El Worker se detuvo al terminar; no se alteraron los servidores del usuario. Artefacto excluido de Git: `.wrangler/validation/slice3-worker.xlsx`, 10681 bytes. Medida local: 409 ms de HTTP, 242 ms reportados por Wrangler para ese GET; son tiempos de pared del fixture, no una garantía de CPU/memoria de producción.

`python scripts/verify-xlsx.py .wrangler/validation/slice3-worker.xlsx`, con openpyxl 3.1.5: archivo válido con 3 hojas, 17 filas y 35 celdas; ZIP/OOXML, relaciones, hojas, tipos y filtros válidos, sin fórmulas, macros ni enlaces. Vitest prueba valores numéricos, null, tildes, prefijos =/+/ @, tabulaciones y rechazo de límites de filas/celdas agregados. Los totales operativos usan agregaciones SQL completas aunque el detalle XLSX exceda su presupuesto; el archivo se rechaza sin truncar.

## Evaluación humana pendiente

T162 (evaluación humana SC-009/SC-010 con 10 participantes) sigue pendiente. No se cerraron T103 del Slice1 ni T120 del Slice2, y no se simularon resultados humanos. Build de API significa Wrangler --dry-run; no despliegue.

## Verificación del corte backend (histórica)

Resultados de los comandos finales se registran al terminar su ejecución. El baseline previo fue 104 pruebas API; no debe confundirse con la validación nueva.

| Verificación | Resultado observado |
| --- | --- |
| `npm run typecheck` | API, web app/config/tests, contratos y tooling: cero errores de `tsc --noEmit` |
| `npm test` final | API: 42 archivos, 143 pruebas aprobadas; web: 16 archivos, 42 pruebas aprobadas. Total: 185 pruebas |
| `npm run test:unit --workspace apps/api` | Ejecución individual aprobada; las políticas añadidas después también están cubiertas por el lote final de 143 pruebas |
| `npm run test:contracts --workspace apps/api` | 4 archivos, 7 pruebas aprobadas; repetidas dentro del lote final |
| Workers/D1/R2 | Integración y contratos incluidos en `npm test`, sin mocks de SQLite como sustituto de D1 |
| `npm run build` final | Vite OK y Wrangler dry-run OK; Worker 2742.67 KiB, gzip 578.62 KiB; no despliegue |
| XLSX independiente | openpyxl y validación ZIP/OOXML aprobadas para el archivo generado por Worker |

El lote final pasó después de incorporar concurrencia de disponibilidad/evidencias, políticas de correo, contratos completos y agregación SQL de reportes. Los fallos detectados durante implementación se corrigieron antes de este resultado: referencias históricas a la última migración, DTOs estrictos, precondiciones de rutas financieras, locks/replay y filtros. No se omitieron suites fallidas ni se activó passWithNoTests.

Estado al terminar el corte backend: 119 completadas y 44 pendientes. Las pendientes corresponden al frontend/Playwright, infraestructura cliente de ese corte y evaluación humana. T160 queda abierta por Playwright aunque su build y verificación independiente XLSX están hechos. No se cambió la checklist de revisión de requisitos (16/16 al inicio). No existe `.specify/extensions.yml`; no hay hooks de cierre registrados.

## Integración del frontend — 11 de diciembre de 2026

La SPA cubre tutorías, horarios, selección estructurada en solicitudes/versiones, reservas pagadas,
reprogramaciones consentidas, acceso explícito condicionado, reseñas/reputación, incidentes y
visor privado, notificaciones y las siete pestañas administrativas. Usa React/TypeScript/Vite/
Tailwind v4 y reutiliza cliente, sesión, idempotencia, borradores y visor privado del Slice 2.
No incorpora almacenes de tokens persistentes ni dependencias de servidor en el frontend.

Los endpoints siguen siendo la autoridad de permisos, estados y concurrencia. La guarda del panel
comprueba rol y un endpoint protegido por MFA antes de montar sus hijos. La lectura de un enlace
de tutoría se realiza por acción explícita y se aborta al cambiar sesión/versión/permisos. El visor
de evidencia crea y revoca Blob URLs; la pérdida del grant elimina el contenido. La descarga de
Excel comprueba el MIME real antes de crear un Blob URL, requiere fingerprint y pide refrescar
manualmente ante REPORT_CHANGED. Las rutas de notificación y retornos de login tienen allowlist.

Ajustes backend necesarios para integrar la UI:
- `canReview` opcional en el DTO de acuerdo, calculado mediante un puerto puro de elegibilidad y
  su adaptador D1, para no volver a ofrecer una reseña ya registrada tras recargar. OpenAPI de S2
  actualizado; integración verifica elegibilidad antes y después del envío.
- Búsqueda de tutorías normalizada para tildes, coherente con search_text del catálogo; regresión
  HTTP con «Tutoría académica» añadida. No se modificó ninguna migración 0001–0007.

Pruebas nuevas de interfaz: gates de cuota/acceso, locks de contraparte, conflictos y borradores,
reseña única, límites de evidencia/errores parciales, grants, contador/cutoff, moderación/categorías,
auditoría sin edición, retry de correo, descargas MIME/409/revocación y retorno interno.
Los fallos observados y corregidos durante el recorrido incluyen selección ambigua cuando un
bloque libre se divide en segmentos, fechas vacías, búsquedas acentuadas, parámetro q vacío,
espera de confirmación entre actores y lectura de sobres de correo de negocio como tokens auth.

El primer intento de suite E2E general acumulaba bloqueos de IP entre casos. Se corrigió el
fixture automático para reiniciar únicamente users_rate_limits de la persistencia E2E aislada
antes de cada caso, antes de sus logins. No se deshabilita ni modifica el control de abuso en
producción o dentro de un caso; la regresión de límites sigue activa. No se presentan esos
intentos fallidos como una ejecución general aprobada.

### Comandos efectivos de cierre frontend

| Verificación | Resultado observado |
| --- | --- |
| `npm run typecheck` | Cero errores: API, web app/config/tests, contratos y tooling |
| `npm test` | API: 42 archivos/143 pruebas; web: 30 archivos/65 pruebas; 208 aprobadas |
| `npm run test:e2e` final | **52 aprobados en una ejecución completa (13.4 min)**: 26 escritorio y 26 móvil 360×800; incluye 16 casos nuevos S3 y regresión S1/S2 |
| `npm run build` | Vite OK (JS 405.32 kB, gzip 118.40 kB; CSS 22.66 kB, gzip 6.27 kB); Wrangler dry-run OK (2743.70 KiB, gzip 578.93 KiB). Sin despliegue |

El tipo y build fueron verificados también después de los cambios de UI. Los hashes de todas
las migraciones coinciden con el registro anterior. Las mediciones de bundle son locales y no
constituyen mediciones de capacidad, memoria, costo o disponibilidad en producción.

Los casos ampliados de Excel/conflicto pagado detectaron errores en los fixtures, corregidos:
para REPORT_CHANGED se modifica un acuerdo existente dentro del reporte, en lugar de agregar
una entrada de auditoría posterior al corte (que correctamente queda fuera del snapshot);
la reserva competidora envía expectedAgreementVersion. Ambos recorridos corregidos aprobaron
su ejecución focalizada antes de la suite general. La prueba de Excel registra tiempo de pared
y heap JavaScript del navegador de su fixture; esta memoria no es el heap del Worker ni una
estimación de capacidad en producción.

### Playwright y cierre efectivos

La corrida final completa terminó con código 0, 52/52 aprobados y `test-results/.last-run.json`
con status=passed y failedTests vacío. Se repitió desde el inicio después de corregir el fallo
real de la disposición móvil de notificaciones: el flex-wrap de la fila persistía al apilar en
columna y el título conservaba flex-basis:100%, desplazando controles. Ahora la columna no
envuelve y restablece la base de sus hijos. El caso verifica ancho antes y después de las
acciones y pulsa los botones sin force. El intento anterior (51/52) no se cuenta como verde.

Los E2E verifican MFA real de ADMIN; permisos/grant de evidencia con revocación y retirada del
visor; moderación/categorías; correo de negocio TEST persistido con simulated_at y rechazo de
avisos ajenos; dos reprogramaciones aceptadas; dos pagos confirmados compitiendo por un horario
con una sola reserva confirmada; reseña tras cierre y reputación pública; snapshot de reporte
obsoleto, refresh explícito, descarga autenticada y revocación de la cuenta. Los límites y
carreras adicionales se cubren con Vitest/API/D1; no se atribuyen todos exclusivamente a E2E.

Excel se descargó realmente en ambos proyectos y lo abrió `scripts/verify-xlsx.py` con openpyxl.
En el fixture móvil final: 3 hojas, 184 filas, 1882 celdas; sin fórmulas, macros ni enlaces.
La duración local del paso descarga + validación independiente fue 1134 ms, heap JavaScript
del navegador antes 12,794,012 bytes y después 14,730,016 bytes (sin forzar GC). Son tamaños de
heap de la página y tiempo de pared de ese fixture; no heap/CPU del Worker, memoria retenida,
prueba de carga ni medición de producción. La salida JSON del recorrido registra estas medidas.
Capturas de reportes y notificaciones se generan en test-results; se revisó la disposición en
escritorio y el estado móvil a 360 px. No se sustituyen pruebas humanas con estas capturas.

`npm run typecheck` volvió a pasar después de los ajustes finales. El build final corresponde
al CSS corregido; la suite Vitest de 208 pruebas pasó con todo el código funcional final (la
corrección posterior solo afecta CSS y la regresión E2E). OpenAPI de S2 y S3 se validó también
con openapi-spec-validator. `git diff --check` sin errores. Migraciones 0001–0007 sin cambios.

Estado final: **162/163 tareas completadas** en tasks.md. Únicamente T162 permanece pendiente
por falta de evaluación real con diez participantes; también se preservan T103 de Slice 1 y
T120 de Slice 2. Las checklists de revisión siguen sin modificación. No existe
`.specify/extensions.yml`; no hay hooks after_implement registrados. No se desplegó, no se
contactó al proveedor real de correo y no se detuvieron los servidores locales del usuario.
La ejecución local y los prerrequisitos de pruebas se explican en README.md y quickstart.md.
