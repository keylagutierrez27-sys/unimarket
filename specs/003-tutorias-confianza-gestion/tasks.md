---
description: 'Tareas ejecutables Slice 3 — Tutorías, confianza y gestión'
---

# Tasks: Slice 3 — Tutorías, confianza y gestión

**Input**: `specs/003-tutorias-confianza-gestion/`. **Prerequisites**: [plan](plan.md), [spec](spec.md), [research](research.md), [modelo](data-model.md), [HTTP/OpenAPI](contracts/api.md), [migración](contracts/migration-0007.md), [puertos](contracts/interfaces.md), [eventos](contracts/events.md), [Excel](contracts/reports.md), [UI](contracts/frontend.md), [quickstart](quickstart.md) y constitución vigente.

**Tests**: Solicitados expresamente: Vitest puro, Workers/D1/R2 reales, contratos, UI y Playwright. Escribir primero las pruebas de cada fase y observar el fallo pertinente antes de completar código. Un test redactado no es un test aprobado. La generación de XLSX real y SheetJS pertenecen a infraestructura; solo criterios/permisos/puertos puros se prueban en domain/application.

**Organization**: Ocho historias según spec (US1–US7 P1, US8 P2), base compartida y cierre. Los rótulos M06–M09 del pedido usan los módulos existentes tutoring/trust/notifications/administration (M03/M06/M07/M08 del PDF); no se crea un noveno módulo.

## Format: `[ID] [P?] [Story] Description`

Cada tarea tiene checkbox de estado, ID secuencial, [USn] solo en historia, ruta concreta y [P] solo para archivos distintos con prerrequisitos ya satisfechos. Las referencias Entity.field del [registro canónico](data-model.md#registro-de-campos-canonicos) son normativas; no reinterpretar nullable legado como permiso ni inventar datos para cumplir un CHECK. No marcar checklists de revisión desde implementación.

## Path Conventions

Rutas relativas a raíz: `apps/api`, `apps/web`, `packages/contracts`, `e2e`. Se reutilizan ocho módulos y cuatro capas; ningún SDK, SQL, Hono, Zod o SheetJS en domain/application. La composición inyecta adapters/participantes del dueño. Los artefactos son tareas futuras: no código implementado, migración aplicada, tests verdes ni despliegue. Todas las tareas con código exigen `tsc --noEmit` en proyectos afectados antes de cerrarse. Los nombres de archivo pueden consolidarse solo actualizando antes las referencias y preservando responsabilidades.


## Phase 1: Setup compartido

**Goal**: Preparar baseline, herramientas y fixtures sin alterar reglas vigentes.

**Independent Test / Checkpoint**: Registrar resultados reales y preservar servidores/local secrets; no ejecutar despliegue.

- [X] T001 Registrar baseline, alcance, hashes0001–0006 y riesgos en `specs/003-tutorias-confianza-gestion/validation.md`; distinguir la evidencia S2 de resultados nuevos, mantener evaluaciones humanas pendientes.
- [X] T002 Verificar inclusión de nuevas suites en `apps/api/vitest.config.ts`, `apps/web/vitest.config.ts` y `playwright.config.ts`, manteniendo Workers/D1/R2 aislados, puertos5189/8789 y servidor del usuario; sin passWithNoTests.
- [X] T003 Fijar SheetJS CE0.20.3 desde tarball oficial e integridad en `apps/api/package.json` y `package-lock.json`, conservar licencia e import solo infrastructure según research R07; no instalar xlsx npm obsoleto ni mover librería al núcleo.
- [X] T004 Crear fixtures sintéticos base de estudiantes/tutor/tercero/ADMIN MFA, reloj controlable y tareas de correo legadas en `apps/api/tests/support/slice3-fixture.ts`; reutilizar fixture S2 sin desactivar constraints ni imprimir secretos.
- [X] T005 Definir errores/paginación/Mutation/roles comunes S3 desde OpenAPI en `packages/contracts/src/slice3.ts` y exportarlos en `packages/contracts/package.json`; mantener validadores externos fuera del núcleo.

## Phase 2: Foundational — base bloqueante

**Goal**: Migración aditiva, puertos, guardas, atomicidad, evidencia y eventos reutilizables.

**Independent Test / Checkpoint**: Base limpia/legado válida; fallo intermedio sin efectos; sesión/MFA real; núcleo puro y correo auth no consume envelopes de negocio.

- [X] T006 Escribir primero pruebas de preflight y rollback de ALTER desde0001–0006, datos ambiguos/conteos/identidades/FK y preserves RECEIVED en `apps/api/tests/integration/slice3-migration.test.ts`; no probar solamente en SQLite Node.
- [X] T007 Añadir el tramo tutoring y snapshots M04 a `apps/api/migrations/0007_slice3_tutoring_trust_admin.sql`, solo columnas/FK/CHECK faltantes conforme contrato de migración, sin reescribir versiones inmutables. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_offers.school_id`, `tutoring_offers.allowed_modalities_json`, `tutoring_offers.lock_version`, `tutoring_offers.updated_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_availability.lock_version`, `tutoring_availability.updated_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `agreements_requests.tutoring_availability_id`, `agreements_requests.tutoring_starts_at`, `agreements_requests.tutoring_ends_at`, `agreements_requests.tutoring_modality`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `agreements_versions.tutoring_availability_id`, `agreements_versions.tutoring_starts_at`, `agreements_versions.tutoring_ends_at`, `agreements_versions.tutoring_modality`, `agreements_versions.tutoring_duration_minutes`, `agreements_versions.tutoring_access_not_before`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_reservations.availability_id`, `tutoring_reservations.agreement_version`, `tutoring_reservations.duration_minutes`, `tutoring_reservations.reschedule_count`, `tutoring_reservations.updated_at`, `tutoring_reservations.last_confirmation_code`, `tutoring_reservations.last_confirmation_attempt_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_reschedules.lock_version`, `tutoring_reschedules.reservation_version`, `tutoring_reschedules.previous_starts_at`, `tutoring_reschedules.previous_ends_at`, `tutoring_reschedules.availability_id`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_session_access.lock_version`, `tutoring_session_access.not_before`.
- [X] T008 Añadir el tramo trust y sus restricciones de links/privacidad a `apps/api/migrations/0007_slice3_tutoring_trust_admin.sql`; preservar scope confidencial legado y no fabricar permisos. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incidents.lock_version`, `trust_incidents.updated_at`, `trust_incidents.resolved_at`, `trust_incidents.access_scope`, `trust_incidents.target_agreement_status_snapshot`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incident_access.lock_version`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incident_resolutions.operation_id`, `trust_incident_resolutions.incident_version`.
- [X] T009 Añadir el tramo notifications/admin/catalog e índices a `apps/api/migrations/0007_slice3_tutoring_trust_admin.sql`; mantener modos/timestamps desconocidos legados y tablas antiguas intactas. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `notifications_email_tasks.delivery_mode`, `notifications_email_tasks.simulated_at`, `notifications_email_tasks.lease_token`, `notifications_email_tasks.last_attempt_at`, `notifications_email_tasks.first_attempt_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `catalog_categories.lock_version`, `catalog_categories.created_at`, `catalog_categories.updated_at`, `catalog_categories.deactivated_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `administration_idempotency_keys.actor_session_id`, `administration_idempotency_keys.actor_auth_version`, `administration_idempotency_keys.guard_json`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `administration_moderation_actions.operation_id`.
- [X] T010 Completar preflight, backfill determinista y triggers de invariantes por dueño en `apps/api/migrations/0007_slice3_tutoring_trust_admin.sql`; cubrir contracts/migration-0007.md, sin duplicar cache triggers0002, BEGIN manual o tablas nuevas; no lanzar ABORT por conflicto horario previsto después del pago.
- [X] T011 Definir comandos discriminados S3, expected locks, Clock/Id/Hash/Cipher/UoW puros y factories públicas en `apps/api/src/platform/application/slice3-operation-ports.ts`, sin D1PreparedStatement ni imports privados de otros módulos.
- [X] T012 [P] Escribir primero pruebas de batch rollback, guard cero-filas, actor revocado, hash conflictivo y replay reautorizado en `apps/api/tests/integration/slice3-unit-of-work.test.ts`.
- [X] T013 Implementar `apps/api/src/platform/infrastructure/d1-slice3-unit-of-work.ts`: clave/guard inicial, factories propietarias y batch único first-primary; preservar UoW S2 y su action CHECK, nunca ADMIN fingido como STUDENT.
- [X] T014 Implementar participante de clave S3 y auditoría mínima en `apps/api/src/modules/administration/infrastructure/d1-slice3-support.ts`, con guardas de acción, permisos y referencia de replay, sin cuerpo privado persistido. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `administration_idempotency_keys.actor_id`, `administration_idempotency_keys.operation`, `administration_idempotency_keys.request_key`, `administration_idempotency_keys.request_hash`, `administration_idempotency_keys.status_code`, `administration_idempotency_keys.response_json`, `administration_idempotency_keys.created_at`, `administration_idempotency_keys.actor_session_id`, `administration_idempotency_keys.actor_auth_version`, `administration_idempotency_keys.guard_json`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `administration_audit_entries.id`, `administration_audit_entries.actor_id`, `administration_audit_entries.action`, `administration_audit_entries.entity_type`, `administration_audit_entries.entity_id`, `administration_audit_entries.metadata_json`, `administration_audit_entries.created_at`.
- [X] T015 Definir BusinessEventPort y builder transaccional mínimo en `apps/api/src/modules/notifications/application/public-contracts.ts` y `apps/api/src/modules/notifications/infrastructure/d1-business-events.ts`; persistir evento/aviso/tarea cifrada con matriz allowlist, sin enviar red. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `notifications_events.id`, `notifications_events.event_type`, `notifications_events.aggregate_type`, `notifications_events.aggregate_id`, `notifications_events.payload_json`, `notifications_events.created_at`, `notifications_events.published_at`.
- [X] T016 Escribir primero regresión que distingue VERIFY_EMAIL/RESET_PASSWORD legados y difiere BUSINESS_NOTIFICATION en `apps/api/tests/integration/slice3-auth-mail-compatibility.test.ts`; no tratar contenido de negocio como URL/token de autenticación.
- [X] T017 Actualizar filtro/clasificador de `apps/api/src/modules/notifications/infrastructure/auth-email-outbox.ts` y enqueue modo explícito de `apps/api/src/modules/users/infrastructure/d1-users-repository.ts`; conservar sobres legados sin kind/ciphertext y dejar negocio pendiente hasta habilitar su handler US6, sin éxito ficticio.
- [X] T018 [P] Escribir primero pruebas de inspección privada JPEG/JFIF/PNG/WebP/PDF y límites en `apps/api/tests/integration/slice3-private-inspector.test.ts`, reutilizando fixtures reales de bytes.
- [X] T019 Extraer puertos/inspector privados compartidos hacia `apps/api/src/platform/media/private-evidence-inspector.ts` y adaptar composición/financial media S2; trust no importa infraestructura privada de payments, sin regresión del contexto público/QR.
- [X] T020 [P] Escribir primero tests de middleware privado/ADMIN-MFA y regresión /me/S2 en `apps/api/tests/contracts/slice3-coverage.test.ts`, incluyendo revocación antes del commit y rutas públicas que siguen públicas.
- [X] T021 Preparar control de sesión/rol/MFA reutilizable y mapping de errores en `apps/api/src/platform/http/session-middleware.ts` y `apps/api/src/composition.ts`; montar familias privadas precisas sin bloquear GET públicos ni crear stubs de éxito.
- [X] T022 Definir contratos públicos iniciales de los dueños en `apps/api/src/modules/tutoring/application/public-contracts.ts`, `apps/api/src/platform/application/slice3-operation-ports.ts` y `apps/api/src/modules/administration/application/ports.ts` conforme interfaces.md; solo tipos/puertos reales, nada de SQL en application.
- [X] T023 [P] Ampliar pruebas de cliente idempotente, retorno seguro, guard ADMIN y descarga/revocación Blob en `apps/web/tests/slice3-client.test.tsx`; registrar fallo antes de modificar componentes.
- [X] T024 Extender `apps/web/src/app/api-client.ts`, `apps/web/src/app/session.tsx` y `apps/web/src/app/router.tsx` para nuevos retornos internos/guard ADMIN-MFA/Blob XLSX; preservar carrera inicial de sesión corregida, drafts en memoria y limpieza al cambiar cuenta.

- [X] T025 Después de actualizar los enqueue de acceso y la compatibilidad de dispatcher, aplicar `npm run db:migrate --workspace apps/api` solo en D1 local y registrar foreign_key_check/quick_check, hashes previos y conservación de datos en `specs/003-tutorias-confianza-gestion/validation.md`; detener ante ambigüedad, sin borrar historia ni tocar remoto.
**Checkpoint base**: completar todas las tareas anteriores y sus checks antes de comenzar historias. Las tareas de negocio ya se encolan, pero el dispatcher auth las difiere explícitamente hasta US6; no se declara entregado correo sin handler.


## Phase 3: US1 — Ofertas académicas y disponibilidad (P1, MVP)

**Goal**: Especializar listing propio y gestionar bloques no superpuestos con consulta pública segura.

**Independent Test / Checkpoint**: Tutor publica oferta y bloques adyacentes; overlap interoferta y edición que retire cobertura confirmada rechazan; visitante no conoce reservantes.

- [X] T026 [P] [US1] Escribir reglas puras de oferta/modalidades/escuela e intervalos/adyacencia en `apps/api/tests/domain/slice3-rules.test.ts`.
- [X] T027 [P] [US1] Escribir contratos e integración de las ocho operaciones de ofertas/disponibilidad en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`, con overlap concurrente, rangos de disponibilidad límite31días y cobertura de reserva protegida.
- [X] T028 [US1] Definir DTO/Zod de oferta y disponibilidad y exports en `packages/contracts/src/tutoring.ts`, según OpenAPI, incluyendo legado incomplete y modalidad SQL BOTH frente a sesión concreta.
- [X] T029 [US1] Implementar oferta especializada pura en `apps/api/src/modules/tutoring/domain/rules.ts`, sin duplicar catalog_listing ni inventar escuela legada. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_offers.listing_id`, `tutoring_offers.tutor_id`, `tutoring_offers.course`, `tutoring_offers.topic`, `tutoring_offers.duration_minutes`, `tutoring_offers.school_id`, `tutoring_offers.allowed_modalities_json`, `tutoring_offers.lock_version`, `tutoring_offers.updated_at`.
- [X] T030 [US1] Implementar intervalo/bloque y protección de cobertura en `apps/api/src/modules/tutoring/domain/rules.ts`, con instantes consistentes y campos del dueño. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_availability.id`, `tutoring_availability.tutor_id`, `tutoring_availability.starts_at`, `tutoring_availability.ends_at`, `tutoring_availability.active`, `tutoring_availability.lock_version`, `tutoring_availability.updated_at`.
- [X] T031 [US1] Implementar casos de uso de oferta y disponibilidad por puertos en `apps/api/src/modules/tutoring/application/tutoring-service.ts`, derivando propietario y validando estado vigente.
- [X] T032 [US1] Implementar consultas parametrizadas propias/públicas libres en `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-repository.ts`, sin identidad de reservas en proyección pública.
- [X] T033 [US1] Implementar builders de especialización y bloques en `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-mutations.ts`, protección CAS/intervalos y cache de catálogo por participante propietario. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `catalog_cache_state.id`, `catalog_cache_state.revision`.
- [X] T034 [US1] Montar las ocho operaciones US1 en `apps/api/src/modules/tutoring/presentation/routes.ts` y composición, con schemas estrictos y no-store.
- [X] T035 [US1] Crear `apps/web/src/features/tutoring/TutoringOfferEditor.tsx` y `apps/web/src/features/tutoring/MyTutoringPage.tsx`, enlazando publicaciones TUTORING propias y datos académicos sin crear otra publicación.
- [X] T036 [US1] Crear `apps/web/src/features/tutoring/AvailabilityEditor.tsx`, zona horaria identificada, edición/desactivación, drafts409 y mensaje de cobertura en uso.
- [X] T037 [US1] Crear catálogo/detalle especializados en `apps/web/src/features/tutoring/TutoringOffersPage.tsx` y `apps/web/src/features/tutoring/TutoringOfferPage.tsx`, enlazando router y detalle de catálogo existente con curso/escuela/horario libre.
- [X] T038 [US1] Probar vistas, permisos, vacío/error, overlap409 y legado incompleto en `apps/web/tests/tutoring-offers.test.tsx`.
- [X] T039 [US1] Añadir recorrido propio/visitante y bloques adyacentes/overlap en `e2e/slice3-offers.spec.ts`; ejecutar suites/tsc y registrar resultados reales en validation.md.

**Cierre US1**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 4: US2 — Reserva pagada sin perder dinero (P1)

**Goal**: Vincular horario aceptado al acuerdo y confirmar reserva con disponibilidad indivisible.

**Independent Test / Checkpoint**: Dos confirmaciones incompatibles de un tutor entre ofertas confirman como máximo una reserva, manteniendo ambos pagos recibidos; terminales no se reactivan.

- [X] T040 [P] [US2] Escribir pruebas puras de snapshot aceptado, reserva vinculada, pago/gates y terminales en `apps/api/tests/domain/slice3-rules.test.ts`.
- [X] T041 [P] [US2] Escribir contratos e integración de crear/listar/get/confirmar reserva en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/integration/tutoring-confirmation.test.ts`, con carreras reales y pago preservado.
- [X] T042 [US2] Extender contratos S2 de solicitud/versión/detalle con tutoringSelection/Terms y definir Reservation DTO en `packages/contracts/src/agreements.ts`, `packages/contracts/src/operations.ts` y `packages/contracts/src/tutoring.ts`; actualizar OpenAPI S2 sin romper campos existentes.
- [X] T043 [US2] Implementar agregado de reserva y resultados alternativos puros en `apps/api/src/modules/tutoring/domain/rules.ts`, sin consultas de SDK o bloqueos de memoria. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_reservations.id`, `tutoring_reservations.listing_id`, `tutoring_reservations.agreement_id`, `tutoring_reservations.tutor_id`, `tutoring_reservations.student_id`, `tutoring_reservations.starts_at`, `tutoring_reservations.ends_at`, `tutoring_reservations.modality`, `tutoring_reservations.status`, `tutoring_reservations.version`, `tutoring_reservations.created_at`, `tutoring_reservations.availability_id`, `tutoring_reservations.agreement_version`, `tutoring_reservations.duration_minutes`, `tutoring_reservations.reschedule_count`, `tutoring_reservations.updated_at`, `tutoring_reservations.last_confirmation_code`, `tutoring_reservations.last_confirmation_attempt_at`.
- [X] T044 [US2] Exponer lector de términos aceptados y mapping de intención/snapshot por dueño en `apps/api/src/modules/agreements/application/public-contracts.ts` y `apps/api/src/modules/tutoring/application/public-contracts.ts`.
- [X] T045 [US2] Extender creación de solicitud y versiones pendientes en `apps/api/src/modules/agreements/application/agreements-service.ts`, validando selección por lector público e impidiendo snapshot fabricado de legado. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `agreements_requests.id`, `agreements_requests.listing_id`, `agreements_requests.buyer_id`, `agreements_requests.seller_id`, `agreements_requests.status`, `agreements_requests.created_at`, `agreements_requests.resolved_at`, `agreements_requests.lock_version`, `agreements_requests.tutoring_availability_id`, `agreements_requests.tutoring_starts_at`, `agreements_requests.tutoring_ends_at`, `agreements_requests.tutoring_modality`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `agreements_versions.agreement_id`, `agreements_versions.version`, `agreements_versions.amount_cents`, `agreements_versions.currency`, `agreements_versions.conditions`, `agreements_versions.due_at`, `agreements_versions.created_by`, `agreements_versions.created_at`, `agreements_versions.tutoring_availability_id`, `agreements_versions.tutoring_starts_at`, `agreements_versions.tutoring_ends_at`, `agreements_versions.tutoring_modality`, `agreements_versions.tutoring_duration_minutes`, `agreements_versions.tutoring_access_not_before`.
- [X] T046 [US2] Persistir intención/snapshot y exponerlos en lecturas M04 mediante `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts` y `apps/api/src/modules/agreements/infrastructure/d1-agreements-repository.ts`, sin UPDATE de versión aceptada/inmutable.
- [X] T047 [US2] Adaptar schemas/rutas M04 de `apps/api/src/modules/agreements/presentation/routes.ts` y sus pruebas S2 para reconocer los campos opcionales y avisar de tutoría no reservable por datos incompletos.
- [X] T048 [US2] Implementar crear/listar/get/confirmar reserva mediante puertos en `apps/api/src/modules/tutoring/application/tutoring-service.ts`; obtener horario solo de la versión aceptada, no del cuerpo libre. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `agreements_agreements.id`, `agreements_agreements.request_id`, `agreements_agreements.listing_id`, `agreements_agreements.buyer_id`, `agreements_agreements.seller_id`, `agreements_agreements.status`, `agreements_agreements.current_version`, `agreements_agreements.lock_version`, `agreements_agreements.created_at`, `agreements_agreements.updated_at`.
- [X] T049 [US2] Implementar lecturas y builders de reserva en `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-repository.ts` y `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-mutations.ts`, con CAS y predicado de confirmación/resultado en batch.
- [X] T050 [US2] Inyectar participante tutoring tras CONFIRM_PAYMENT en `apps/api/src/composition.ts` y `apps/api/src/modules/payments/infrastructure/d1-payment-mutations.ts`; conservar DTO financiero S2 y registrar conflicto normal sin ABORT que borre el pago. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `payments_records.id`, `payments_records.agreement_id`, `payments_records.receiver_id`, `payments_records.status`, `payments_records.received_by`, `payments_records.received_at`, `payments_records.lock_version`, `payments_records.created_at`, `payments_records.confirmed_report_version`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `payments_reports.payment_id`, `payments_reports.report_version`, `payments_reports.reporter_id`, `payments_reports.amount_cents`, `payments_reports.method`, `payments_reports.paid_at`, `payments_reports.reference`, `payments_reports.evidence_id`, `payments_reports.created_at`, `payments_reports.payment_details_id`, `payments_reports.details_version`, `payments_reports.details_snapshot_encrypted`, `payments_reports.snapshot_key_version`, `payments_reports.clarification`.
- [X] T051 [US2] Coordinar CANCEL/decisión MUTUAL efectiva con reserva vinculada en `apps/api/src/modules/agreements/infrastructure/d1-agreement-mutations.ts` y factories tutoring; mantener reglas financieras/refund existentes y no reactivar terminales. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `payments_refunds.id`, `payments_refunds.payment_id`, `payments_refunds.amount_cents`, `payments_refunds.reason`, `payments_refunds.status`, `payments_refunds.evidence_id`, `payments_refunds.reported_by`, `payments_refunds.confirmed_by`, `payments_refunds.created_at`, `payments_refunds.confirmed_at`, `payments_refunds.lock_version`, `payments_refunds.source_report_version`, `payments_refunds.source_payment_status`, `payments_refunds.cancelled_agreement_version`.
- [X] T052 [US2] Montar crear/listar/get/confirmar reserva en `apps/api/src/modules/tutoring/presentation/routes.ts`, autorización contextual y errores sin revelar otro reservante.
- [X] T053 [US2] Crear `apps/web/src/features/tutoring/RequestSlotDialog.tsx` e integrar tutoringSelection en `apps/web/src/features/agreements/RequestDialog.tsx`, con solicitud explícita sin promesa de exclusividad.
- [X] T054 [US2] Extender `apps/web/src/features/agreements/VersionEditor.tsx` y `apps/web/src/features/agreements/VersionComparison.tsx` con términos de horario completos, duración/modalidad y aceptación explícita sin heredar consentimientos.
- [X] T055 [US2] Crear `apps/web/src/features/tutoring/ReservationPage.tsx` y `apps/web/src/features/tutoring/ReservationsPage.tsx`, CTA desde AgreementPage ACCEPTED, estados independientes y reintento de confirmación que no cobra de nuevo.
- [X] T056 [US2] Probar selección, contrato no aceptado, conflicto con pago confirmado, permisos y borradores en `apps/web/tests/tutoring-reservations.test.tsx`.
- [X] T057 [US2] Añadir flujo dos actores y carrera de horario pagado en `e2e/slice3-reservations.spec.ts`; ejecutar suites/tsc y registrar estado de ambas reservas/pagos sin imprimir comprobantes.

**Cierre US2**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 5: US3 — Acceso privado y reprogramación (P1)

**Goal**: Registrar acceso y acordar cambios limitados manteniendo el horario vigente.

**Independent Test / Checkpoint**: Verificar12h inclusive/11h59m59s, dos cambios aceptados/tercero rechazado, solo contraparte, slot intacto en conflicto y enlace denegado antes de confirmar reserva.

- [X] T058 [P] [US3] Escribir reglas puras de acceso/notBefore y reprogramación/cuota/antelación en `apps/api/tests/domain/slice3-rules.test.ts`.
- [X] T059 [P] [US3] Escribir contratos e integración de las cinco operaciones US3 en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`, con decidir vs cancelar, propuesta obsoleta y sesión pagada con conflicto.
- [X] T060 [US3] Definir schemas de propuestas y acceso/metadatos en `packages/contracts/src/tutoring.ts`, diferenciando lock de propuesta/reserva y respuesta PUT sin contenido privado.
- [X] T061 [US3] Implementar propuesta/decisión puras y contador de cambios aceptados en `apps/api/src/modules/tutoring/domain/rules.ts`; usar reloj inyectado y semántica del plazo aprobada. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_reschedules.id`, `tutoring_reschedules.reservation_id`, `tutoring_reschedules.proposed_by`, `tutoring_reschedules.starts_at`, `tutoring_reschedules.ends_at`, `tutoring_reschedules.status`, `tutoring_reschedules.resolved_by`, `tutoring_reschedules.created_at`, `tutoring_reschedules.resolved_at`, `tutoring_reschedules.lock_version`, `tutoring_reschedules.reservation_version`, `tutoring_reschedules.previous_starts_at`, `tutoring_reschedules.previous_ends_at`, `tutoring_reschedules.availability_id`.
- [X] T062 [US3] Implementar gates de lugar/enlace y notBefore aceptado en `apps/api/src/modules/tutoring/domain/rules.ts`, sin excepción ADMIN ni acceso por pago aislado. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `tutoring_session_access.reservation_id`, `tutoring_session_access.access_encrypted`, `tutoring_session_access.key_version`, `tutoring_session_access.updated_by`, `tutoring_session_access.updated_at`, `tutoring_session_access.lock_version`, `tutoring_session_access.not_before`.
- [X] T063 [US3] Implementar propose/list/decide y set/get session access en `apps/api/src/modules/tutoring/application/tutoring-service.ts`, por puertos/cipher y consentimiento explícito, sin alterar acuerdo económico.
- [X] T064 [US3] Añadir consultas/builders de propuesta/decisión, snapshots del lock resultante y acceso cifrado en `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-repository.ts` y `apps/api/src/modules/tutoring/infrastructure/d1-tutoring-mutations.ts`; cambio indivisible de horario/cuota y fallo sin pérdida del anterior.
- [X] T065 [US3] Montar las cinco operaciones US3 en `apps/api/src/modules/tutoring/presentation/routes.ts` y composición; GET privado no-store, PUT solo metadatos, HTTPS/lugar según modalidad.
- [X] T066 [US3] Crear `apps/web/src/features/tutoring/ReschedulePanel.tsx`, contador/límite del servidor, comparador de horarios y decisiones de contraparte sin actualización optimista.
- [X] T067 [US3] Crear `apps/web/src/features/tutoring/SessionAccessPanel.tsx`, edición propia sin eco previo al pago y lectura solo por allowedActions, sin precargar contenido oculto o mostrarlo a ADMIN.
- [X] T068 [US3] Integrar paneles/rutas directas en `apps/web/src/features/tutoring/ReservationPage.tsx` y `apps/web/src/app/router.tsx`, cancelación solo por acuerdo y UX de legado no inferido.
- [X] T069 [US3] Probar borde de antelación, cuota, conflicto/borrador, decisiones dobles y acceso denegado en `apps/web/tests/tutoring-reschedules.test.tsx` y `apps/web/tests/tutoring-session-access.test.tsx`.
- [X] T070 [US3] Añadir recorridos de dos reprogramaciones/tercera denegada y enlaces protegidos en `e2e/slice3-reschedules.spec.ts`; probar360px/teclado y registrar suites/tsc en validation.md.

**Cierre US3**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 6: US4 — Reseñas y reputación (P1)

**Goal**: Valorar una vez una operación completada y reflejar reputación pública real.

**Independent Test / Checkpoint**: Dos partes califican sin autoevaluación; duplicado concurrente/tercero/no completado rechazan; count/average y filtro de catálogo coinciden, sin reviews equivale a null.

- [X] T071 [P] [US4] Escribir reglas puras de valoración, contraparte y elegibilidad en `apps/api/tests/domain/slice3-rules.test.ts`.
- [X] T072 [P] [US4] Escribir contratos e integración de crear/listar reviews y carrera de unicidad en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`.
- [X] T073 [US4] Definir contratos HTTP públicos/privados de reseña en `packages/contracts/src/trust.ts`, sin agreementId público y aceptando comentario legado vacío solo en salida.
- [X] T074 [US4] Implementar entidad pura en `apps/api/src/modules/trust/domain/rules.ts` y puerto CompletedAgreementReader en `apps/api/src/modules/agreements/application/public-contracts.ts`; no inferir COMPLETED desde dinero/incidente/refund. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_reviews.id`, `trust_reviews.agreement_id`, `trust_reviews.author_id`, `trust_reviews.subject_id`, `trust_reviews.rating`, `trust_reviews.comment`, `trust_reviews.valid`, `trust_reviews.created_at`.
- [X] T075 [US4] Implementar enviar/consultar reputación en `apps/api/src/modules/trust/application/trust-service.ts`, con objetivo derivado e idempotencia.
- [X] T076 [US4] Implementar repo/builders de reseñas y agregado de reputación en `apps/api/src/modules/trust/infrastructure/d1-trust-repository.ts` y `apps/api/src/modules/trust/infrastructure/d1-trust-mutations.ts`, conservando vista/unicidad/invalidación de caché existentes.
- [X] T077 [US4] Montar POST de review y GET público de historial en `apps/api/src/modules/trust/presentation/routes.ts`, composición y adaptador de reputación existente de users/catalog.
- [X] T078 [US4] Crear `apps/web/src/features/trust/ReviewPanel.tsx` y enlazar `apps/web/src/features/agreements/AgreementPage.tsx` solo tras COMPLETED y elegibilidad, sin una segunda reseña por retry.
- [X] T079 [US4] Crear `apps/web/src/features/trust/PublicReviews.tsx` e integrar perfil/oferente y actualización de resumen/filtro de catálogo, sin divulgar detalles de acuerdo.
- [X] T080 [US4] Probar gates, duplicados, comentario legado, promedio/null y UI de rating en `apps/web/tests/trust-reviews.test.tsx`.
- [X] T081 [US4] Añadir recorrido reseña tras cierre y acceso ajeno/no completado en `e2e/slice3-reviews.spec.ts`; ejecutar suites/tsc y documentar conteos reales.

**Cierre US4**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 7: US5 — Incidencias y evidencia privada (P1)

**Goal**: Abrir/seguir casos autorizados y resolver con motivos y adjuntos privados.

**Independent Test / Checkpoint**: Partes de nuevo caso de acuerdo autorizadas, legado/user/listing confidencial; máximo cinco archivos incluso concurrentes; ADMIN exige MFA+asignación revocable y resolución no sustituye a las partes.

- [X] T082 [P] [US5] Escribir reglas puras de objetivo/estados/scope/evidencia y resolución en `apps/api/tests/domain/slice3-rules.test.ts`.
- [X] T083 [P] [US5] Escribir contratos e integración de caso/listados/seguimiento en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`, incluyendo objetivos user/listing/acuerdo y estados de acuerdo permitidos.
- [X] T084 [P] [US5] Escribir primero pruebas de cinco/seis adjuntos concurrentes, bytes/JFIF/PDF límite, owner/grant revocado y fallo R2/D1 en `apps/api/tests/integration/slice3-security.test.ts`.
- [X] T085 [US5] Definir DTO/Zod de caso, metadatos ADMIN, asignaciones y evidencia en `packages/contracts/src/trust.ts`; no reason/evidence en bandeja administrativa mínima ni objectKey/URL R2 en salida.
- [X] T086 [US5] Implementar agregado/objetivo/estados/scope de incidencia en `apps/api/src/modules/trust/domain/rules.ts`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incidents.id`, `trust_incidents.reporter_id`, `trust_incidents.target_user_id`, `trust_incidents.target_listing_id`, `trust_incidents.target_agreement_id`, `trust_incidents.reason`, `trust_incidents.status`, `trust_incidents.created_at`, `trust_incidents.lock_version`, `trust_incidents.updated_at`, `trust_incidents.resolved_at`, `trust_incidents.access_scope`, `trust_incidents.target_agreement_status_snapshot`.
- [X] T087 [US5] Implementar política pura de adjunto, contexto y lectura en `apps/api/src/modules/trust/domain/rules.ts` y puertos de asignación, sin heredar permisos de comprobante de pago. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incident_evidence.incident_id`, `trust_incident_evidence.media_id`, `trust_incident_evidence.added_by`, `trust_incident_evidence.created_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incident_access.incident_id`, `trust_incident_access.user_id`, `trust_incident_access.granted_by`, `trust_incident_access.justification`, `trust_incident_access.granted_at`, `trust_incident_access.revoked_at`, `trust_incident_access.lock_version`.
- [X] T088 [US5] Implementar creación/listar/get propios y scopes en `apps/api/src/modules/trust/application/trust-service.ts`, derivando participación del acuerdo y sin exposición retrospectiva de legado.
- [X] T089 [US5] Implementar metadatos ADMIN, asignar/revocar/tomar revisión y resolver por puertos en `apps/api/src/modules/trust/application/trust-service.ts`; resolución motivada separada del negocio financiero. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `trust_incident_resolutions.id`, `trust_incident_resolutions.incident_id`, `trust_incident_resolutions.admin_id`, `trust_incident_resolutions.resolution`, `trust_incident_resolutions.created_at`, `trust_incident_resolutions.operation_id`, `trust_incident_resolutions.incident_version`.
- [X] T090 [US5] Implementar lecturas D1 propias/ADMIN/legado/relaciones en `apps/api/src/modules/trust/infrastructure/d1-trust-repository.ts`, filtradas y con paginación estable.
- [X] T091 [US5] Implementar builders de caso, scope, grant y resolución en `apps/api/src/modules/trust/infrastructure/d1-trust-mutations.ts`, CAS+estado+auditoría/avisos sin escritura ajena a trust.
- [X] T092 [US5] Implementar `apps/api/src/platform/media/r2-private-evidence-storage.ts` con inspector compartido y PRIVATE; un PUT seguido de fallo D1 deja objeto privado sin link autorizado, sin borrado/retención inventados. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `media_objects.id`, `media_objects.owner_id`, `media_objects.object_key`, `media_objects.context`, `media_objects.content_type`, `media_objects.size_bytes`, `media_objects.sha256`, `media_objects.state`, `media_objects.claimed_entity_id`, `media_objects.claimed_at`, `media_objects.abandoned_at`, `media_objects.created_at`, `media_objects.visibility`.
- [X] T093 [US5] Implementar caso de uso de adjuntar/descargar en `apps/api/src/modules/trust/application/trust-service.ts`, archivo por operación y claim/link/versionado en UoW; validar contexto antes de GET R2.
- [X] T094 [US5] Montar las doce operaciones de incidencias/evidencia/admin en `apps/api/src/modules/trust/presentation/routes.ts` y composición, multipart acotado/CSRF/key, headers binarios y MFA/grant revalidado.
- [X] T095 [US5] Crear `apps/web/src/features/trust/IncidentForm.tsx`, target permitido/motivo y CTA desde publicación/perfil/acuerdo, sin iniciar reporte por sí solo ni abrirlo en estado de acuerdo indebido.
- [X] T096 [US5] Crear `apps/web/src/features/trust/IncidentEvidenceUploader.tsx` con propósito trust, cupo y errores parciales; reutilizar render/Blob seguro sin usar upload financiero de payments.
- [X] T097 [US5] Crear `apps/web/src/features/trust/IncidentsPage.tsx` y `apps/web/src/features/trust/IncidentPage.tsx`, scopes/fechas/estado/resolución, adjuntos privados y rutas directas seguras.
- [X] T098 [US5] Crear `apps/web/src/features/administration/AdminIncidentPage.tsx`, toma de revisión/asignación motivada, descarga solo tras grant y revocación que limpia URLs; no botón ADMIN para confirmar por participantes.
- [X] T099 [US5] Probar flujos reporter/contraparte/legado/ADMIN sin grant, adjuntos y borradores en `apps/web/tests/trust-incidents.test.tsx` y `apps/web/tests/trust-evidence.test.tsx`.
- [X] T100 [US5] Añadir recorridos de evidencia y resolución en `e2e/slice3-incidents.spec.ts`, ADMIN/MFA y revocación, sin revelar enlace de sesión por permiso de caso; ejecutar suites/tsc y registrar evidencia.

**Cierre US5**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 8: US6 — Avisos y outbox (P1)

**Goal**: Completar centro/campana, despacho de negocio y simulación durable distinguible.

**Independent Test / Checkpoint**: Evento/aviso/cola atómicos, destinatarios exactos, read-all con cutoff, fallo proveedor sin rollback; TEST sin red y lease viejo incapaz de finalizar.

- [X] T101 [P] [US6] Escribir reglas puras de notificación/readBefore y tarea/lease/retry en `apps/api/tests/domain/email-task.test.ts` y `apps/api/tests/domain/email-task.test.ts`.
- [X] T102 [P] [US6] Escribir contratos e integración de las cuatro operaciones de bandeja en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`.
- [X] T103 [P] [US6] Escribir primero integración de matriz transaccional, TEST con/sin sink, sobres auth legados, due-claim y lease concurrente/incierto en `apps/api/tests/integration/slice3-auth-mail-compatibility.test.ts`.
- [X] T104 [US6] Definir schemas de lista/contador/read y metadatos/retry ADMIN de correo en `packages/contracts/src/notifications.ts`, sin ciphertext/destino/token en salida.
- [X] T105 [US6] Implementar notificación y lectura monotónica puras en `apps/api/src/modules/notifications/domain/notification.ts`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `notifications_notifications.id`, `notifications_notifications.event_id`, `notifications_notifications.user_id`, `notifications_notifications.type`, `notifications_notifications.target_path`, `notifications_notifications.created_at`, `notifications_notifications.read_at`.
- [X] T106 [US6] Implementar estados/reintento/lease/mode de tarea pura en `apps/api/src/modules/notifications/domain/email-task.ts`, preservando unknown legado y distinción de simulación. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `notifications_email_tasks.id`, `notifications_email_tasks.event_id`, `notifications_email_tasks.user_id`, `notifications_email_tasks.template`, `notifications_email_tasks.encrypted_payload`, `notifications_email_tasks.key_version`, `notifications_email_tasks.status`, `notifications_email_tasks.attempts`, `notifications_email_tasks.next_attempt_at`, `notifications_email_tasks.lease_until`, `notifications_email_tasks.provider_message_id`, `notifications_email_tasks.last_error_code`, `notifications_email_tasks.created_at`, `notifications_email_tasks.sent_at`, `notifications_email_tasks.delivery_mode`, `notifications_email_tasks.simulated_at`, `notifications_email_tasks.lease_token`, `notifications_email_tasks.last_attempt_at`, `notifications_email_tasks.first_attempt_at`.
- [X] T107 [US6] Implementar listar/contador/leído individual/masivo por puertos en `apps/api/src/modules/notifications/application/notifications-service.ts`, corte autorizado y solo usuario propio.
- [X] T108 [US6] Implementar repositorio y mutaciones de bandeja/claim/finalización por lease_token en `apps/api/src/modules/notifications/infrastructure/d1-notifications-repository.ts`, predicado due también en UPDATE y no solo SELECT.
- [X] T109 [US6] Implementar dispatcher por plantilla y retry motivado por puerto en `apps/api/src/modules/notifications/application/email-dispatcher.ts`, sin fetch/SQL/Date.now ni contenido privado en errores.
- [X] T110 [US6] Implementar sender simulado predeterminado e inyectable en `apps/api/src/modules/notifications/infrastructure/memory-email-sender.ts`, Map acotada por taskId y sin red/logs/payload público.
- [X] T111 [US6] Implementar adaptador real y codec auth/negocio en `apps/api/src/modules/notifications/infrastructure/resend-email-sender.ts`, taskId estable, resultado incierto controlado y TOKEN_EXPIRED de autenticación preservado.
- [X] T112 [US6] Completar matriz de eventos y tareas cifradas de M04/M05/tutoring/trust/admin en `apps/api/src/modules/notifications/infrastructure/d1-business-events.ts`, destinatarios de contracts/events.md y deduplicación, sin correos masivos por lecturas/categorías.
- [X] T113 [US6] Reemplazar aplazamiento temporal de negocio por dispatcher unificado en `apps/api/src/modules/notifications/infrastructure/auth-email-outbox.ts` y conectar scheduled/waitUntil en `apps/api/src/index.ts` y `apps/api/src/composition.ts`; red siempre después de commit, test bloqueado en producción.
- [X] T114 [US6] Montar las cuatro rutas de notificaciones en `apps/api/src/modules/notifications/presentation/routes.ts` y composición; leer/marcar ajeno deniega y lectura masiva no alcanza eventos posteriores al cutoff.
- [X] T115 [US6] Montar metadatos/retry de correo solo ADMIN/MFA en `apps/api/src/modules/administration/presentation/routes.ts`, motivo y acknowledgeDuplicateRisk cuando sea necesario, sin editar destino ni reenviar SENT.
- [X] T116 [US6] Crear `apps/web/src/features/notifications/NotificationBell.tsx` y conectarla a `apps/web/src/components/layout/AppLayout.tsx`, contador/aria-label/foco/pestaña visible y limpieza al logout.
- [X] T117 [US6] Crear `apps/web/src/features/notifications/NotificationCenter.tsx`, filtros/lectura/cutoff/paginación y rutas internas allowlist con reautorización al abrir.
- [X] T118 [US6] Crear `apps/web/src/features/administration/AdminMailPanel.tsx` y conectarlo a la entrada ADMIN protegida de `apps/web/src/app/router.tsx` (que US7 ampliará como AdminArea), TEST/RESEND/LEGACY_UNKNOWN, estado/intentos y retry explícito motivado de resultado incierto, sin payload privado.
- [X] T119 [US6] Probar campana, cutoff, avisos ajenos, limpieza al cambio de cuenta y retry email en `apps/web/tests/notifications.test.tsx` y `apps/web/tests/admin-mail.test.tsx`.
- [X] T120 [US6] Añadir recorrido campana/centro y despacho TEST en `e2e/slice3-notifications.spec.ts`; comprobar no envío externo, estado persistido y permisos con dos cuentas, ejecutar suites/tsc.

**Cierre US6**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 9: US7 — Moderación y categorías (P1)

**Goal**: Administrar catálogo y cuentas con motivos, sin perder historia ni restaurar sesiones.

**Independent Test / Checkpoint**: Estudiante/ADMIN sin MFA no actúan; categoría usada se desactiva; suspensión revoca sesión previa; rehabilitar necesita nuevo login y no reactiva decisiones anteriores.

- [X] T121 [P] [US7] Escribir reglas puras de moderación/categoría y no restauración de sesión en `apps/api/tests/domain/admin-moderation.test.ts`.
- [X] T122 [P] [US7] Escribir contratos e integración de las ocho operaciones US7 en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`, incluyendo permisos revocados/CAS/cache/historia.
- [X] T123 [US7] Definir DTO/Zod de moderación/categorías y exports en `packages/contracts/src/administration.ts`, motivo obligatorio, id/slug de categoría generados por servidor y listingType inmutable.
- [X] T124 [US7] Implementar política pura en `apps/api/src/modules/administration/domain/moderation.ts`, sin elevar roles ni editar credenciales o auditoría.
- [X] T125 [US7] Exponer UserModerationPort y persistencia propietaria en `apps/api/src/platform/application/slice3-operation-ports.ts` y `apps/api/src/modules/users/infrastructure/d1-user-moderation.ts`; modificar habilitación/authVersion/revocar sesiones y preservar los demás campos sin leer/exportar secretos. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `users_accounts.id`, `users_accounts.email`, `users_accounts.password_hash`, `users_accounts.password_salt`, `users_accounts.password_algorithm`, `users_accounts.password_iterations`, `users_accounts.password_pepper_version`, `users_accounts.role`, `users_accounts.verified_at`, `users_accounts.enabled`, `users_accounts.auth_version`, `users_accounts.created_at`, `users_accounts.updated_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `users_sessions.id`, `users_sessions.user_id`, `users_sessions.auth_version`, `users_sessions.created_at`, `users_sessions.expires_at`, `users_sessions.revoked_at`, `users_sessions.mfa_verified_at`.
- [X] T126 [US7] Exponer CategoryAdminPort/ListingModerationPort en `apps/api/src/platform/application/slice3-operation-ports.ts` e implementar fragmentos de catálogo en `apps/api/src/modules/catalog/infrastructure/d1-category-moderation.ts`, preservando referencias/pausas/tipo e invalidación existente. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `catalog_categories.id`, `catalog_categories.slug`, `catalog_categories.name`, `catalog_categories.listing_type`, `catalog_categories.active`, `catalog_categories.lock_version`, `catalog_categories.created_at`, `catalog_categories.updated_at`, `catalog_categories.deactivated_at`. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `catalog_listings.id`, `catalog_listings.owner_id`, `catalog_listings.type`, `catalog_listings.category_id`, `catalog_listings.title`, `catalog_listings.description`, `catalog_listings.search_text`, `catalog_listings.price_kind`, `catalog_listings.price_cents`, `catalog_listings.currency`, `catalog_listings.condition`, `catalog_listings.service_kind`, `catalog_listings.modality`, `catalog_listings.status`, `catalog_listings.restricted`, `catalog_listings.version`, `catalog_listings.created_at`, `catalog_listings.updated_at`.
- [X] T127 [US7] Implementar listar/moderar/categorías en `apps/api/src/modules/administration/application/administration-service.ts`, usando puertos de dueños y comando coordinado, sin SQL de otras tablas en application.
- [X] T128 [US7] Implementar consultas administrativas y builder de intervención en `apps/api/src/modules/administration/infrastructure/d1-administration-repository.ts` y `apps/api/src/modules/administration/infrastructure/d1-slice3-support.ts`, motivos, operation_id único y auditoría junto al cambio. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `administration_moderation_actions.id`, `administration_moderation_actions.admin_id`, `administration_moderation_actions.user_id`, `administration_moderation_actions.listing_id`, `administration_moderation_actions.action`, `administration_moderation_actions.reason`, `administration_moderation_actions.created_at`, `administration_moderation_actions.operation_id`.
- [X] T129 [US7] Montar las ocho rutas de moderación/categorías en `apps/api/src/modules/administration/presentation/routes.ts` y composición, ADMIN/MFA actual y referencia idempotente reautorizada.
- [X] T130 [US7] Crear `apps/web/src/features/administration/AdminArea.tsx`, tabs y rutas protegidas en `apps/web/src/app/router.tsx`; integrar las páginas de casos/correo ya construidas sin duplicar guardas ni perder rutas directas.
- [X] T131 [US7] Crear `apps/web/src/features/administration/ModerationPanel.tsx` para publicaciones/cuentas, motivo, confirmación de impacto, estados propios y recuperación409 sin reenvío automático.
- [X] T132 [US7] Crear `apps/web/src/features/administration/CategoriesPanel.tsx` con alta/edición/rehabilitación/desactivación lógica, sin pedir slug técnico ni borrar referencias usadas.
- [X] T133 [US7] Probar tabs/roles/MFA, motivos, decisiones y categorías en `apps/web/tests/admin-moderation.test.tsx` y `apps/web/tests/admin-categories.test.tsx`.
- [X] T134 [US7] Añadir recorrido ADMIN/MFA de moderación/categoría y sesión de estudiante suspendida en `e2e/slice3-moderation.spec.ts`; ejecutar suites/tsc y registrar resultados reales.

**Cierre US7**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 10: US8 — Auditoría, dashboard y Excel (P2)

**Goal**: Consultar actividad y descargar XLSX válido con snapshot/permiso/auditoría consistentes.

**Independent Test / Checkpoint**: Totales conocidos coinciden en dashboard/Excel, reembolsos y reportes no se suman como transferencias duplicadas; ZIP/OOXML y lector independiente válidos; cambios/revocación impiden descarga indebida.

- [X] T135 [P] [US8] Escribir primero pruebas puras de criterios/filtros/fingerprint/cotas/allowlist y fake ReportExporterPort en `apps/api/tests/domain/admin-reports-service.test.ts`; no importar SheetJS/SDK al núcleo.
- [X] T136 [P] [US8] Escribir contratos e integración de auditoría/dashboard/export en `apps/api/tests/integration/slice3-operations.test.ts` y `apps/api/tests/contracts/slice3-coverage.test.ts`, con totales/cortes/legado y REPORT_CHANGED real.
- [X] T137 [P] [US8] Escribir primero pruebas del exportador real en Workers y estructura ZIP/OOXML, tipos/tildes/celdas no fórmula y límites en `apps/api/tests/integration/admin-xlsx.test.ts`; no validar solamente MIME/extensión/PK.
- [X] T138 [US8] Definir schemas de auditoría/dashboard/preview en `packages/contracts/src/administration.ts`, claves de métricas normativas y salida XLSX binaria, sin columnas libres de query.
- [X] T139 [US8] Implementar criterios/report snapshot puros en `apps/api/src/modules/administration/domain/report-criteria.ts`, distinguiendo stock/cohortes/facultad actual, filtros incompatibles y firma/corte por puerto. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `ReportCriteria.kind`, `ReportCriteria.from`, `ReportCriteria.to`, `ReportCriteria.categoryId`, `ReportCriteria.facultyId`, `ReportCriteria.fingerprint`, `ReportCriteria.asOf`, `ReportCriteria.auditCutoff`.
- [X] T140 [US8] Definir ReportSnapshotReader/ReportExporterPort y cálculo de allowlists/cotas en `apps/api/src/modules/administration/application/ports.ts` y `apps/api/src/modules/administration/application/administration-service.ts`, DTO planos sin biblioteca de hojas de cálculo. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `ExportWorkbook.rowCount`, `ExportWorkbook.cellCount`, `ExportWorkbook.sheets`, `ExportWorkbook.cells`.
- [X] T141 [US8] Implementar factories de proyección dueñas en `apps/api/src/modules/agreements/infrastructure/d1-report-projection.ts` y `apps/api/src/modules/payments/infrastructure/d1-report-projection.ts`, una fila/medida por pago y reembolsos aparte conforme reports.md.
- [X] T142 [US8] Implementar proyecciones de tutorías/incidencias/usuarios/catálogo en sus archivos `apps/api/src/modules/tutoring/infrastructure/d1-report-projection.ts`, `apps/api/src/modules/trust/infrastructure/d1-report-projection.ts`, `apps/api/src/modules/users/infrastructure/d1-report-projection.ts` y `apps/api/src/modules/catalog/infrastructure/d1-report-projection.ts`, sin evidencia/datos privados en columnas.
- [X] T143 [US8] Implementar lector de snapshot/auditoría en `apps/api/src/modules/administration/infrastructure/d1-reports.ts`, batch consistente, prefijo auditCutoff y marcador de negocio que excluye lecturas/export, sin reconstrucción histórica inventada.
- [X] T144 [US8] Implementar firma/verificación de fingerprint y autorización actual por puerto en `apps/api/src/modules/administration/application/administration-service.ts` y adaptador criptográfico de plataforma; vincular actor/filtros/corte, cambio requiere nuevo preview.
- [X] T145 [US8] Implementar SheetJS ESM detrás del puerto en `apps/api/src/modules/administration/infrastructure/xlsx-exporter.ts`, arrays/binario y columnas de reports.md; sin fs/writeFile/Node persistente, fórmulas/macros/links o datos secretos. Restricciones: [data-model.md#registro-de-campos-canonicos](data-model.md#registro-de-campos-canonicos), `ExportWorkbook.mime`, `ExportWorkbook.bytes`.
- [X] T146 [US8] Implementar orquestación generar/revalidar ADMIN-MFA/auditar antes de entregar en `apps/api/src/modules/administration/application/administration-service.ts`, descartando bytes ante fallo/revocación y sin éxito auditado por archivo incompleto.
- [X] T147 [US8] Montar GET auditoría/dashboard/Excel en `apps/api/src/modules/administration/presentation/routes.ts` y composición, MIME/filename/attachment/no-store/nosniff y errores tipados de reporte/cotas.
- [X] T148 [US8] Crear lector independiente de verificación en `scripts/verify-xlsx.py`, solo tooling con openpyxl, que compruebe hojas/relaciones/tipos/totales/filtros y ausencia de fórmulas/macros/links en un archivo exportado por Worker; documentar prerequisito sin introducir Python en runtime.
- [X] T149 [US8] Crear `apps/web/src/features/administration/AuditPanel.tsx`, filtros/orden/paginación y allowlist, sin editor/borrado o metadata_json crudo.
- [X] T150 [US8] Crear `apps/web/src/features/administration/ReportsPanel.tsx`, filtros compatibles, métricas separadas y descarga Blob con fingerprint, nombre/MIME seguro y revocación de URL; no CSV renombrado ni truncado silencioso.
- [X] T151 [US8] Integrar tabs de auditoría/reportes en `apps/web/src/features/administration/AdminArea.tsx` y rutas existentes, preservando MFA y módulos de moderación/casos/correo.
- [X] T152 [US8] Probar snapshot obsoleto, cotas, permiso/401/403, Blob XLSX, totales no aditivos y campos privados ausentes en `apps/web/tests/admin-reports.test.tsx` y `apps/web/tests/admin-audit.test.tsx`.
- [X] T153 [US8] Añadir recorrido ADMIN descarga real y validación openpyxl del archivo con `scripts/verify-xlsx.py` en `e2e/slice3-reports.spec.ts`; incluir360px/teclado, revocación y reintento tras REPORT_CHANGED; guardar medidas de bundle/memoria/tiempo del fixture sin declarar producción.

**Cierre US8**: ejecutar sus suites y tsc --noEmit afectados antes de marcar tareas; registrar comandos/resultados en `specs/003-tutorias-confianza-gestion/validation.md`.


## Phase 11: Polish y cierre transversal

**Goal**: Demostrar cobertura completa, migración local, regresión y documentación veraz.

**Independent Test / Checkpoint**: Código tsc sin errores, suites/E2E y XLSX real aprobados; evaluación humana permanece pendiente sin datos reales.

- [X] T154 Verificar las48 parejas método/ruta, esquemas DTO, variantes MIME binario, cabeceras y auth/CSRF/idempotencia en `apps/api/tests/contracts/slice3-coverage.test.ts` contra `specs/003-tutorias-confianza-gestion/contracts/openapi.json`; actualizar formas S2 ampliadas sin eludir additionalProperties=false.
- [X] T155 Ampliar guardas arquitectónicas en `apps/api/tests/architecture/layers.test.ts` para SDK/SQL/SheetJS fuera del núcleo y contratos de módulos propietarios; conservar ocho módulos y prohibiciones de stack.
- [X] T156 Añadir seguridad transversal y fallos intermedios en `apps/api/tests/integration/slice3-security.test.ts`: grants/sesiones revocados, acceso de sesión ADMIN denegado, privado sin caché pública y no abuso de envelopes/builder de otro actor.
- [X] T157 Revalidar0007 limpia/legado y D1 local con foreign_key_check/quick_check en `apps/api/tests/integration/slice3-migration.test.ts`; registrar conteos/IDs/hashes/rechazos y `npm run db:migrate --workspace apps/api` en `specs/003-tutorias-confianza-gestion/validation.md`, sin remoto.
- [X] T158 Ejecutar `npm run typecheck` y guardar cero errores de tsc --noEmit API/web app/config/tests/contratos/tooling en `specs/003-tutorias-confianza-gestion/validation.md`; no sustituir con build ni omitir archivos.
- [X] T159 Ejecutar `npm run test:unit`, `npm run test:integration`, `npm run test:contracts` y `npm test`; registrar resultados reales de nuevas suites y regresión S1/S2 en `specs/003-tutorias-confianza-gestion/validation.md`, incluidos fallos y correcciones.
- [X] T160 Ejecutar `npm run build` y `npm run test:e2e` con `playwright.config.ts`, más verificación independiente XLSX; registrar escritorio/360px/teclado, actores y ADMIN/MFA en `specs/003-tutorias-confianza-gestion/validation.md`, sin detener procesos del usuario ni desplegar.
- [X] T161 Actualizar `README.md`, `specs/003-tutorias-confianza-gestion/quickstart.md`, `plan.md` y `validation.md` con ejecución local, migración, políticas implementadas, límites y trazabilidad RF/SC; distinguir diseño de resultados observados.
- [ ] T162 Realizar evaluación real SC-009/SC-010 con10 participantes y registrar tareas/tiempos/dificultades/consentimiento en `specs/003-tutorias-confianza-gestion/validation.md`; si no hay participantes/resultados, mantener esta tarea pendiente sin cerrar T103 del Slice1/T120 del Slice2 ni sustituir por E2E.
- [X] T163 Revisar `specs/003-tutorias-confianza-gestion/tasks.md` y `validation.md`, marcar solo trabajo comprobado, validar enlaces/citas/48 operaciones y git diff --check; revisar hooks de cierre existentes sin modificar marcadores de checklists de requisitos.

## Dependencies & Execution Order

- Setup → Foundational bloquea todas las historias. Las modificaciones de 0007, composition.ts, index.ts, router.tsx y contratos compartidos se serializan aunque sus consumidores tengan pruebas paralelas.
- US1 → US2 → US3 para el recorrido de tutoría. US4 se prueba con acuerdos COMPLETED válidos de S2; no necesita tutoría implementada. US5 usa contratos de S2 y ADMIN/MFA de base, sin depender de la UI de moderación US7.
- US6 parte de outbox/eventos de base y fixtures válidos de productores; completa dispatcher/bandeja antes de declarar correo de negocio entregado. Los hooks de productores nuevos se integran a medida que US1–US7 están disponibles; el cierre transversal verifica la matriz completa, no una llamada simulada como sustituto de cada caso real.
- US7 núcleo/contratos pueden probarse tras base; su panel completo integra casos/correo de US5/US6. US8 requiere ADMIN/MFA y puertos de proyección; sus pruebas puras/exportador pueden prepararse antes, pero panel/E2E y reporte integrado siguen a US7 y productores de datos.
- Dentro de cada historia: pruebas pertinentes primero → contratos/modelos → casos de uso → adaptadores/builders → rutas/composición → UI → E2E/checkpoint. No declarar verdes las pruebas que aún fallan por código ausente.

```mermaid
flowchart LR
  Setup --> Base
  Base --> US1
  US1 --> US2
  US2 --> US3
  Base --> US4
  Base --> US5
  Base --> US6
  Base --> US7
  US5 --> PanelAdmin
  US6 --> PanelAdmin
  US7 --> PanelAdmin
  PanelAdmin --> US8
  US3 --> Cierre
  US4 --> Cierre
  US5 --> Cierre
  US6 --> Cierre
  US8 --> Cierre
```

## Parallel Opportunities por historia

[P] indica independencia de archivos después de completar la base y sus dependencias. No autoriza dos editores sobre la misma migración/contrato/composición ni cambiar el orden de aprobación de pruebas.

- **US1**: T026, T027 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US2**: T040, T041 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US3**: T058, T059 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US4**: T071, T072 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US5**: T082, T083, T084 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US6**: T101, T102, T103 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US7**: T121, T122 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.
- **US8**: T135, T136, T137 pueden escribirse en paralelo sobre sus archivos de prueba separados; ejecutar después los modelos/adapters de la historia en orden. Integración sobre archivos compartidos se serializa.

## Implementation Strategy

1. MVP demostrable: Setup+Foundational+US1 (oferta especializada y disponibilidad pública segura). No promete reservas ni pagos nuevos todavía.
2. MVP de contratación de tutorías: añadir US2 y US3 con los gates de dinero/horario y reprogramación; no omitir RN-07 para acelerar una demo.
3. Añadir US4/US5 con acuerdos/casos sintéticos válidos; luego US6 completa despacho y bandeja. US7/US8 incorporan gestión administrativa y Excel real.
4. Cada incremento pasa sus pruebas y tsc antes de marcar tareas, mantiene regresión S1/S2 y registra evidencia. Los checkpoints no constituyen autorización para publicar o desplegar.
5. Cierre integral ejecuta scripts existentes y XLSX independiente; SC humanos quedan pendientes sin participantes y no se sustituyen con resultados generados.

## Trazabilidad de las 48 operaciones HTTP

Esta tabla asigna cada operationId de OpenAPI a una tarea implementadora de presentation; las pruebas de contrato por historia y cobertura final deben ejecutar método/ruta/DTO/errores realmente.

| operationId | Método / ruta | Historia | Tarea implementadora |
| --- | --- | --- | --- |

| `listTutoringOffers` | `GET /tutoring/offers` | US1 | T034 |
| `getTutoringOffer` | `GET /tutoring/offers/{listingId}` | US1 | T034 |
| `upsertTutoringOffer` | `PUT /me/tutoring/offers/{listingId}` | US1 | T034 |
| `listPublicFreeAvailability` | `GET /tutoring/tutors/{tutorId}/availability` | US1 | T034 |
| `listOwnAvailability` | `GET /me/tutoring/availability` | US1 | T034 |
| `createAvailability` | `POST /me/tutoring/availability` | US1 | T034 |
| `updateAvailability` | `PATCH /me/tutoring/availability/{availabilityId}` | US1 | T034 |
| `deactivateAvailability` | `DELETE /me/tutoring/availability/{availabilityId}` | US1 | T034 |
| `createAcceptedAgreementReservation` | `POST /tutoring/reservations` | US2 | T052 |
| `listOwnReservations` | `GET /me/tutoring/reservations` | US2 | T052 |
| `getOwnReservation` | `GET /tutoring/reservations/{reservationId}` | US2 | T052 |
| `confirmPaidReservation` | `POST /tutoring/reservations/{reservationId}/confirmation` | US2 | T052 |
| `getPaidSessionAccess` | `GET /tutoring/reservations/{reservationId}/session-access` | US3 | T065 |
| `setSessionAccess` | `PUT /tutoring/reservations/{reservationId}/session-access` | US3 | T065 |
| `listReschedules` | `GET /tutoring/reservations/{reservationId}/reschedules` | US3 | T065 |
| `proposeReschedule` | `POST /tutoring/reservations/{reservationId}/reschedules` | US3 | T065 |
| `decideReschedule` | `POST /tutoring/reservations/{reservationId}/reschedules/{proposalId}/decision` | US3 | T065 |
| `listPublicReviews` | `GET /users/{userId}/reviews` | US4 | T077 |
| `submitCompletedAgreementReview` | `POST /agreements/{agreementId}/reviews` | US4 | T077 |
| `listOwnIncidents` | `GET /me/incidents` | US5 | T094 |
| `createIncident` | `POST /incidents` | US5 | T094 |
| `getAuthorizedIncident` | `GET /incidents/{incidentId}` | US5 | T094 |
| `attachPrivateIncidentEvidence` | `POST /incidents/{incidentId}/evidence` | US5 | T094 |
| `getPrivateIncidentEvidence` | `GET /incidents/{incidentId}/evidence/{mediaId}` | US5 | T094 |
| `listAdminIncidentMetadata` | `GET /admin/incidents` | US5 | T094 |
| `getAssignedAdminIncident` | `GET /admin/incidents/{incidentId}` | US5 | T094 |
| `assignIncidentReviewer` | `POST /admin/incidents/{incidentId}/assignments` | US5 | T094 |
| `revokeIncidentReviewer` | `DELETE /admin/incidents/{incidentId}/assignments/{adminId}` | US5 | T094 |
| `startIncidentReview` | `POST /admin/incidents/{incidentId}/review` | US5 | T094 |
| `listIncidentResolutions` | `GET /admin/incidents/{incidentId}/resolutions` | US5 | T094 |
| `resolveIncident` | `POST /admin/incidents/{incidentId}/resolutions` | US5 | T094 |
| `listOwnNotifications` | `GET /me/notifications` | US6 | T114 |
| `getUnreadCount` | `GET /me/notifications/unread-count` | US6 | T114 |
| `readOwnNotification` | `POST /me/notifications/{notificationId}/read` | US6 | T114 |
| `readAllOwnNotifications` | `POST /me/notifications/read-all` | US6 | T114 |
| `listModerationListings` | `GET /admin/listings` | US7 | T129 |
| `moderateListing` | `POST /admin/listings/{listingId}/moderation` | US7 | T129 |
| `listModerationUsers` | `GET /admin/users` | US7 | T129 |
| `moderateStudentAccount` | `POST /admin/users/{userId}/moderation` | US7 | T129 |
| `listAdminCategories` | `GET /admin/categories` | US7 | T129 |
| `createCategory` | `POST /admin/categories` | US7 | T129 |
| `updateCategory` | `PATCH /admin/categories/{categoryId}` | US7 | T129 |
| `deactivateCategory` | `DELETE /admin/categories/{categoryId}` | US7 | T129 |
| `listAuditEntries` | `GET /admin/audit` | US8 | T147 |
| `getOperationalDashboard` | `GET /admin/dashboard` | US8 | T147 |
| `exportOperationalXlsx` | `GET /admin/reports/{kind}/export.xlsx` | US8 | T147 |
| `listEmailTaskMetadata` | `GET /admin/mail/tasks` | US6 | T115 |
| `retryFailedEmailTask` | `POST /admin/mail/tasks/{taskId}/retry` | US6 | T115 |

## Cobertura de campos canónicos

Las tareas implementadoras citan explícitamente cada Entity.field del registro de data-model.md. Las migraciones cubren columnas nuevas; modelos/adaptadores y puertos preservan campos existentes al integrar funcionalidad. Las citas no convierten tests o documentación en implementación realizada.

| Entidad / contrato | Campos citados | Tareas responsables |
| --- | --- | --- |
| `tutoring_offers` | 9 | T007, T029 |
| `tutoring_availability` | 7 | T007, T030 |
| `agreements_requests` | 12 | T007, T045 |
| `agreements_versions` | 14 | T007, T045 |
| `tutoring_reservations` | 18 | T007, T043 |
| `tutoring_reschedules` | 14 | T007, T061 |
| `tutoring_session_access` | 7 | T007, T062 |
| `trust_reviews` | 8 | T074 |
| `trust_incidents` | 13 | T008, T086 |
| `trust_incident_evidence` | 4 | T087 |
| `trust_incident_access` | 7 | T008, T087 |
| `trust_incident_resolutions` | 7 | T008, T089 |
| `media_objects` | 13 | T092 |
| `notifications_events` | 7 | T015 |
| `notifications_notifications` | 7 | T105 |
| `notifications_email_tasks` | 19 | T009, T106 |
| `catalog_categories` | 9 | T009, T126 |
| `users_accounts` | 13 | T125 |
| `users_sessions` | 7 | T125 |
| `catalog_listings` | 18 | T126 |
| `catalog_cache_state` | 2 | T033 |
| `administration_audit_entries` | 7 | T014 |
| `administration_moderation_actions` | 8 | T009, T128 |
| `administration_idempotency_keys` | 10 | T009, T014 |
| `ReportCriteria` | 8 | T139 |
| `ExportWorkbook` | 6 | T140, T145 |
| `agreements_agreements` | 10 | T048 |
| `payments_records` | 9 | T050 |
| `payments_reports` | 14 | T050 |
| `payments_refunds` | 14 | T051 |

## Resumen y criterios independientes

| Grupo | Tareas | Validación independiente |
| --- | --- | --- |
| Setup+Foundational | 25 | Migración/guards/atomicidad/puertos y compatibilidad S1/S2 |
| US1 | 14 | Oferta/bloques, adyacencia, overlap y privacidad pública. |
| US2 | 18 | Snapshot aceptado, reserva pagada, concurrencia interoferta y dinero preservado. |
| US3 | 13 | Consentimiento, umbral12h/cuota2 y acceso tras reserva confirmada. |
| US4 | 11 | Unicidad tras COMPLETED, promedio y ausencia de datos privados. |
| US5 | 19 | Scopes/cinco evidencias/grants revocados y resolución separada. |
| US6 | 20 | Bandeja propia, cutoff, outbox test/lease y proveedor fallido. |
| US7 | 14 | ADMIN-MFA, motivos, categoría lógica y suspensión de sesión efectiva. |
| US8 | 19 | Snapshot/totales, auditoría inmutable y XLSX real abierto independientemente. |
| Cierre transversal | 10 | tsc/Vitest/Playwright/Excel/migración local, evidencia veraz y evaluación humana separada |

**Total**: 163 tareas; 23 oportunidades [P]; 48 operaciones HTTP y 301 campos canónicos con cita implementadora. El estado efectivo se registra en los checkboxes y en validation.md.

## Validación de la generación

IDs secuenciales/únicos; formato checkbox/etiquetas/rutas validado, todas las historias tienen pruebas/modelos/aplicación/adaptadores/rutas/UI/E2E/checkpoint y cada operación/constraint tiene responsable. No se ha aplicado0007 ni instalado SheetJS ni ejecutado pruebas de implementación al redactar tareas. Revisión de hooks before/after_tasks: no existe .specify/extensions.yml. Checklists de requisitos no se modifican.


## Registro de implementación

El corte autorizado incluye base API y US1–US8 completos en backend y frontend. Las tareas de UI, Vitest y E2E están implementadas y verificadas: 208 pruebas Vitest y 52 recorridos Playwright aprobados. Las responsabilidades pequeñas de dominio se consolidaron en `tutoring/domain/rules.ts` y `trust/domain/rules.ts`; los contratos HTTP en `packages/contracts/src/slice3.ts` con reexports por módulo. Los puertos de comandos/lecturas son puros y compartidos en `platform/application/slice3-operation-ports.ts`. Los adaptadores propietarios se inyectan desde composición.

Los contratos y recorridos de las 48 operaciones se verifican en `tests/integration/slice3-operations.test.ts` (48 respuestas HTTP exitosas verificadas contra operationId y DTO estrictos) y `tests/contracts/slice3-coverage.test.ts` (registro y denegación anónima de familias privadas). Los casos de fallo y límites se mantienen en suites separadas. No se crean archivos vacíos para replicar la descomposición inicial. `validation.md` registra comandos y resultados efectivos.

El lote de `npm test` ejecuta los proyectos unit/Workers (integración y contratos) de API y Vitest web; la invocación individual de contratos también se verificó. El build y la validación independiente XLSX están verificados. T160 está cerrada tras aprobar la suite completa (52/52 en 13.4 min). T162 requiere evaluación humana real y permanece pendiente.

Las vistas se agrupan en `features/tutoring`, `trust`, `notifications` y `administration`.
`slice3/policies.ts` concentra políticas de fechas Lima, archivos privados, rutas internas y Blob
XLSX; `slice3/shared.tsx` comparte estados, paginación y feedback. El cliente y visor privados
existentes se reutilizan sin duplicar el transporte. La composición backend incorpora el puerto
puro `review-eligibility.ts` para `canReview`, y normaliza búsqueda de tutorías con tildes.
Ningún archivo de migración aplicado fue editado.

Estado final de este corte: **162 tareas completadas y 1 pendiente (T162)**. Se preservaron
T103 del Slice 1 y T120 del Slice 2 como evaluaciones humanas pendientes. Las checklists de
revisión de requisitos no se modificaron. Resultados de cierre y límites en validation.md.
