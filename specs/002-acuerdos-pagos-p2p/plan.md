# Implementation Plan: Slice 2 — Acuerdos, operaciones y pagos P2P

**Branch**: `main` (rama Git real; `setup-plan` devuelve `002-acuerdos-pagos-p2p` como identificador de feature) | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: `specs/002-acuerdos-pagos-p2p/spec.md` y políticas operativas aprobadas por el usuario en esta planificación.

## Summary

Extender el monorepo existente con M04 `agreements` y M05 `payments`: solicitudes desde
ofertas disponibles, versiones inmutables y aceptación bilateral, instrucciones de cobro
privadas, reportes/aclaraciones, revisión manual del receptor, entrega y cierre; cancelación
unilateral condicionada, anulación bilateral y devolución externa total confirmada por comprador.
Estado 2026-12-11: backend y frontend US1–US7 implementados; evaluación humana pendiente.
Véase [validation.md](validation.md) para comandos y evidencia del corte.

Se reutilizan las tablas `agreements_*`, `payments_*`, avisos/auditoría y las primitivas de
sesión/CSRF del Slice 1. Los huecos se cubren con la migración aditiva
`apps/api/migrations/0006_slice2_operations.sql`, descrita en [contrato de migración](contracts/migration-0006.md).
`0002`–`0005` ya están ocupadas; no se modifican ni renumeran migraciones aplicadas.

## Technical Context

**Language/Version**: TypeScript 7.0.2 strict; Node 24.x solo para herramientas. Workers como runtime.

**Primary Dependencies**: Se mantienen lockfile y stack actuales: Hono 4.13.23, Zod 4.6.7,
jose 6.3.0; React 19.3.1, Vite 8.4.1, Tailwind CSS v4 y react-router-dom 7.18.7.
No añadir SDK financiero, ORM o servidor Node. Inspector PDF aislado en infraestructura;
selección y verificación de su dependencia/bundle según [research](research.md#r06-archivos-privados-y-pdf).

**Storage**: D1/SQLite, binding DB; R2 privado, binding MEDIA. Cifrado AES-GCM de destino
y snapshots mediante puerto y adaptador Web Crypto existentes. Mismo Worker y ASSETS.

**Testing**: Vitest 4.1.12, runtime Workers/Miniflare para integración D1/R2, React Testing
Library/JSDOM y Playwright Chromium escritorio/móvil. Tests de arquitectura se amplían.

**Target Platform**: Un origen Cloudflare; desarrollo Vite 5173 → Worker 8787;
E2E usa 5189/8789 y persistencia aislada, sin reutilizar recursos del usuario.

**Project Type**: Monorepo web con API REST `/api/v1`; monolito modular de ocho módulos,
cuatro capas por módulo. No nuevos microservicios.

**Performance Goals**: Cero estados financieros incompatibles en escenarios concurrentes;
listas paginadas 20 por defecto, máximo 50. Metas heredadas de 500 concurrentes/p95<300 ms
requieren medición posterior; no son resultados de este plan.

**Constraints**: Comprobantes JPG/JFIF/PNG/WebP/PDF ≤5 000 000 bytes; QR solo imágenes.
Cookie HttpOnly y CSRF en memoria; endpoints nuevos autenticados y no-store. Solo catálogo
público mantiene su caché anterior. Sin pasarela, IA, chat, plazos de expiración comercial o
borrado de evidencias inventados. T103 humano del Slice 1 no se considera cerrado.

**Scale/Scope**: RF-22–40, siete historias, dos módulos principales; integración mínima
con users/catalog, lectores de autorización trust, avisos notifications y auditoría administration.
No implementar reservas M03, reputación M06 ni panel M08.

## Constitution Check

| Puerta                         | Antes de investigación                            | Después del diseño / evidencia                                                                |
| ------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| I: Cloudflare/stack            | PASS: reutilizar runtime y dependencias           | PASS: DB/MEDIA/ASSETS, sin proveedores prohibidos                                             |
| II: cuatro capas y propiedad   | PASS: dos módulos existentes                      | PASS: [puertos](contracts/interfaces.md), coordinador inyectado, SQL solo en adaptadores      |
| III: consentimiento y P2P      | PASS: políticas explícitas                        | PASS: versiones, revisión manual, devolución separada; ADMIN nunca sustituye partes           |
| IV: integridad tutorías        | PASS: fuera del corte                             | PASS: no confirmar reservas; conservar `RECEIVED` interno evita romper triggers de M03        |
| V: privacidad/calidad          | PASS: sesión/CSRF existentes                      | PASS: endpoint privado, vínculo ADMIN vigente+MFA, evidencia PRIVATE, pruebas negativas y CAS |
| Anexo A: no inventar políticas | PASS: cancelación/reembolso resueltos por usuario | PASS: spec reconciliado; retención, eventos de correo y metas de producción no se automatizan |

No hay excepciones a justificar. `REFUNDED` es eje de devolución, no reemplazo del pago.
La autorización ADMIN amplía lectura contextual explícita, sin poder aceptar/confirmar por otro.

## Project Structure

### Documentation (this feature)

```text
specs/002-acuerdos-pagos-p2p/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md
│   ├── openapi.json
│   ├── interfaces.md
│   ├── frontend.md
│   └── migration-0006.md
└── checklists/requirements.md
```

`tasks.md` corresponderá a `speckit-tasks`, no se crea en esta fase.

### Source Code (repository root)

```text
apps/api/
├── migrations/0006_slice2_operations.sql             # aplicado localmente; 0001–0005 intactos
├── src/modules/agreements/
│   ├── domain/{agreement,request,acceptance,cancellation,delivery}.ts
│   ├── application/{agreements-service,ports,public-contracts}.ts
│   ├── infrastructure/{d1-agreements-repository,d1-agreement-mutations}.ts
│   └── presentation/{routes,dto}.ts
├── src/modules/payments/
│   ├── domain/{payment,report,refund,evidence-policy}.ts
│   ├── application/{payments-service,ports,public-contracts}.ts
│   ├── infrastructure/{d1-payments-repository,d1-payment-mutations,r2-evidence-storage,pdf-inspector}.ts
│   └── presentation/{routes,evidence-routes,dto}.ts
├── src/platform/infrastructure/d1-operation-unit-of-work.ts
├── src/platform/http/session-middleware.ts
├── src/composition.ts
└── tests/{domain,integration,contracts,architecture}/
apps/web/src/
├── features/agreements/{RequestDialog,OperationsInbox,AgreementPage,VersionEditor,VersionComparison,CancellationPanel}.tsx
├── features/payments/{PaymentMethodsPage,PaymentReportForm,PaymentReviewPanel,RefundPanel,EvidenceUploader,PrivateEvidence}.tsx
├── features/catalog/ListingDetailPage.tsx
└── app/{router,api-client,session}.tsx                 # reutilizar/adaptar
packages/contracts/src/{agreements,payments,responses}.ts
e2e/slice2-*.spec.ts
```

**Structure Decision**: Los árboles son ubicaciones previstas, no código ya existente.
Se pueden consolidar entidades/casos de uso por responsabilidad sin introducir archivos
vacíos por nombre. Se mantienen los ocho módulos y los tests de dependencias hacia dentro.

## Phase 0 — Investigación resuelta

[research.md](research.md) documenta decisiones y alternativas: mapeos SQL/DTO, cancelación
y anulación bilateral, devolución total, D1 batch/guardas, archivos privados, PDF, ADMIN
vinculado por incidencia y persistencia de avisos. No quedan incógnitas bloqueantes de este corte.

## Phase 1 — Diseño de implementación

### 1. Núcleo y casos de uso

`agreements` controla solicitar/listar/resolver; crear primera versión/versionar/aceptar;
informar cumplimiento/recepción/completar; cancelar unilateral y proponer/resolver anulación
mutua. Versiones inmutables; aceptar no se infiere al proponer condiciones. Primera versión
y acuerdo se insertan juntos por FK diferida existente; continuar no crea un acuerdo vacío.

`payments` controla CRUD de medios de cobro y QR; reporte/clarificación, observación y
confirmación manual; uploads/lectura privada; reportar devolución total y confirmar recepción.
Pago SQL `RECEIVED` ↔ dominio/API `CONFIRMED`; devolución SQL `CONFIRMED` ↔ API `REFUNDED`.
No escribir `REFUNDED` en `payments_records.status` ni reconstruir tablas por vocabulario.

Todos los casos de uso reciben Actor/Clock/IdGenerator/puertos, sin Hono, Zod, SQL, D1, R2,
fetch, Web Crypto o lectura de entorno en domain/application. Zod y serialización en
presentation; cifrado, inspector de bytes y acceso SDK en infrastructure.

### 2. Unidad de operación, concurrencia e idempotencia

Una operación coordinada se expresa como comandos puros, incluidos expectedVersion y
expectedReportVersion. Infraestructura obtiene builders públicos de cada módulo desde
composition; cada builder escribe solo tablas de su propietario. Una unidad D1 ejecuta
guardas, escrituras, claim de medio, historia, aviso, auditoría y resultado de idempotencia
en **un batch**, sin control transaccional SQL manual ni llamadas SDK en aplicación.

`agreements_agreements.lock_version` es el cerrojo común de todos los cambios de acuerdo,
entrega, pago y reembolso. Guardas persistentes vuelven a comprobar actor habilitado,
estado, versión, versión del reporte y regla operativa dentro del batch; deben abortar
explícitamente ante incumplimiento. UPDATE con cero filas no garantiza rollback.
`payments_records.lock_version` protege revisión financiera; todo cambio también incrementa
el cerrojo del acuerdo a través de su participante transaccional. Comparar no basta fuera del batch.

Reutilizar `administration_idempotency_keys` por actor/operación/UUID. Hash de entrada
canónica; misma clave con contenido distinto →409. Guardar solo referencia/versión de
resultado, no cuentas o comprobantes. En replay autenticar/autorizar de nuevo y devolver
la referencia original más snapshot actual, sin repetir eventos ni revelar estado viejo.
Uploads financieros también usan clave para no duplicar metadatos; el put R2 no constituye
transacción distribuida: objetos huérfanos quedan privados y no se borran sin política.

### 3. Privacidad y sesiones

Extraer middleware reutilizable de `users`: actualmente solo protege `/me`. Montarlo
explícitamente en `/requests`, `/agreements`, `/payments` y sus subrutas; Origin exacto y
CSRF en unsafe, sesión vigente/rol/estado antes de cualquier acceso. No relajar `/me`.
ADMIN requiere MFA y asignación activa en incidente del acuerdo (`trust_incidents` +
`trust_incident_access`), mediante lector público de trust; no basta conocer agreementId.
Solo lee comprobantes. QR/instrucciones únicamente comprador de ACCEPTED y dueño en gestión.

R2 siempre privado, sin r2.dev ni dominio público. `visibility=PRIVATE` persistida y
metadata opcional; no es una ACL nativa del SDK. Evidencias viven en rutas separadas de
`/media/:id` y nunca entran al catálogo. PDF se descarga como attachment; imágenes usan
Blob autenticado y URL local revocada. Toda respuesta financiera usa no-store, nosniff y
sin redirección a URL de objeto. Cada GET comprueba permisos actuales.

### 4. Persistencia y compatibilidad

[data-model.md](data-model.md) y [migration-0006.md](contracts/migration-0006.md) enumeran
columnas, índices y triggers faltantes. Reutilizar tablas y PK existentes; no tocar semillas,
datos de usuarios, migraciones previas ni restricción de reservas. Guardas nuevas para M04/M05
evitan ampliar el CHECK PROFILE/LISTING de las guardas anteriores.

### 5. Interfaz española

Detalle público añade “Solicitar acuerdo” solo para oferta disponible ajena y estudiante
autorizado; invitado recibe acceso a login con returnTo seguro. Bandeja con tabs comprador/
vendedor y solicitudes/acuerdos. Detalle presenta tres badges separados y devolución aparte,
versión vigente/comparador, aceptación explícita N, flujo de reporte/revisión, cumplimiento,
recepción, completar y cancelación según reglas. Configuración privada de Yape/Plin/
transferencia y QR. No optimismo en actos financieros ni reenvíos automáticos ante409.
Ver [frontend.md](contracts/frontend.md).

### 6. Pruebas y secuencia prevista

1. Contratos y migración incremental, middleware reutilizable y puertos de coordinación.
2. Tests de dominio M04/M05; luego casos de uso y repositorios con guardas.
3. Integración D1 de solicitudes/versiones/aceptación, cancelaciones y carreras con pago/entrega.
4. Instrucciones/QR/evidencias; pruebas reales R2, PDF/JFIF, negativos de acceso y snapshots.
5. Reporte/observación/clarificación/confirmación, entrega/completar y devolución total.
6. Vistas web, pruebas Vitest y E2E de ambos actores, ADMIN asignado/revocado y 360px/teclado.
7. `npm run typecheck`, suites Vitest, build y E2E; registrar resultados sin sustituir evaluación humana.

Casos críticos y comandos en [quickstart.md](quickstart.md). Deben permanecer verdes las
pruebas del Slice 1, incluidas caché solo catálogo y medios públicos sin rutas financieras.

## Complexity Tracking

Sin violaciones constitucionales. Se justifica la unidad de operación por las invariantes
compartidas; un get+update separado no satisface cancelación vs confirmación concurrentes.
La migración nueva responde a huecos concretos, no a rehacer el modelo existente.

## Estado de la entrega de planificación

Se generan documentos y contratos; no se agregan migraciones operativas ni endpoints/vistas.
Las políticas de cancelación, devolución y acceso ADMIN de esta petición quedan incorporadas
en spec y diseño. Retención/eliminación, nuevos correos y producción permanecen fuera de la
automatización del corte. Verificación documental y resultados de revisión en quickstart.

Verificado el 2026-12-06: OpenAPI3.1 válido,31 operaciones/37 esquemas/341 referencias,
operationId únicos, parámetros de ruta y protección de mutaciones comprobados; enlaces
locales válidos y checklist16/16. Solo artefactos de diseño/spec cambiados; no se ejecutó
TypeScript ni se aplicó0006. Siguiente fase: `$speckit-tasks`.
