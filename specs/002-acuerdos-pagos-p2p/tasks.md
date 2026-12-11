---
description: 'Tareas ejecutables de Slice 2 — Acuerdos y pagos P2P'
---

# Tasks: Slice 2 — Acuerdos, operaciones y pagos P2P

**Input**: `specs/002-acuerdos-pagos-p2p/`.

**Prerequisites**: [plan](plan.md), [spec](spec.md), [research](research.md),
[data-model](data-model.md), [contratos](contracts/api.md),
[migración](contracts/migration-0006.md), [quickstart](quickstart.md) y constitución vigente.

**Tests**: Solicitados expresamente: unitarios Vitest, integración Workers/D1/R2,
contratos/arquitectura, UI Vitest y Playwright. Escribir primero pruebas de la historia,
observar fallos por comportamiento faltante y completar código hasta verde; no confundir
una tarea de test redactada con prueba aprobada. Todo bloque con código exige tsc antes
de marcarlo completado; cada checkpoint integra sus suites y registra evidencia.

**Organization**: Siete historias (US1–US5 P1, US6–US7 P2) y fases compartidas. Todas las
tareas conservan su alcance completo. Los cortes de backend y frontend se registran abajo;
la evaluación humana sigue pendiente.


## Corte de implementación backend (2026-12-07)

Alcance solicitado: base API, migración local y backend US1–US7. Las responsabilidades
planificadas se consolidaron por capa en los archivos citados en las tareas: no se crearon
servicios/repositorios vacíos para cada operación. Los comandos y UoW puros están en
`apps/api/src/platform/application/operation-{ports,service}.ts`. Los DTO/Zod se generan
en `packages/contracts/src/operations.ts`, reexportados por agreements/payments.

Las suites por historia están consolidadas en `tests/domain/slice2-rules.test.ts`,
`tests/domain/operation-request.test.ts`, `tests/domain/agreement-cancellation.test.ts`,
`tests/integration/slice2-operations.test.ts`, `slice2-conflicts.test.ts`,
`slice2-security.test.ts`, `slice2-session.test.ts`, `slice2-unit-of-work.test.ts`,
`slice2-migration.test.ts`, `operation-history.test.ts` y
`tests/contracts/slice2-coverage.test.ts`, bajo `apps/api/`. Los nombres de suites
por historia que aparecen abajo identifican el desglose original; la evidencia ejecutada
y los límites están en [validation.md](validation.md).

El cierre frontend se registra a continuación. T120 requiere evaluación humana real
y conserva su casilla pendiente, al igual que T103 del Slice 1.

## Corte frontend US1–US7 (2026-12-11)

Vistas/componentes y suites en los archivos previstos. Cliente común en
`apps/web/src/app/{api-client,session,use-operation}.ts[x]`, funciones monetarias,
indicadores y paginación compartidos en `features/agreements/shared.tsx`.
Tests nuevos incluidos por los patrones existentes de Vitest/Playwright sin omitir pruebas.
El fixture de dos actores se encuentra en `e2e/support/operations.ts`; ADMIN MFA y archivos
PDF/JFIF reales tienen recorridos adicionales. Resultados concretos en [validation.md](validation.md).
Estado final: 120/121 tareas completadas; solo T120 humana pendiente.
T103 de este Slice prueba UI de reembolsos; la evaluación humana pendiente mencionada
por el usuario es T103 del Slice 1, además de T120 aquí.

## Format: `[ID] [P?] [Story] Description`

IDs secuenciales; `[P]` solo permite trabajar en archivos distintos cuando sus prerrequisitos
citados abajo estén completos. Etiqueta US obligatoria solo en fases de historia.
Las referencias `data-model.md#campos-canonicos` + `Entity.field` son normativas; no se
duplican reglas ya definidas. Las pruebas verifican esas restricciones sin inventar otras.

## Path Conventions

Rutas desde raíz: `apps/api`, `apps/web`, `packages/contracts`, `e2e` y `specs/002-acuerdos-pagos-p2p`.
Las rutas previstas son concretas; no crear archivos vacíos por entidad ni introducir
SQL/SDK/Hono/Zod en domain/application. Se pueden consolidar archivos preservando
responsabilidades, actualizando antes el desglose y sus referencias.

## Decisiones de ejecución

- Las31 rutas significan31 operaciones método+ruta del contrato. La matriz inferior las
  asigna todas a una tarea; no son31 strings de path distintos.
- El cierre elegido es **explícito** por `/completion` conforme FR-015 y plan. La
  elegibilidad se evalúa al consultar/transicionar y se prueba como predicado puro;
  no se añade cierre automático por silencio, cron o confirmación de un solo hecho.
- Nueva versión invalida **la elegibilidad de las aceptaciones anteriores**, sin borrar
  esos consentimientos históricos. Solo aceptar ambos la misma vigente lleva a ACCEPTED.
- Pago SQL RECEIVED→dominio/API CONFIRMED; devolución SQL CONFIRMED→REFUNDED en otro eje.
  No reescribir0001–0005 ni guardar REFUNDED como status del pago.
- Cancelación unilateral condicionada y anulación MUTUAL según FR-016/034; devolución
  total única según FR-027/035, con pago original REPORTED o CONFIRMED preservado.
- Comprobante PRIVATE solo por endpoint autenticado: partes o ADMIN con MFA y permiso de
  incidencia vigente del acuerdo; no basta el rol. QR solo buyer de ACCEPTED o dueño en
  gestión; ADMIN de comprobantes no recibe QR ni confirma por participantes.
- Sin IA/chat/pasarela/transferencia bancaria, nuevos plazos de negocio ni borrado de
  evidencias. Nuevos correos, producción/costos y T103 humano del Slice1 no se cierran aquí.

## Phase 1: Setup — preparar el incremento existente

**Goal**: Conservar el monorepo operativo y fijar herramientas/contratos antes de ampliar funciones.

**Independent Test / Checkpoint**: Instalación reproducible y baseline documentado; ningún recurso remoto o migración previa modificado.

- [X] T001 Registrar baseline, scripts y riesgos del corte en `specs/002-acuerdos-pagos-p2p/validation.md`, leyendo `plan.md`, `spec.md`, contratos y migraciones 0001–0005; distinguir pruebas previas de nuevas sin resultados inventados.

- [X] T002 Preparar inclusión de tests Slice2 en `apps/api/vitest.config.ts`, `apps/web/vitest.config.ts` y `playwright.config.ts`, preservando aislamiento Workers/D1/R2 y servidor Vite del usuario; no usar passWithNoTests.

- [X] T003 Fijar `pdf-lib@1.17.1` en `apps/api/package.json` y `package-lock.json`, verificar ESM/runtime Workers y presupuesto del bundle con un fixture, manteniendo dependencia fuera del núcleo según research R06.

- [X] T004 Crear `apps/api/tests/support/slice2-fixture.ts` con actores buyer/seller/tercero/ADMIN MFA, builders de operaciones válidas, avisos y asignación sintética revocable; derivar de fixture actual y respetar constraints, sin datos reales ni secretos en logs.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 2: Foundational — migración, seguridad y coordinación

**Goal**: Completar infraestructura bloqueante de todas las historias, sin fingir métodos de negocio exitosos.

**Independent Test / Checkpoint**: 0006 funciona desde limpio y con historia previa; rutas privadas comunes, UoW y eventos revocables cumplen guardas/rollback.

- [X] T005 Escribir primero pruebas de preflight, columnas, FK, datos legado y rechazo de SQL inválido en `apps/api/tests/integration/slice2-migration.test.ts` contra 0001–0006, incluyendo índices únicos que deben detener duplicados sin borrar historia.

- [X] T006 Crear el tramo M04 de `apps/api/migrations/0006_slice2_operations.sql`: columnas nuevas de requests/cancellations y guardas según `contracts/migration-0006.md`; mantener 0001–0005 byte a byte, no clasificar cancelación legado como MUTUAL. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_requests.lock_version`, `agreements_cancellations.mode`, `agreements_cancellations.lock_version`, `agreements_cancellations.agreement_version`, `agreements_cancellations.agreement_lock_snapshot`, `agreements_cancellations.payment_lock_snapshot`, `agreements_cancellations.payment_status_snapshot`, `agreements_cancellations.source_report_version`, `agreements_cancellations.source_amount_cents`, `agreements_operation_guards.operation_id`, `agreements_operation_guards.agreement_id`, `agreements_operation_guards.request_id`, `agreements_operation_guards.actor_id`, `agreements_operation_guards.actor_session_id`, `agreements_operation_guards.actor_auth_version`, `agreements_operation_guards.action`, `agreements_operation_guards.expected_agreement_version`, `agreements_operation_guards.expected_request_version`, `agreements_operation_guards.expected_payment_version`, `agreements_operation_guards.expected_report_version`, `agreements_operation_guards.target_version`, `agreements_operation_guards.target_id`, `agreements_operation_guards.created_at`.

- [X] T007 Añadir el tramo M05/media a `apps/api/migrations/0006_slice2_operations.sql`, con columnas/snapshots, links de medios privados y refund events según contrato; incluir backfill solo determinista y fallo explícito para ambigüedad, sin reconstruir por renombrar estados. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_details.qr_media_id`, `payments_details.lock_version`, `payments_details.updated_at`, `payments_records.confirmed_report_version`, `payments_reports.payment_details_id`, `payments_reports.details_version`, `payments_reports.details_snapshot_encrypted`, `payments_reports.snapshot_key_version`, `payments_reports.clarification`, `payments_refunds.lock_version`, `payments_refunds.source_report_version`, `payments_refunds.source_payment_status`, `payments_refunds.cancelled_agreement_version`, `media_objects.visibility`, `payments_media_links.media_id`, `payments_media_links.purpose`, `payments_media_links.agreement_id`, `payments_media_links.payment_details_id`, `payments_media_links.created_at`, `payments_refund_events.id`, `payments_refund_events.refund_id`, `payments_refund_events.event_type`, `payments_refund_events.actor_id`, `payments_refund_events.created_at`.

- [X] T008 Completar índices y triggers de `apps/api/migrations/0006_slice2_operations.sql` para actor/estado/versionado, pagos/entrega, cancelación/devolución, inmutabilidad y PRIVATE; cubrir la tabla de invariantes de `contracts/migration-0006.md` y mantener gates RECEIVED de tutorías, sin BEGIN manual.

- [X] T009 Aplicar 0006 con `npm run db:migrate --workspace apps/api` solo en D1 local después de preflight y guardar comprobaciones foreign_key_check/quick_check, conservación de ids/conteos y resultado de tests en `specs/002-acuerdos-pagos-p2p/validation.md`; detener ante datos ambiguos.

- [X] T010 Definir contratos HTTP Zod/DTO de 31 operaciones en `packages/contracts/src/agreements.ts`, `packages/contracts/src/payments.ts` y `packages/contracts/src/operations.ts` desde `contracts/openapi.json`; enums HTTP conservan CONFIRMED y REFUNDED separados, entradas estrictas sin actor libre. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `Pagination.page`, `Pagination.pageSize`, `Pagination.total`, `Pagination.totalPages`.

- [X] T011 [P] Escribir pruebas de protección de nuevas familias y regresión /me en `apps/api/tests/integration/slice2-session.test.ts`: JWT/sesión revocada, cuenta restringida, Origin/CSRF, rol manipulado y ausencia de middleware, antes de extraerlo.

- [X] T012 Extraer `apps/api/src/platform/http/session-middleware.ts` reutilizando authenticate/checkCsrf de users; montar explícitamente /requests, /agreements y /payments además de /me, preservar cookie HttpOnly y mapear errores sin detalles privados.

- [X] T013 Definir comandos puros y puertos UoW/participantes/lectores en `apps/api/src/modules/agreements/application/public-contracts.ts`, `apps/api/src/modules/payments/application/public-contracts.ts` y sus `application/public-contracts.ts`, sin SDK/SQL ni imports privados, conforme `contracts/interfaces.md`.

- [X] T014 [P] Escribir primero tests de rollback, cero-filas, race y replay en `apps/api/tests/integration/slice2-unit-of-work.test.ts`, usando builders sintéticos válidos y fallo de sentencia intermedia; no atribuir atomicidad a mocks.

- [X] T015 Implementar `apps/api/src/platform/infrastructure/d1-operation-unit-of-work.ts` con builders inyectados, primary/guardas que abortan, batch único y CAS del lock común exactamente una vez; no get+update desprotegido ni SQL en application.

- [X] T016 Implementar participante de idempotencia y auditoría en `apps/api/src/modules/administration/infrastructure/d1-operation-support.ts`; comparar hash, persistir solo referencia del resultado y reautorizar replay, sin guardar cuerpos financieros. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `administration_idempotency_keys.actor_id`, `administration_idempotency_keys.operation`, `administration_idempotency_keys.request_key`, `administration_idempotency_keys.request_hash`, `administration_idempotency_keys.status_code`, `administration_idempotency_keys.response_json`, `administration_idempotency_keys.created_at`, `administration_audit_entries.id`, `administration_audit_entries.actor_id`, `administration_audit_entries.action`, `administration_audit_entries.entity_type`, `administration_audit_entries.entity_id`, `administration_audit_entries.metadata_json`, `administration_audit_entries.created_at`.

- [X] T017 Implementar participante de evento/aviso en `apps/api/src/modules/notifications/infrastructure/d1-operation-events.ts`, atómico con negocio y destinatarios autorizados; no nuevas plantillas de correo ni cuentas/comprobantes en payload. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `notifications_events.id`, `notifications_events.event_type`, `notifications_events.aggregate_type`, `notifications_events.aggregate_id`, `notifications_events.payload_json`, `notifications_events.created_at`, `notifications_events.published_at`, `notifications_notifications.id`, `notifications_notifications.event_id`, `notifications_notifications.user_id`, `notifications_notifications.type`, `notifications_notifications.target_path`, `notifications_notifications.created_at`, `notifications_notifications.read_at`.

- [X] T018 Exponer ListingReader público y adaptador en `apps/api/src/modules/catalog/application/listing-reader.ts` y `apps/api/src/modules/catalog/infrastructure/d1-listing-reader.ts`; oferta vigente/propietario verificables en guardas, sin repositorio privado importado por M04.

- [X] T019 [P] Crear `apps/web/tests/operation-client.test.ts` para idempotencia por envío, Blob privado y destinos internos permitidos, con fallo de red/401/409 y limpieza de URLs al cerrar/cambiar cuenta.

- [X] T020 Ampliar `apps/web/src/app/api-client.ts`, `apps/web/src/app/session.tsx` y `apps/web/src/app/router.tsx` con cliente mutante idempotente, descarga Blob y allowlist returnTo de nuevas rutas; mantener drafts/CSRF en memoria y revocar URLs privadas al logout.

- [X] T021 Cablear contratos/builder factories y middleware en `apps/api/src/composition.ts`, manteniendo ocho módulos y error mapping; conectar solo implementaciones reales y permitir extender métodos por historia, sin stub de éxito para operaciones futuras.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 3: US1 — Solicitar y resolver interés (P1, MVP)

**Goal**: Enviar solicitud estructurada y resolverla por propietario con aviso, sin chat ni pago.

**Independent Test / Checkpoint**: Con dos cuentas/oferta fixture, solicitar→CONTINUE o REJECTED; propia/retirada/actor ajeno se rechaza y replay no duplica.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T022 [P] [US1] Escribir tests unitarios de solicitud, propiedad, disponibilidad y resolución terminal en `apps/api/tests/domain/operation-request.test.ts`.

- [X] T023 [P] [US1] Escribir contratos e integración de create/list/get/decision en `apps/api/tests/contracts/slice2-requests.test.ts` y `apps/api/tests/integration/operation-requests.test.ts`, con retirada concurrente, CAS/retry y aviso atómico.

- [X] T024 [US1] Implementar entidad/reglas puras en `apps/api/src/modules/agreements/domain/request.ts`, participantes derivados y decisiones sin conversación. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_requests.id`, `agreements_requests.listing_id`, `agreements_requests.buyer_id`, `agreements_requests.seller_id`, `agreements_requests.status`, `agreements_requests.created_at`, `agreements_requests.resolved_at`, `agreements_requests.lock_version`.

- [X] T025 [US1] Implementar solicitar/listar/obtener/resolver en `apps/api/src/modules/agreements/application/agreements-service.ts` mediante puertos y comandos idempotentes; CONTINUE no crea aceptación ni reserva.

- [X] T026 [US1] Implementar consultas propias/paginadas y lookup en `apps/api/src/modules/agreements/infrastructure/d1-agreements-repository.ts`, parametrizadas y sin fuga a terceros.

- [X] T027 [US1] Implementar builder de creación/resolución en `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts`, con guardas de oferta/actor/lock y eventos/auditoría en UoW.

- [X] T028 [US1] Montar las cuatro operaciones de solicitudes en `apps/api/src/modules/agreements/presentation/routes.ts` y enlazar composición; DTO/errores/allowedActions según contrato.

- [X] T029 [US1] Crear `apps/web/src/features/agreements/RequestDialog.tsx` y CTA “Solicitar acuerdo” en `apps/web/src/features/catalog/ListingDetailPage.tsx`, con login/returnTo, oferta propia/retirada y envío explícito protegido contra doble clic.

- [X] T030 [US1] Crear `apps/web/src/features/agreements/RequestPage.tsx` y pestaña solicitudes en `apps/web/src/features/agreements/OperationsInbox.tsx`, enlazando `apps/web/src/app/router.tsx`; comprador/vendedor y resolución solo del propietario.

- [X] T031 [US1] Cubrir CTA, permisos, vacío/carga/error/reintento y 409 de solicitudes en `apps/web/tests/operation-requests.test.tsx`.

- [X] T032 [US1] Añadir recorrido de dos actores y visitante en `e2e/slice2-requests.spec.ts`; ejecutar sus suites y tsc afectados, registrar resultados reales en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 4: US2 — Versionar y aceptar condiciones (P1)

**Goal**: Conservar versiones y consentimientos separados; solo ambas aceptaciones vigentes habilitan ACCEPTED.

**Independent Test / Checkpoint**: Solicitud CONTINUE fixture; v1/v2 con aceptaciones cruzadas y carrera de última aceptación/versionado nunca habilitan cobro incorrecto.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T033 [P] [US2] Escribir tests unitarios de versión nueva que invalida elegibilidad anterior sin borrar aceptaciones, dos consentimientos vigentes e inmutabilidad de participantes en `apps/api/tests/domain/agreement-versions.test.ts`.

- [X] T034 [P] [US2] Escribir contratos e integración de las cinco operaciones de condiciones/detalle en `apps/api/tests/contracts/slice2-agreements.test.ts` y `apps/api/tests/integration/agreement-versions.test.ts`, con FK diferida, un acuerdo por solicitud y versión/aceptación concurrentes.

- [X] T035 [US2] Implementar agregado puro en `apps/api/src/modules/agreements/domain/agreement.ts`, estado, participantes y control de lock común. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_agreements.id`, `agreements_agreements.request_id`, `agreements_agreements.listing_id`, `agreements_agreements.buyer_id`, `agreements_agreements.seller_id`, `agreements_agreements.status`, `agreements_agreements.current_version`, `agreements_agreements.lock_version`, `agreements_agreements.created_at`, `agreements_agreements.updated_at`.

- [X] T036 [US2] Implementar versión inmutable y conversión de plazo/importe en `apps/api/src/modules/agreements/domain/agreement.ts` sin runtime externo. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_versions.agreement_id`, `agreements_versions.version`, `agreements_versions.amount_cents`, `agreements_versions.currency`, `agreements_versions.conditions`, `agreements_versions.due_at`, `agreements_versions.created_by`, `agreements_versions.created_at`.

- [X] T037 [US2] Implementar consentimiento por participante/versión en `apps/api/src/modules/agreements/domain/agreement.ts`, sin herencia ni aceptación implícita al proponer. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_acceptances.agreement_id`, `agreements_acceptances.version`, `agreements_acceptances.user_id`, `agreements_acceptances.accepted_at`.

- [X] T038 [US2] Implementar creación de primeras condiciones y lecturas de detalle/versiones en `apps/api/src/modules/agreements/application/agreements-service.ts`, con primera versión+entrega+pago en UoW.

- [X] T039 [US2] Añadir proponer versión y aceptar vigente a `apps/api/src/modules/agreements/application/agreements-service.ts`; rechazar antigua, terminal o participante ajeno y serializar mediante expectedVersion.

- [X] T040 [US2] Implementar inicialización de pago UNREPORTED en `apps/api/src/modules/payments/infrastructure/d1-payment-mutations.ts`, fragmento de propietario M05 para crear acuerdo y mapeo SQL/domain sin cambiar estados heredados. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_records.id`, `payments_records.agreement_id`, `payments_records.receiver_id`, `payments_records.status`, `payments_records.received_by`, `payments_records.received_at`, `payments_records.lock_version`, `payments_records.created_at`, `payments_records.confirmed_report_version`.

- [X] T041 [US2] Implementar consultas de detalle/versiones y proyecciones legado en `apps/api/src/modules/agreements/infrastructure/d1-agreements-repository.ts`, sin inferir consentimientos históricos.

- [X] T042 [US2] Implementar builders de primer acuerdo, nueva versión y aceptación en `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts`, FK diferida, CAS, gate conjunto y eventos únicos.

- [X] T043 [US2] Montar createAgreement/getAgreement/listVersions/proposeVersion/acceptVersion en `apps/api/src/modules/agreements/presentation/routes.ts`, distinguiendo versión de condiciones y lock; conectar composición.

- [X] T044 [US2] Crear seguimiento base con badges independientes y acciones vigentes en `apps/web/src/features/agreements/AgreementPage.tsx` y ruta /acuerdos/:id.

- [X] T045 [US2] Crear `apps/web/src/features/agreements/VersionEditor.tsx` para v1/nuevas condiciones con soles exactos, plazo y borrador conservado ante conflicto.

- [X] T046 [US2] Crear `apps/web/src/features/agreements/VersionComparison.tsx` e historial de condiciones, “Aceptar versión N” explícito y consentimientos de ambos, sin reenviar aceptación al recargar 409.

- [X] T047 [US2] Probar primera/segunda aceptación, cambio de versión, comparador móvil y borrador ante 409 en `apps/web/tests/agreement-versions.test.tsx`.

- [X] T048 [US2] Añadir recorrido de dos contextos y recarga directa en `e2e/slice2-agreements.spec.ts`; ejecutar suites de US2 y registrar tsc/resultados en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 5: US3 — Instrucciones, QR y base privada de archivos (P1)

**Goal**: Gestionar medios propios y consultar instrucciones solo como comprador de ACCEPTED; preparar medios financieros reutilizables sin hacerlos públicos.

**Independent Test / Checkpoint**: Fixtures de acuerdo pendiente/aceptado/cancelado; buyer/owner/tercero/ADMIN prueban QR, descarga proof contextual, bytes y snapshots del medio.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T049 [P] [US3] Escribir pruebas puras de medios, gate de instrucciones/QR y clasificación de archivo privado en `apps/api/tests/domain/payment-details.test.ts` y `apps/api/tests/domain/evidence-policy.test.ts`, incluidos tamaños límite y roles.

- [X] T050 [P] [US3] Escribir contratos e integración de medios y archivos en `apps/api/tests/contracts/slice2-payment-details.test.ts` y `apps/api/tests/integration/financial-media.test.ts`: MIME engañoso, PDF truncado/cifrado, JFIF real, acceso ajeno/revocado y ADMIN sin MFA.

- [X] T051 [US3] Implementar reglas de medios de cobro en `apps/api/src/modules/payments/domain/payment.ts`, validación de entrada antes de cifrar y edición/desactivación con CAS. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_details.id`, `payments_details.owner_id`, `payments_details.method`, `payments_details.holder_name`, `payments_details.destination_encrypted`, `payments_details.key_version`, `payments_details.active`, `payments_details.created_at`, `payments_details.qr_media_id`, `payments_details.lock_version`, `payments_details.updated_at`.

- [X] T052 [US3] Implementar política pura de propósito, privacidad, tamaño y acceso en `apps/api/src/modules/payments/domain/payment.ts`, separada del inspector de bytes e imágenes públicas. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `media_objects.context`, `media_objects.content_type`, `media_objects.size_bytes`, `media_objects.visibility`, `payments_media_links.purpose`, `payments_media_links.agreement_id`, `payments_media_links.payment_details_id`.

- [X] T053 [US3] Implementar lector de autorización en `apps/api/src/modules/trust/application/agreement-evidence-grant-reader.ts` y `apps/api/src/modules/trust/infrastructure/d1-agreement-evidence-grants.ts`, permiso activo/justificado a incidencia del acuerdo y ADMIN MFA; no CRUD/autovinculación. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `trust_incidents.id`, `trust_incidents.target_agreement_id`, `trust_incident_access.incident_id`, `trust_incident_access.user_id`, `trust_incident_access.granted_by`, `trust_incident_access.justification`, `trust_incident_access.granted_at`, `trust_incident_access.revoked_at`.

- [X] T054 [US3] Implementar inspección estructural PDF en `apps/api/src/modules/payments/infrastructure/pdf-inspector.ts` según research R06 y comprobar runtime/bundle Workers; no anunciar antivirus/sanitización.

- [X] T055 [US3] Implementar almacenamiento privado en `apps/api/src/modules/payments/infrastructure/r2-evidence-storage.ts`, reutilizando inspector JPEG/JFIF/PNG/WebP, metadata PRIVATE y hash real; no ACL nativa ficticia, URL pública o borrado automático. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `media_objects.sha256`, `media_objects.object_key`.

- [X] T056 [US3] Implementar repositorio de staging/claim/contexto en `apps/api/src/modules/payments/infrastructure/d1-payments-repository.ts`, validando operación/owner/purpose y link privado dentro del UoW; fallos D1 tras put dejan objetos privados. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `media_objects.id`, `media_objects.owner_id`, `media_objects.object_key`, `media_objects.context`, `media_objects.content_type`, `media_objects.size_bytes`, `media_objects.state`, `media_objects.claimed_entity_id`, `media_objects.claimed_at`, `media_objects.abandoned_at`, `media_objects.created_at`, `media_objects.visibility`, `media_objects.sha256`, `payments_media_links.media_id`, `payments_media_links.purpose`, `payments_media_links.agreement_id`, `payments_media_links.payment_details_id`, `payments_media_links.created_at`.

- [X] T057 [US3] Implementar casos de uso StageFinancialMedia/PreviewOwnFinancialMedia/GetPrivateEvidence en `apps/api/src/modules/payments/application/financial-media-service.ts`; dueño solo preview, proofs CLAIMED para partes o ADMIN vinculado y nunca QR por endpoint evidence.

- [X] T058 [US3] Montar uploadFinancialMedia/previewOwnFinancialMedia/downloadEvidence en `apps/api/src/modules/payments/presentation/routes.ts`, multipart acotado, archivo único, CSRF/idempotencia, no-store/nosniff y PDF attachment; denegar antes de leer R2.

- [X] T059 [US3] Implementar repo de medios, QR y cifrado de instrucciones en `apps/api/src/modules/payments/infrastructure/d1-payments-repository.ts`, Cipher inyectado y mutaciones del dueño sin borrar historia.

- [X] T060 [US3] Implementar gestión propia y lectura aceptada de instrucciones/QR en `apps/api/src/modules/payments/application/payments-service.ts`, sin devolver secretos desde listados públicos o al ADMIN.

- [X] T061 [US3] Montar las seis operaciones de medios/QR en `apps/api/src/modules/payments/presentation/routes.ts` y composición, con reautorización por cada descarga y verificación del medio activo de ese vendedor.

- [X] T062 [US3] Crear `apps/web/src/features/payments/EvidenceUploader.tsx` separado de ImageUploader para JPG/JFIF/PNG/WebP/PDF, y `apps/web/src/features/payments/PrivateEvidence.tsx` con Blob autenticado y revocación; QR usa modo imagen sin PDF.

- [X] T063 [US3] Crear `apps/web/src/features/payments/PaymentMethodsPage.tsx`, edición/QR/desactivación y ruta /medios-de-cobro en `apps/web/src/app/router.tsx`; nunca pedir credenciales bancarias.

- [X] T064 [US3] Integrar instrucciones/QR solo para buyer de ACCEPTED en `apps/web/src/features/agreements/AgreementPage.tsx`, sin precargarlos ocultos antes de aceptación o mostrarlos al ADMIN.

- [X] T065 [US3] Probar uploader PDF/JFIF, rechazo por tamaño/QR-PDF, gates y limpieza de Blob en `apps/web/tests/payment-details.test.tsx` y `apps/web/tests/private-evidence.test.tsx`.

- [X] T066 [US3] Añadir recorrido de gestión y acceso privado en `e2e/slice2-payment-details.spec.ts`; ejecutar suites US3/tsc y registrar resultados en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 6: US4 — Reportar, observar, aclarar y confirmar dinero (P1)

**Goal**: Conservar revisiones/evidencias y aceptar solo confirmación manual del receptor vigente.

**Independent Test / Checkpoint**: Con acuerdo ACCEPTED fixture, ejecutar reporte→observación→aclaración→confirmación; no alterar entrega; snapshot permanece tras editar medio y terceros no leen proofs.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T067 [P] [US4] Escribir pruebas puras de estados/revisiones/importe discrepante y confirmación de receptor en `apps/api/tests/domain/payment-reports.test.ts`.

- [X] T068 [P] [US4] Escribir contratos e integración en `apps/api/tests/contracts/slice2-payments.test.ts` y `apps/api/tests/integration/payment-reports.test.ts`, con propiedad de evidence, snapshot, reintentos y confirmar vs observar/clarificar concurrentes.

- [X] T069 [US4] Implementar agregado puro y mapeo conceptual de dinero en `apps/api/src/modules/payments/domain/payment.ts`; un reporte no acredita recepción ni modifica entrega. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_records.status`, `payments_records.receiver_id`, `payments_records.received_by`, `payments_records.received_at`, `payments_records.confirmed_report_version`.

- [X] T070 [US4] Implementar revisión inmutable en `apps/api/src/modules/payments/domain/payment.ts`, referencia del medio/snapshot y aclaración sin borrar anteriores. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_reports.payment_id`, `payments_reports.report_version`, `payments_reports.reporter_id`, `payments_reports.amount_cents`, `payments_reports.method`, `payments_reports.paid_at`, `payments_reports.reference`, `payments_reports.evidence_id`, `payments_reports.created_at`, `payments_reports.payment_details_id`, `payments_reports.details_version`, `payments_reports.details_snapshot_encrypted`, `payments_reports.snapshot_key_version`, `payments_reports.clarification`, `payments_events.id`, `payments_events.payment_id`, `payments_events.event_type`, `payments_events.actor_id`, `payments_events.report_version`, `payments_events.reason`, `payments_events.created_at`.

- [X] T071 [US4] Implementar ReportPayment/ClarifyPayment en `apps/api/src/modules/payments/application/payments-service.ts`, medio/versión vigentes, evidencia propia y comando de claim+revisión N+1+evento en UoW.

- [X] T072 [US4] Añadir ObservePayment/ConfirmPayment a `apps/api/src/modules/payments/application/payments-service.ts`, receptor real y revisión vigente; no confirmar automáticamente por archivo ni después de cancelación.

- [X] T073 [US4] Implementar consulta financiera propia y snapshots cifrados en `apps/api/src/modules/payments/infrastructure/d1-payments-repository.ts`, lectura legado explícita y sin reconstruir destino histórico desde medio actual.

- [X] T074 [US4] Completar builders de reporte/clarificación/observación/confirmación en `apps/api/src/modules/payments/infrastructure/d1-payment-mutations.ts`, lock pago+acuerdo, actor/fecha/revisión, claim y gate de estado atómicos.

- [X] T075 [US4] Montar getPayment/reportOrClarifyPayment/confirmPayment/observePayment en `apps/api/src/modules/payments/presentation/routes.ts`, validación de campos, mapeo SQL RECEIVED→CONFIRMED y no-store; conectar composición.

- [X] T076 [US4] Crear `apps/web/src/features/payments/PaymentReportForm.tsx` para monto/fecha/medio/referencia/prueba y aclaración; preservar idempotencyKey del mismo envío y pedir revisión tras cambio de medio/409.

- [X] T077 [US4] Crear `apps/web/src/features/payments/PaymentReviewPanel.tsx` con historial de revisiones, observación motivada y “Confirmar dinero recibido” solo del receptor; distinguir importe acordado/reportado/confirmado.

- [X] T078 [US4] Integrar paneles e historia de comprobantes en `apps/web/src/features/agreements/AgreementPage.tsx`, manteniendo badges y sin optimismo de hechos financieros.

- [X] T079 [US4] Probar estados, snapshots obsoletos, doble clic y drafts/401/409 en `apps/web/tests/payment-reports.test.tsx`.

- [X] T080 [US4] Añadir recorrido completo de revisión y acceso negativo a archivos en `e2e/slice2-payments.spec.ts`; ejecutar suites/tsc y registrar evidencias en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 7: US5 — Cumplimiento, recepción y cierre explícito (P1)

**Goal**: Confirmar hechos de entrega por actores distintos y completar solo con las tres condiciones reales.

**Independent Test / Checkpoint**: Fixtures con todas las combinaciones: ausencia de cualquiera bloquea COMPLETED, confirmar dinero no confirma entrega y seller no recibe por buyer.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T081 [P] [US5] Escribir pruebas unitarias del predicado de elegibilidad de cierre y transiciones de entrega en `apps/api/tests/domain/agreement-completion.test.ts`, sin inferencia por silencio o tiempo.

- [X] T082 [P] [US5] Escribir contratos e integración de fulfillment/receipt/completion en `apps/api/tests/contracts/slice2-delivery.test.ts` y `apps/api/tests/integration/agreement-completion.test.ts`, doble completar, cancelado y condiciones concurrentes.

- [X] T083 [US5] Implementar reglas puras de entrega/recepción en `apps/api/src/modules/agreements/domain/agreement.ts` y elegibilidad conjunta en `apps/api/src/modules/agreements/domain/agreement.ts`; cierre explícito conforme FR-015. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_deliveries.agreement_id`, `agreements_deliveries.fulfilled_by`, `agreements_deliveries.fulfilled_at`, `agreements_deliveries.received_by`, `agreements_deliveries.received_at`.

- [X] T084 [US5] Implementar ReportFulfillment/ConfirmReceipt en `apps/api/src/modules/agreements/application/agreements-service.ts` y CompleteAgreement en `apps/api/src/modules/agreements/application/agreements-service.ts`, con PaymentStatusReader y comando coordinado, sin finalizar por un solo hecho.

- [X] T085 [US5] Añadir builders de entrega/recepción/cierre a `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts`, revalidación conjunta de dinero y aceptación, lock común y eventos únicos.

- [X] T086 [US5] Montar reportFulfillment/confirmReceipt/completeAgreement en `apps/api/src/modules/agreements/presentation/routes.ts`, permisos por participación y conflictos neutrales.

- [X] T087 [US5] Crear `apps/web/src/features/agreements/DeliveryPanel.tsx` y conectarlo a `apps/web/src/features/agreements/AgreementPage.tsx`, acciones de cada parte y “Completar operación” solo elegible.

- [X] T088 [US5] Probar badges independientes, permisos y cierre incompleto/terminal en `apps/web/tests/agreement-completion.test.tsx`.

- [X] T089 [US5] Añadir recorrido de recepción y cierre en `e2e/slice2-completion.spec.ts`; ejecutar suites/tsc y registrar resultado en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 8: US6 — Cancelación, anulación mutua y reembolso (P2)

**Goal**: Aplicar políticas aprobadas y cerrar una devolución total por confirmación del comprador, conservando pago y entrega.

**Independent Test / Checkpoint**: Fixtures pendientes/aceptados con pagos REPORTED/CONFIRMED; cancelar unilateral permitido o proponer mutua, devolver y confirmar REFUNDED sin alterar pago original.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T090 [P] [US6] Escribir tests unitarios de cancelación unilateral, propuesta MUTUAL y snapshot obsoleto en `apps/api/tests/domain/agreement-cancellation.test.ts`.

- [X] T091 [P] [US6] Escribir tests unitarios de una devolución total, referencia fijada y recepción exclusiva buyer en `apps/api/tests/domain/payment-refund.test.ts`.

- [X] T092 [P] [US6] Escribir contratos de las cuatro operaciones y pruebas D1 de cancelación/devolución en `apps/api/tests/contracts/slice2-refunds.test.ts` y `apps/api/tests/integration/cancellations-refunds.test.ts`, incluyendo cancelar vs confirmar/entregar, mutua obsoleta y doble confirmar devolución.

- [X] T093 [US6] Implementar reglas puras en `apps/api/src/modules/agreements/domain/cancellation.ts`, motivo, actor distinto para MUTUAL y conservación de snapshots/historia; no anular COMPLETED. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `agreements_cancellations.id`, `agreements_cancellations.agreement_id`, `agreements_cancellations.requested_by`, `agreements_cancellations.reason`, `agreements_cancellations.status`, `agreements_cancellations.resolved_by`, `agreements_cancellations.created_at`, `agreements_cancellations.resolved_at`, `agreements_cancellations.mode`, `agreements_cancellations.lock_version`, `agreements_cancellations.agreement_version`, `agreements_cancellations.agreement_lock_snapshot`, `agreements_cancellations.payment_lock_snapshot`, `agreements_cancellations.payment_status_snapshot`, `agreements_cancellations.source_report_version`, `agreements_cancellations.source_amount_cents`.

- [X] T094 [US6] Implementar devolución total pura en `apps/api/src/modules/payments/domain/payment.ts`, legado de solo lectura e independencia de REFUNDED frente al pago original. Restricciones: [data-model.md#campos-canonicos](data-model.md#campos-canonicos), `payments_refunds.id`, `payments_refunds.payment_id`, `payments_refunds.amount_cents`, `payments_refunds.reason`, `payments_refunds.status`, `payments_refunds.evidence_id`, `payments_refunds.reported_by`, `payments_refunds.confirmed_by`, `payments_refunds.created_at`, `payments_refunds.confirmed_at`, `payments_refunds.lock_version`, `payments_refunds.source_report_version`, `payments_refunds.source_payment_status`, `payments_refunds.cancelled_agreement_version`, `payments_refund_events.id`, `payments_refund_events.refund_id`, `payments_refund_events.event_type`, `payments_refund_events.actor_id`, `payments_refund_events.created_at`.

- [X] T095 [US6] Implementar CancelUnilateral/ProposeMutualCancellation/DecideMutualCancellation en `apps/api/src/modules/agreements/application/agreements-service.ts`, fijando referencia de pago al cancelar y sin bloquear automáticamente hechos al proponer.

- [X] T096 [US6] Implementar ReportRefund/ConfirmRefund en `apps/api/src/modules/payments/application/payments-service.ts`, evidencia privada, vendedor informa/comprador recibe, sin exigir confirmar previamente un pago REPORTED.

- [X] T097 [US6] Implementar repositorio/builders de cancelación en `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts` y lectura en `apps/api/src/modules/agreements/infrastructure/d1-agreements-repository.ts`, guardas del snapshot y transición atómica del acuerdo.

- [X] T098 [US6] Implementar repo/builders de devolución en `apps/api/src/modules/payments/infrastructure/d1-payment-mutations.ts` y `apps/api/src/modules/payments/infrastructure/d1-payments-repository.ts`, unicidad por pago, claim de prueba, confirmación y eventos inmutables.

- [X] T099 [US6] Montar cancelOrPropose/decideCancellation en `apps/api/src/modules/agreements/presentation/routes.ts` y composición; no consentir por ambos ni resolver como ADMIN.

- [X] T100 [US6] Montar reportRefund/confirmRefund en `apps/api/src/modules/payments/presentation/routes.ts` y composición, SQL refund CONFIRMED→DTO REFUNDED, sin alterar payments_records.

- [X] T101 [US6] Crear `apps/web/src/features/agreements/CancellationPanel.tsx` con motivo, bloqueo unilateral explicado y propuesta/aceptación/rechazo MUTUAL de contraparte, sin reenviar automáticamente ante409.

- [X] T102 [US6] Crear `apps/web/src/features/payments/RefundPanel.tsx` para devolución total con comprobante y recepción buyer; integrar ambos paneles en `apps/web/src/features/agreements/AgreementPage.tsx` sin cambiar badges del pago original.

- [X] T103 [US6] Probar permisos, gates, evidencia, conflictos y pagoREPORTED+refundREFUNDED en `apps/web/tests/cancellations-refunds.test.tsx`.

- [X] T104 [US6] Añadir recorridos unilateral/mutua y devolución de pagoREPORTED/CONFIRMED en `e2e/slice2-refunds.spec.ts`; ejecutar suites/tsc y registrar resultados en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 9: US7 — Historial y bandeja autorizados (P2)

**Goal**: Consultar compras/ventas, estados y eventos propios con paginación, conservando historia privada.

**Independent Test / Checkpoint**: Operaciones entre varias cuentas y estados: cada una ve solo lo propio; terceros/ADMIN sin contexto no reciben detalle financiero y legado no se inventa.

Las tareas de pruebas preceden al código de esta historia. Integrar con historias previas
para producto; usar fixtures válidos para comprobar la historia sin depender de sus pantallas.

- [X] T105 [P] [US7] Escribir contratos/integración de listAgreements/getHistory y permisos de historia en `apps/api/tests/contracts/slice2-history.test.ts` y `apps/api/tests/integration/operation-history.test.ts`, empate de fecha/paginación y proyecciones legado.

- [X] T106 [US7] Completar consultas de bandeja/historia propia en `apps/api/src/modules/agreements/infrastructure/d1-agreements-repository.ts`, eventos por propietario y paginación estable; no incluir destinos, objectKey o archivos.

- [X] T107 [US7] Completar consultas de historia autorizada y legado/snapshots en `apps/api/src/modules/payments/infrastructure/d1-payments-repository.ts`, flags de origen/evidencia ausente y sin copiar instrucciones actuales.

- [X] T108 [US7] Implementar ListAgreements/GetHistory en `apps/api/src/modules/agreements/application/agreements-service.ts` mediante puertos públicos y mapping allowlist de eventos, sin abrir procesos M03/M06/M08.

- [X] T109 [US7] Montar listAgreements/getHistory en `apps/api/src/modules/agreements/presentation/routes.ts`, validación de participación/filtros/páginas y composición.

- [X] T110 [US7] Completar tabs comprador/vendedor, filtros y paginación de `apps/web/src/features/agreements/OperationsInbox.tsx` e historia en `apps/web/src/features/agreements/AgreementPage.tsx`, con rutas directas y estados de vacío/error/denegación.

- [X] T111 [US7] Probar lectura propia, filtros, orden, flags legado y denegación sin exponer datos en `apps/web/tests/operation-history.test.tsx`.

- [X] T112 [US7] Añadir recorrido de bandeja/historia y acceso ajeno en `e2e/slice2-history.spec.ts`; ejecutar suites/tsc y registrar resultados en `specs/002-acuerdos-pagos-p2p/validation.md`.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Phase 10: Polish & Cross-Cutting — cierre verificable

**Goal**: Cerrar trazabilidad, seguridad, regresiones y ejecución local con evidencia real.

**Independent Test / Checkpoint**: Las31 operaciones están implementadas/probadas, todas las suites aplicables pasan y migración local verificada; evaluación humana separada de resultados automáticos.

- [X] T113 Verificar las31 parejas método/ruta, DTO e idempotency/CSRF/no-store contra `specs/002-acuerdos-pagos-p2p/contracts/openapi.json` en `apps/api/tests/contracts/slice2-coverage.test.ts`; ninguna ruta omitida o implementación RF fuera del corte.

- [X] T114 Ampliar `apps/api/tests/architecture/layers.test.ts` y `apps/api/tests/integration/slice2-security.test.ts` para SDK/SQL fuera del núcleo, roles, grantADMIN revocado y pruebas privadas nunca públicas/cacheadas; conservar regresión de catálogo/medios y triggers de tutorías.

- [X] T115 Revalidar migración0006 en D1 local desde limpio y con historia previa mediante `apps/api/tests/integration/slice2-migration.test.ts` y `npm run db:migrate --workspace apps/api`; guardar checks/conteos/rechazos reales en `specs/002-acuerdos-pagos-p2p/validation.md`, sin tocar recursos remotos.

- [X] T116 Actualizar `README.md`, `specs/002-acuerdos-pagos-p2p/quickstart.md`, `plan.md` y `validation.md` con comandos locales, migración, rutas, límites, trazabilidad RF/SC y políticas realmente implementadas; no declarar metas de producción ni consentimiento humano no medidos.

- [X] T117 Ejecutar `npm run typecheck` y confirmar tsc --noEmit de `apps/api/tsconfig.json`, `apps/web/tsconfig.app.json`, `apps/web/tsconfig.node.json`, `apps/web/tsconfig.test.json`, contratos y tooling; guardar cero errores en `specs/002-acuerdos-pagos-p2p/validation.md` antes de cerrar código.

- [X] T118 Ejecutar `npm run test:unit`, `npm run test:integration`, `npm run test:contracts` y `npm test` con suites API/web nuevas y regresión Slice1 en verde; registrar comandos y conteos reales en `specs/002-acuerdos-pagos-p2p/validation.md` sin omitir fallos.

- [X] T119 Ejecutar `npm run build` y `npm run test:e2e` con `playwright.config.ts`, dos actores y casos ADMIN, escritorio/360px/teclado, D1/R2 reales locales aislados; registrar resultados reales en `specs/002-acuerdos-pagos-p2p/validation.md`, sin desplegar por defecto.

- [ ] T120 Realizar evaluación real SC-006/SC-007 con10 participantes, consentimiento y datos sintéticos, tiempos/dificultades y reconocimiento de estados; registrar observaciones en `specs/002-acuerdos-pagos-p2p/validation.md`. Mantener pendiente si no hay participantes/resultados; no cerrar T103 del Slice1 ni sustituir por E2E.

- [X] T121 Revisar `specs/002-acuerdos-pagos-p2p/tasks.md` y `validation.md`, marcar solo trabajo ejecutado y comprobado, registrar pendientes humanos y verificar git diff --check; no modificar marcadores de checklists de requisitos desde implementación.

**Checkpoint**: No avanzar con fallos no resueltos de esta fase; ejecutar tsc en proyectos
afectados y suites de comportamiento aplicables. Las tareas sin `[P]` se realizan en orden.

---

## Dependencies & Execution Order

### Phase Dependencies

Setup precede a Foundational; Foundational completa es bloqueante para toda historia.
En Setup no paralelizar lockfile/config/fixture si comparten herramientas todavía incompletas.
En Foundation terminar esquema/preflight antes de apply y antes de fixtures financieros;
contratos antes de puertos/adaptadores; tests auth antes de middleware, tests UoW antes
de su adaptador, soporte de auditoría/eventos antes de componer mutaciones de negocio.
Las pruebas de fixture se ejecutan después de disponer de0006; no omitir constraints para sembrar.

### User Story Dependencies

```mermaid
flowchart TD
  Setup --> Foundation
  Foundation --> US1
  US1 --> US2
  US2 --> US3
  US3 --> US4
  US4 --> US5
  US4 --> US6
  US2 --> US7
  US5 --> Final
  US6 --> Final
  US7 --> Final
```

- US1 puede demostrarse sin acuerdos/pagos: es el MVP de solicitudes.
- US2 usa solicitudes CONTINUE; sus pruebas pueden sembrarlas sin ejecutar la UI de US1.
- US3 usa contexto de acuerdo del backend US2; prueba estados mediante fixtures, sin
  necesitar reporte real de US4. Sus medios privados soportan QR y proofs de estados preparados.
- US4 necesita instrucciones/medios privados US3 y acuerdo US2; no necesita entrega US5.
- US5 y US6 usan contexto/pagos US4. Sus pruebas preparan estados de entrega o cancelación
  sin depender del otro recorrido; en integración conservar orden de escritura de archivos comunes.
- US7 requiere lectores/proyecciones de US2, y completa historia de eventos según se añaden
  US3–US6. Su aceptación final usa todos los estados; no abrir procesos fuera de RF-22–40.
- Las ramas del diagrama no autorizan escrituras paralelas de `AgreementPage.tsx`,
  `d1-agreements-repository.ts`, `d1-payments-repository.ts`, rutas/composition o contratos.
  Serializar estos archivos; el orden por defecto es US1→US2→US3→US4→US5→US6→US7.

### Within Each User Story

Pruebas primero → modelos puros → casos de uso/puertos → adaptadores/guardas → Hono →
interfaz → pruebas UI/E2E → tsc y registro del checkpoint. Actor/estado se comprueban en
backend y dentro de las guardas, nunca solo ocultando botones. Los comandos financieros
no se reenvían automáticamente al reconciliar un409.

## Parallel Examples by User Story

Solo los grupos de tests siguientes se pueden redactar en paralelo al iniciar la fase
con Foundation y las dependencias de la historia completas. Importaciones de código
todavía faltante deben mostrar el fallo esperado; no se sustituyen por pruebas que no ejercitan reglas.

### Parallel Example: US1

- T022: Escribir tests unitarios de solicitud, propiedad, disponibilidad y resolución terminal en `apps/api/tests/domain/operation-request.test.ts`.
- T023: Escribir contratos e integración de create/list/get/decision en `apps/api/tests/contracts/slice2-requests.test.ts` y `apps/api/tests/integration/operation-requests.test.ts`, con retirada concurrente, CAS/retry y aviso atómico.

### Parallel Example: US2

- T033: Escribir tests unitarios de versión nueva que invalida elegibilidad anterior sin borrar aceptaciones, dos consentimientos vigentes e inmutabilidad de participantes en `apps/api/tests/domain/agreement-versions.test.ts`.
- T034: Escribir contratos e integración de las cinco operaciones de condiciones/detalle en `apps/api/tests/contracts/slice2-agreements.test.ts` y `apps/api/tests/integration/agreement-versions.test.ts`, con FK diferida, un acuerdo por solicitud y versión/aceptación concurrentes.

### Parallel Example: US3

- T049: Escribir pruebas puras de medios, gate de instrucciones/QR y clasificación de archivo privado en `apps/api/tests/domain/payment-details.test.ts` y `apps/api/tests/domain/evidence-policy.test.ts`, incluidos tamaños límite y roles.
- T050: Escribir contratos e integración de medios y archivos en `apps/api/tests/contracts/slice2-payment-details.test.ts` y `apps/api/tests/integration/financial-media.test.ts`: MIME engañoso, PDF truncado/cifrado, JFIF real, acceso ajeno/revocado y ADMIN sin MFA.

### Parallel Example: US4

- T067: Escribir pruebas puras de estados/revisiones/importe discrepante y confirmación de receptor en `apps/api/tests/domain/payment-reports.test.ts`.
- T068: Escribir contratos e integración en `apps/api/tests/contracts/slice2-payments.test.ts` y `apps/api/tests/integration/payment-reports.test.ts`, con propiedad de evidence, snapshot, reintentos y confirmar vs observar/clarificar concurrentes.

### Parallel Example: US5

- T081: Escribir pruebas unitarias del predicado de elegibilidad de cierre y transiciones de entrega en `apps/api/tests/domain/agreement-completion.test.ts`, sin inferencia por silencio o tiempo.
- T082: Escribir contratos e integración de fulfillment/receipt/completion en `apps/api/tests/contracts/slice2-delivery.test.ts` y `apps/api/tests/integration/agreement-completion.test.ts`, doble completar, cancelado y condiciones concurrentes.

### Parallel Example: US6

- T090: Escribir tests unitarios de cancelación unilateral, propuesta MUTUAL y snapshot obsoleto en `apps/api/tests/domain/agreement-cancellation.test.ts`.
- T091: Escribir tests unitarios de una devolución total, referencia fijada y recepción exclusiva buyer en `apps/api/tests/domain/payment-refund.test.ts`.
- T092: Escribir contratos de las cuatro operaciones y pruebas D1 de cancelación/devolución en `apps/api/tests/contracts/slice2-refunds.test.ts` y `apps/api/tests/integration/cancellations-refunds.test.ts`, incluyendo cancelar vs confirmar/entregar, mutua obsoleta y doble confirmar devolución.

### Parallel Example: US7

- T105: Escribir contratos/integración de listAgreements/getHistory y permisos de historia en `apps/api/tests/contracts/slice2-history.test.ts` y `apps/api/tests/integration/operation-history.test.ts`, empate de fecha/paginación y proyecciones legado.

No ejecutar en paralelo cambios del mismo archivo ni una implementación que dependa de
contratos/esquema aún incompletos. Estos ejemplos describen oportunidades, no obligación
de usar agentes adicionales.

## Matriz de cobertura HTTP

Cada operación tiene implementación responsable y suite por historia; el control transversal
de cobertura verifica las31 contra OpenAPI, no solo que los códigos HTTP sean correctos.

| OperationId                | Método y ruta relativa a /api/v1                                         | Tarea de implementación |
| -------------------------- | ------------------------------------------------------------------------ | ----------------------- |
| `listRequests`             | `GET /requests`                                                          | T028                    |
| `createRequest`            | `POST /requests`                                                         | T028                    |
| `getRequest`               | `GET /requests/{requestId}`                                              | T028                    |
| `decideRequest`            | `POST /requests/{requestId}/decision`                                    | T028                    |
| `createAgreement`          | `POST /requests/{requestId}/agreements`                                  | T043                    |
| `listAgreements`           | `GET /agreements`                                                        | T109                    |
| `getAgreement`             | `GET /agreements/{agreementId}`                                          | T043                    |
| `listVersions`             | `GET /agreements/{agreementId}/versions`                                 | T043                    |
| `proposeVersion`           | `POST /agreements/{agreementId}/versions`                                | T043                    |
| `acceptVersion`            | `POST /agreements/{agreementId}/acceptances`                             | T043                    |
| `reportFulfillment`        | `POST /agreements/{agreementId}/fulfillment`                             | T086                    |
| `confirmReceipt`           | `POST /agreements/{agreementId}/receipt`                                 | T086                    |
| `completeAgreement`        | `POST /agreements/{agreementId}/completion`                              | T086                    |
| `getHistory`               | `GET /agreements/{agreementId}/history`                                  | T109                    |
| `cancelOrPropose`          | `POST /agreements/{agreementId}/cancellations`                           | T099                    |
| `decideCancellation`       | `POST /agreements/{agreementId}/cancellations/{cancellationId}/decision` | T099                    |
| `listOwnPaymentDetails`    | `GET /me/payment-details`                                                | T061                    |
| `createPaymentDetails`     | `POST /me/payment-details`                                               | T061                    |
| `updatePaymentDetails`     | `PATCH /me/payment-details/{detailsId}`                                  | T061                    |
| `deactivatePaymentDetails` | `DELETE /me/payment-details/{detailsId}`                                 | T061                    |
| `getPaymentInstructions`   | `GET /agreements/{agreementId}/payment-details`                          | T061                    |
| `getAcceptedQr`            | `GET /agreements/{agreementId}/payment-details/{detailsId}/qr`           | T061                    |
| `getPayment`               | `GET /agreements/{agreementId}/payment`                                  | T075                    |
| `reportOrClarifyPayment`   | `POST /agreements/{agreementId}/payment-reports`                         | T075                    |
| `confirmPayment`           | `POST /payments/{paymentId}/confirmation`                                | T075                    |
| `observePayment`           | `POST /payments/{paymentId}/observation`                                 | T075                    |
| `reportRefund`             | `POST /agreements/{agreementId}/refunds`                                 | T100                    |
| `confirmRefund`            | `POST /payments/refunds/{refundId}/confirmation`                         | T100                    |
| `uploadFinancialMedia`     | `POST /payments/media`                                                   | T058                    |
| `previewOwnFinancialMedia` | `GET /me/payment-media/{mediaId}`                                        | T058                    |
| `downloadEvidence`         | `GET /agreements/{agreementId}/evidence/{mediaId}`                       | T058                    |

## Implementation Strategy

### MVP First — US1

Completar Setup+Foundation y US1; demostrar solicitud, bandeja y decisión autorizadas con
dos cuentas/oferta, rechazo de terceros e idempotencia. Esto no declara terminado el Slice2.
La entrega solicitada continúa con las seis historias restantes y las comprobaciones finales.

### Incremental Delivery

Añadir US2 (consentimiento) → US3 (instrucciones/privacidad) → US4 (dinero) → US5
(entrega/cierre) → US6 (cancelar/devolver) → US7 (historia completa). Cada incremento deja
verde la regresión existente y sus suites; no crear botones que simulen una capacidad futura.
No desplegar por defecto. La evaluación de participantes se mantiene separada del cierre
automático de código; si falta, informar pendientes, no fabricar un estado de aceptación.

## Resumen y criterios independientes

| Grupo                            | Tareas | Criterio independiente                                                                       |
| -------------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| Phase 1: Setup                   | 4      | Infraestructura y cierre con evidencia; sin fingir resultados de implementación.             |
| Phase 2: Foundational            | 17     | Infraestructura y cierre con evidencia; sin fingir resultados de implementación.             |
| Phase 3: US1                     | 11     | Solicitud/decisión propias y aviso sin chat; tercero y replay controlados.                   |
| Phase 4: US2                     | 16     | Versiones/aceptaciones vigentes; consentimientos antiguos no habilitan ACCEPTED.             |
| Phase 5: US3                     | 18     | Medios/QR detrás de ACCEPTED y proofs PRIVATE; vínculo ADMIN+MFA validado.                   |
| Phase 6: US4                     | 14     | Reporte/observación/clarificación/revisión manual, snapshots y entrega intacta.              |
| Phase 7: US5                     | 9      | Entrega de actor correcto y cierre explícito solo con las tres condiciones.                  |
| Phase 8: US6                     | 15     | Unilateral condicionada, mutua vigente, devolución total buyer-confirmada y pago preservado. |
| Phase 9: US7                     | 8      | Compras/ventas e historia propias, paginación y legado sin datos ajenos.                     |
| Phase 10: Polish & Cross-Cutting | 9      | Infraestructura y cierre con evidencia; sin fingir resultados de implementación.             |

**Total**: 121 tareas; 17 marcadas `[P]`;31 operacionesHTTP y183 campos canónicos con cita explícita en tareas implementadoras.

## Validación de la generación

Todos los IDs son únicos/secuenciales y las tareas se generaron con checkbox pendiente, etiqueta de
historia cuando corresponde y ruta de archivo concreta. Se comprobaron cobertura31/31,
citas exactas Entity.field y enlaces al modelo canónico. Ninguna tarea de implementación
se marca realizada por haberse generado este archivo. Checklists de requisitos permanecen
intactos; no existe `.specify/extensions.yml`, sin hooks de tareas registrados.
