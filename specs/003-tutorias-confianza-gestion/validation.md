# Validación Slice 3 — backend

Alcance: base compartida y backend US1–US8. Frontend y evaluaciones humanas quedan pendientes. No se despliega a remoto.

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

## Alcance pendiente

Este corte no implementa UI/E2E del Slice 3. Permanecen pendientes T023/T024, las tareas frontend/Playwright por historia y la parte E2E de T160. T162 (evaluación humana SC-009/SC-010 con 10 participantes) sigue pendiente. No se cerraron T103 del Slice1 ni T120 del Slice2, y no se simularon resultados humanos. Build de API significa Wrangler --dry-run; no despliegue.

## Verificación final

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

Estado de tareas: 119 completadas y 44 pendientes. Las pendientes corresponden al frontend/Playwright, infraestructura cliente de ese corte y evaluación humana. T160 queda abierta por Playwright aunque su build y verificación independiente XLSX están hechos. No se cambió la checklist de revisión de requisitos (16/16 al inicio). No existe `.specify/extensions.yml`; no hay hooks de cierre registrados.
