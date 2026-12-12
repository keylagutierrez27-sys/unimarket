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

## Registro de evaluación humana — T162 (10 participantes UNSCH)

**Estado: preparado para captura; evaluación y resultados pendientes.** Esta plantilla no cierra T162. P01–P10 son códigos reservados, no participantes ya evaluados. No se han ingresado puntajes, éxitos ni observaciones reales.

Referencias: [especificación y criterios](spec.md), [tarea T162](tasks.md). Criterios humanos: **SC-009 y SC-010**. Se mantienen pendientes también las evaluaciones de los otros slices.

### Datos de la sesión y preparación

| Campo | Registro por completar |
| --- | --- |
| Fecha(s) y lugar/modalidad | — |
| Evaluador / responsable del registro | — |
| Versión/commit de UniMarket y entorno | — |
| Cuentas y casos de prueba preparados / estados iniciales | — |
| Modo de correo y mecanismo de verificación | — |
| Dispositivos, navegador, ancho móvil (360 px) y teclado | — |
| Criterio de selección de los 10 participantes UNSCH | — |
| Referencia al consentimiento y ubicación de notas autorizadas | — |

Registrar únicamente códigos de participante y vínculo/escuela declarados; mantener nombres,
correos, consentimientos identificables y otros datos personales fuera de este documento.
Usar datos y archivos de prueba para operaciones, comprobantes y evidencias. Antes de empezar,
explicar el propósito, solicitar consentimiento y permitir retirarse; una retirada se registra
como tal y no se sustituye por un puntaje inventado; una retirada del consentimiento no se puntúa como fallo. Documentar cualquier sustitución y no
mezclar registros de dos personas bajo el mismo código. Si participan las mismas personas en
varios slices, usar códigos consistentes y anotar orden de exposición/familiaridad previa.

### Participantes y condiciones de uso

| Código reservado | Vínculo UNSCH / escuela | Rol del ensayo | Consentimiento (S/N) | Dispositivo / ancho / navegador | Teclado (S/N) | Fecha / orden / familiaridad previa |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | — | — | — | — | — | — |
| P02 | — | — | — | — | — | — |
| P03 | — | — | — | — | — | — |
| P04 | — | — | — | — | — | — |
| P05 | — | — | — | — | — | — |
| P06 | — | — | — | — | — | — |
| P07 | — | — | — | — | — | — |
| P08 | — | — | — | — | — | — |
| P09 | — | — | — | — | — | — |
| P10 | — | — | — | — | — | — |

### Guion y criterio de éxito por tarea

| ID | Tarea | Resultado observable esperado |
| --- | --- | --- |
| C1 | Gestionar oferta académica y disponibilidad | Tutor especializa una publicación, crea bloques adyacentes y reconoce el rechazo de un solapamiento. |
| C2 | Solicitar y reservar una tutoría | Completa solicitud/condiciones aceptadas y distingue reserva pendiente de la confirmada tras pago verificado y horario disponible. |
| C3 | Solicitar y aceptar una reprogramación | Reconoce el consentimiento de contraparte, antelación de al menos 12 h y máximo dos cambios aceptados; no espera cambio al solo proponer. |
| C4 | Consultar el acceso de la sesión | Encuentra y abre el acceso autorizado con reserva confirmada, acuerdo ACCEPTED y pago CONFIRMED; reconoce su bloqueo previo. |
| C5 | Valorar una operación elegible | Publica una sola reseña de 1–5 estrellas con comentario tras COMPLETED y localiza la reputación pública. |
| C6 | Reportar y seguir un incidente | Abre un caso permitido, adjunta evidencia privada y consulta el resultado; el evaluador prepara el caso y la revisión administrativa autorizada. |
| C7 | Consultar y gestionar notificaciones | Abre la campana/bandeja, identifica avisos no leídos y realiza marcado individual y masivo. |
| C8 | Recorrer la administración con cuenta de ensayo autorizada | En rol ADMIN/MFA ensaya moderación motivada, categorías, auditoría de lectura y descarga XLSX; registra aparte el alcance que no se haya evaluado. |

SC-009 exige menos de 5 minutos de tiempo activo en cada tarea núcleo C2, C4, C7 y C5, sin asistencia. Excluir espera real de contraparte o pago externo: activo = total − espera, con 0 ≤ espera ≤ total. Registrar esa espera, no estimarla retrospectivamente. Preparar acuerdos/reservas con antelación suficiente para ensayar C3 y un acuerdo COMPLETED para C5. C8 requiere cuenta de ensayo ADMIN/MFA autorizada; no elevar roles de cuentas reales para esta evaluación.

### Registro individual de ejecución

Completar una fila por participante y tarea. `E=1` significa resultado esperado alcanzado sin
asistencia; `E=0`, tarea fallida, abandonada o realizada con ayuda. `Ayuda=S/N` registra si el
evaluador dio indicaciones sobre cómo completar la acción; una tarea terminada con ayuda lleva
E=0. Una tarea no realizada o sin resultado observado conserva `—`, con motivo en observaciones.
No sustituir datos ausentes por ceros. Tiempo en segundos; consignar total y espera, y calcular
activo = total − espera. Para éxito dentro de un plazo se usan los tiempos activos observados.
Registrar pasos fallidos, errores, dudas y necesidades de accesibilidad en la fila correspondiente.

| Participante | Tarea | E (1/0) | Ayuda (S/N) | Total (s) | Espera (s) | Activo (s) | Observaciones / error / motivo si no se realizó |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | C1 | — | — | — | — | — | — |
| P01 | C2 | — | — | — | — | — | — |
| P01 | C3 | — | — | — | — | — | — |
| P01 | C4 | — | — | — | — | — | — |
| P01 | C5 | — | — | — | — | — | — |
| P01 | C6 | — | — | — | — | — | — |
| P01 | C7 | — | — | — | — | — | — |
| P01 | C8 | — | — | — | — | — | — |
| P02 | C1 | — | — | — | — | — | — |
| P02 | C2 | — | — | — | — | — | — |
| P02 | C3 | — | — | — | — | — | — |
| P02 | C4 | — | — | — | — | — | — |
| P02 | C5 | — | — | — | — | — | — |
| P02 | C6 | — | — | — | — | — | — |
| P02 | C7 | — | — | — | — | — | — |
| P02 | C8 | — | — | — | — | — | — |
| P03 | C1 | — | — | — | — | — | — |
| P03 | C2 | — | — | — | — | — | — |
| P03 | C3 | — | — | — | — | — | — |
| P03 | C4 | — | — | — | — | — | — |
| P03 | C5 | — | — | — | — | — | — |
| P03 | C6 | — | — | — | — | — | — |
| P03 | C7 | — | — | — | — | — | — |
| P03 | C8 | — | — | — | — | — | — |
| P04 | C1 | — | — | — | — | — | — |
| P04 | C2 | — | — | — | — | — | — |
| P04 | C3 | — | — | — | — | — | — |
| P04 | C4 | — | — | — | — | — | — |
| P04 | C5 | — | — | — | — | — | — |
| P04 | C6 | — | — | — | — | — | — |
| P04 | C7 | — | — | — | — | — | — |
| P04 | C8 | — | — | — | — | — | — |
| P05 | C1 | — | — | — | — | — | — |
| P05 | C2 | — | — | — | — | — | — |
| P05 | C3 | — | — | — | — | — | — |
| P05 | C4 | — | — | — | — | — | — |
| P05 | C5 | — | — | — | — | — | — |
| P05 | C6 | — | — | — | — | — | — |
| P05 | C7 | — | — | — | — | — | — |
| P05 | C8 | — | — | — | — | — | — |
| P06 | C1 | — | — | — | — | — | — |
| P06 | C2 | — | — | — | — | — | — |
| P06 | C3 | — | — | — | — | — | — |
| P06 | C4 | — | — | — | — | — | — |
| P06 | C5 | — | — | — | — | — | — |
| P06 | C6 | — | — | — | — | — | — |
| P06 | C7 | — | — | — | — | — | — |
| P06 | C8 | — | — | — | — | — | — |
| P07 | C1 | — | — | — | — | — | — |
| P07 | C2 | — | — | — | — | — | — |
| P07 | C3 | — | — | — | — | — | — |
| P07 | C4 | — | — | — | — | — | — |
| P07 | C5 | — | — | — | — | — | — |
| P07 | C6 | — | — | — | — | — | — |
| P07 | C7 | — | — | — | — | — | — |
| P07 | C8 | — | — | — | — | — | — |
| P08 | C1 | — | — | — | — | — | — |
| P08 | C2 | — | — | — | — | — | — |
| P08 | C3 | — | — | — | — | — | — |
| P08 | C4 | — | — | — | — | — | — |
| P08 | C5 | — | — | — | — | — | — |
| P08 | C6 | — | — | — | — | — | — |
| P08 | C7 | — | — | — | — | — | — |
| P08 | C8 | — | — | — | — | — | — |
| P09 | C1 | — | — | — | — | — | — |
| P09 | C2 | — | — | — | — | — | — |
| P09 | C3 | — | — | — | — | — | — |
| P09 | C4 | — | — | — | — | — | — |
| P09 | C5 | — | — | — | — | — | — |
| P09 | C6 | — | — | — | — | — | — |
| P09 | C7 | — | — | — | — | — | — |
| P09 | C8 | — | — | — | — | — | — |
| P10 | C1 | — | — | — | — | — | — |
| P10 | C2 | — | — | — | — | — | — |
| P10 | C3 | — | — | — | — | — | — |
| P10 | C4 | — | — | — | — | — | — |
| P10 | C5 | — | — | — | — | — | — |
| P10 | C6 | — | — | — | — | — | — |
| P10 | C7 | — | — | — | — | — | — |
| P10 | C8 | — | — | — | — | — | — |

### Tasa de éxito por tarea

`N observado` cuenta solamente filas con E=0 o E=1 de personas que consintieron. La tasa es
**100 × éxitos sin asistencia / N observado**. Un caso asistido se incluye en el denominador
como E=0, aunque haya terminado la tarea. `Con ayuda` es un subconjunto de E=0 y no se suma de
nuevo a N. Sin observaciones, la tasa queda pendiente. Mostrar siempre el denominador; una tasa
calculada sobre menos de diez personas no acredita el umbral de 9/10 del criterio del slice.

| Tarea | N observado (máx. 10) | Éxitos sin ayuda (E=1) | Sin éxito (E=0) | Con ayuda (subconjunto) | Tasa de éxito (%) | Dificultad principal / mejora propuesta |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | — | — | — | — | — | — |
| C2 | — | — | — | — | — | — |
| C3 | — | — | — | — | — | — |
| C4 | — | — | — | — | — | — |
| C5 | — | — | — | — | — | — |
| C6 | — | — | — | — | — | — |
| C7 | — | — | — | — | — | — |
| C8 | — | — | — | — | — | — |

### Comprensión de estados y conceptos

Tabla de preguntas y criterios de uso exclusivo del evaluador: presentar al participante solo el enunciado, sin mostrar las respuestas esperadas. Preguntar sin sugerir la respuesta; registrar 1 si es correcta y espontánea, 0 si es incorrecta o requiere explicación, y `—` si no se evaluó. Conservar una síntesis de la respuesta en observaciones.

| Pregunta | Enunciado | Criterio del observador |
| --- | --- | --- |
| Q1 | ¿Una solicitud de tutoría equivale a reserva confirmada? | No: se requieren condiciones aceptadas, pago confirmado y validación de horario disponible. |
| Q2 | ¿Pago confirmado equivale a entrega/recepción confirmada? | No: los estados son independientes. |
| Q3 | ¿Resolver un incidente confirma dinero, entrega o aceptación por las partes? | No: la resolución administrativa documenta el caso y no sustituye esas acciones. |
| Q4 | ¿Cancelar acredita un reembolso recibido? | No: exige registrar la devolución externa y su recepción por el comprador. |

| Participante | Q1 (1/0) | Q2 (1/0) | Q3 (1/0) | Q4 (1/0) | Reconoce todos (S/N) | Observaciones / respuesta textual breve |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | — | — | — | — | — | — |
| P02 | — | — | — | — | — | — |
| P03 | — | — | — | — | — | — |
| P04 | — | — | — | — | — | — |
| P05 | — | — | — | — | — | — |
| P06 | — | — | — | — | — | — |
| P07 | — | — | — | — | — | — |
| P08 | — | — | — | — | — | — |
| P09 | — | — | — | — | — | — |
| P10 | — | — | — | — | — | — |

### Puntajes Likert de usabilidad y satisfacción

Solicitar una respuesta por ítem al finalizar el recorrido, sin inducir puntajes:

- **U (usabilidad):** «Me resultó fácil completar las tareas de este slice».
- **S (satisfacción):** «Estoy satisfecho/a con mi experiencia al usar este slice».

Escala entera de 1 a 5: **1** totalmente en desacuerdo; **2** en desacuerdo; **3** ni de acuerdo
ni en desacuerdo; **4** de acuerdo; **5** totalmente de acuerdo. Una respuesta omitida queda `—`,
no 0. El promedio individual se calcula solo cuando ambas respuestas son válidas.

| Participante | U: usabilidad (1–5) | S: satisfacción (1–5) | Promedio individual (U+S)/2 | Observaciones / sugerencia del participante |
| --- | --- | --- | --- | --- |
| P01 | — | — | — | — |
| P02 | — | — | — | — |
| P03 | — | — | — | — |
| P04 | — | — | — | — |
| P05 | — | — | — | — |
| P06 | — | — | — | — |
| P07 | — | — | — | — |
| P08 | — | — | — | — |
| P09 | — | — | — | — |
| P10 | — | — | — | — |

### Cálculo del promedio general

- **Promedio U:** suma de respuestas U válidas / número de respuestas U válidas.
- **Promedio S:** suma de respuestas S válidas / número de respuestas S válidas.
- **Promedio general de usabilidad/satisfacción (1–5):** suma de los promedios individuales
  completos / número de participantes con ambas respuestas válidas. Cada persona tiene el
  mismo peso. Con diez pares completos equivale a sumar los veinte puntajes y dividir entre 20.
- Si faltan respuestas, indicar nU, nS y n de pares completos; no usar 10 o 20 como divisor
  de una muestra incompleta. Si no hay datos válidos, dejar el resultado pendiente. Redondear
  a dos decimales solo al presentar el resultado, conservando la precisión del cálculo.

| Medida | N válido | Resultado (1–5) | Observaciones sobre datos faltantes |
| --- | --- | --- | --- |
| Usabilidad U | — | — | — |
| Satisfacción S | — | — | — |
| Promedio general de pares completos | — | — | — |

Estas tablas Markdown registran datos; no recalculan fórmulas automáticamente. Para recálculo
en Excel/Calc, copiar únicamente la tabla de puntajes anterior a una hoja, con encabezados en
fila 1, códigos en A2:A11, U en B2:B11, S en C2:C11 y promedio en D2:D11. Validar B/C como
enteros entre 1 y 5. Con funciones en español y separador `;`:

| Celda o medida | Fórmula |
| --- | --- |
| D2, copiar hasta D11 | `=SI(CONTAR(B2:C2)=2;PROMEDIO(B2:C2);"")` |
| nU | `=CONTAR(B2:B11)` |
| nS | `=CONTAR(C2:C11)` |
| n de pares completos | `=CONTAR(D2:D11)` |
| Promedio U | `=SI(CONTAR(B2:B11)=0;"";PROMEDIO(B2:B11))` |
| Promedio S | `=SI(CONTAR(C2:C11)=0;"";PROMEDIO(C2:C11))` |
| Promedio general | `=SI(CONTAR(D2:D11)=0;"";PROMEDIO(D2:D11))` |

Para la tasa por tarea, copiar su tabla a otra hoja: B=N observado y C=éxitos, desde fila 2.
Validar B/C como enteros de 0 a 10 y C ≤ B. Usar `=SI(CONTAR(B2:C2)<>2;"";SI(B2=0;"";100*C2/B2))` y presentar el resultado como número de 0 a 100
con símbolo % en el encabezado; no aplicar además formato porcentual, que lo multiplicaría otra vez.
Los promedios Likert son descriptivos; no se agrega un umbral de aprobación distinto del spec.

### Dictamen pendiente y seguimiento

Para **SC-009**, una persona debe completar **todas** las tareas núcleo (C2, C4, C7, C5) sin ayuda y tiempo activo <300 s en cada una. Contar personas que cumplen la conjunción, no sumar éxitos de tareas ni asumir que nueve éxitos en cada tarea pertenecen a las mismas nueve personas. Para **SC-010**, contar personas que responden correctamente todas las preguntas de comprensión; verificar además conservación de acciones a 360 px y con teclado. Los restantes recorridos y sus limitaciones se informan por separado.

| Criterio / evidencia | Resultado observado | Dictamen / dato faltante |
| --- | --- | --- |
| Participantes UNSCH con consentimiento y registro completo | — / 10 | Pendiente |
| SC-009: personas que cumplen todas las tareas núcleo | — / 10; objetivo ≥9/10 | Pendiente |
| SC-010: personas que reconocen todos los conceptos | — / 10; objetivo ≥9/10 | Pendiente |
| Acciones esenciales conservadas en móvil de 360 px | — | Pendiente; anotar tarea/control y evidencia |
| Acciones esenciales conservadas mediante teclado | — | Pendiente; anotar tarea/control y evidencia |
| Promedio general de usabilidad/satisfacción y n de pares completos | — / 5; n=— | Pendiente |
| Responsable de revisión y fecha del dictamen | — | Pendiente |

| Hallazgo vinculado a participante/tarea | Evidencia / observación | Impacto | Acción propuesta / responsable | Estado / fecha de comprobación |
| --- | --- | --- | --- | --- |
| — | — | — | — | — |
| — | — | — | — | — |
| — | — | — | — | — |

Mantener **T162 pendiente** hasta incorporar datos reales, revisar los criterios y documentar
el dictamen. Si un criterio no se alcanza, registrar el hallazgo y la reevaluación necesaria;
completar la plantilla por sí solo no acredita éxito, aprobación docente ni cierre de la tarea.
