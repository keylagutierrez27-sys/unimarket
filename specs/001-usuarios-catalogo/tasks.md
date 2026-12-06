---
description: "Tareas atómicas para implementar Slice 1 de UniMarket"
---

# Tasks: Slice 1 — Usuarios, acceso y catálogo público

**Input**: Diseños de `specs/001-usuarios-catalogo/` y petición del usuario del 2026-12-06.
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/) y [quickstart.md](quickstart.md).
**Tests**: Dominio e integración HTTP con Vitest obligatorios por petición expresa;
UI y recorridos de aceptación según plan. Esta lista no ejecuta implementación.
**Organization**: Seis fases por historia, precedidas por setup/base y seguidas de cierre.

## Format: `[ID] [P?] [Story] Description`

`[P]` marca archivos independientes al entrar en su fase, con sus prerrequisitos completos.
Las tareas de historia llevan `[US1]` a `[US6]`; setup/base/cierre no llevan historia.
Ninguna tarea con TypeScript puede cerrarse sin `tsc --noEmit` correcto en todos sus
proyectos afectados. Las pruebas iniciales pueden fallar por comportamiento, nunca por
imports/tipos inexistentes: preparar stubs mínimos compilables si hacen falta y sustituirlos
durante implementación. Cada historia termina con suites aplicables verdes. No diferir
typecheck hasta el final; no marcar código incompleto como función terminada.

## Path Conventions

Rutas relativas a la raíz: `apps/api/`, `apps/web/`, `packages/contracts/`, `e2e/`.
Documentos de la feature en `specs/001-usuarios-catalogo/`.
En M01/M02, `domain` y `application` son TypeScript puro, sin Hono/Zod/jose, SQL, SDK,
lectura de entorno ni Web Crypto concreto. Usan entidades, DTO y puertos puros.
Infraestructura implementa los puertos; presentación valida HTTP y monta Hono.
Los otros seis módulos solo preparan capas/persistencia y los lectores mínimos requeridos.

### Ajustes vinculantes respecto al plan anterior

- Usar `apps/api/wrangler.toml` en lugar de wrangler.jsonc; no mantener dos configuraciones.
- GET `/api/v1/catalog` es canónico; GET `/api/v1/listings` conserva compatibilidad sin caché.
  El detalle mantiene `/api/v1/listings/:listingId`.
- Solo GET /catalog exitoso, con representación pública y sin Set-Cookie, usa Cache API.
  Otras respuestas API, errores, medios y recursos privados son no-store. Esta regla API
  no impide el alojamiento estándar de activos estáticos del frontend.
- Clave interna = origen + ruta + filtros/página normalizados + revisión vigente de D1.
  Antes de cada match, consultar revisión en primario y nunca aceptarla del cliente.
  Guardar solo proyección pública, sin variación personal por cookie/Authorization.
- Navegador: `Cache-Control: public, max-age=0, must-revalidate`; copia interna:
  `public, max-age=60`. Cada petición posterior revalida y no depende del TTL del navegador.
  No emitir cookies de sesión desde /catalog. Si Cache API falla, consultar D1; si falla
  leer revisión, devolver error no-store, sin servir una entrada antigua.
- Revisión global creciente actualizada por triggers dentro de la transacción de cambios
  que afecten respuesta pública: publicaciones/imágenes, categorías, perfil/escuela/foto,
  cuenta habilitada/verificada, facultades/escuelas y reputación. Una revisión anterior no
  puede consultarse desde ningún centro; un put tardío solo escribe su clave antigua.
  No asumir que `cache.delete()` local equivale a una purga global. La migración 0002 añade
  el mecanismo sin alterar la copia operativa de 0001; sin API de purga pagada.
- T001 actualiza el diseño/contratos antes de implementar estas diferencias; la instrucción
  actual del usuario tiene prioridad sobre rutas/configuración anteriores.

Fuentes de esta decisión:
[Cache API Cloudflare](https://developers.cloudflare.com/workers/runtime-apis/cache/)
(alcance local, cabeceras y Set-Cookie) y
[D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) (commit conjunto).

Las citas `Entity.field` se resuelven por la tabla/sección de data-model.md y el contrato
SQL que ese documento enlaza, `contracts/0001_initial.sql`. La tarea de copia de esquema
cita individualmente todos sus campos, incluidos los módulos futuros; las tareas de dominio
y aplicación citan además los campos pertinentes. No duplicar restricciones ni reinterpretarlas;
las únicas adiciones de esta petición se documentan expresamente en T001 y la migración 0002.


## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicializar monorepo y herramientas; reconciliar los ajustes expresos del usuario.

- [X] T001 Sincronizar `specs/001-usuarios-catalogo/plan.md`, `research.md`, `data-model.md`, `quickstart.md` y `contracts/{openapi.json,catalog.md,frontend.md,interfaces.md}` con Wrangler TOML, /catalog canónico, alias /listings sin caché y revisión global de caché; preservar alcance RF-01–13.
- [X] T002 Crear workspaces y scripts en `package.json`, `apps/api/package.json`, `apps/web/package.json` y `packages/contracts/package.json`; resolver peers de research R01 y fijar `package-lock.json`, sin forzar conflictos Vitest/pool Workers.
- [X] T003 Configurar TypeScript estricto en `tsconfig.base.json`, `apps/api/tsconfig.json`, `apps/web/tsconfig.json`, `apps/web/tsconfig.app.json`, `apps/web/tsconfig.node.json` y `packages/contracts/tsconfig.json`; incluir tests/config en typecheck sin ocultar errores.
- [X] T004 Crear `apps/api/src/index.ts`, `composition.ts` y las cuatro capas de los ocho módulos en `apps/api/src/modules/`; README.md de límites en capas futuras, sin endpoints RF-14+; inyectar adaptadores solo desde composición.
- [X] T005 Crear `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/vite.config.ts` y `apps/web/src/styles.css` con React, plugin Tailwind v4, BrowserRouter de react-router-dom y proxy /api al Worker.
- [X] T006 Configurar `apps/api/wrangler.toml`: main, compatibility_date, DB D1, MEDIA R2 privado, migrations_dir y ASSETS hacia ../web/dist; /api/* ejecuta Worker antes de fallback SPA; entornos separados sin secretos ni IDs inventados.
- [X] T007 Crear `apps/api/.dev.vars.example`, `apps/api/src/platform/config.ts` y actualizar `.gitignore`; validar parámetros R03–R05 y rechazar DEV_ALLOW_ANY_EMAIL en staging/producción; ningún secreto VITE_*.
- [X] T008 Configurar Vitest unitario puro, integración Workers y UI en `apps/api/vitest.config.ts`, `apps/web/vitest.config.ts` y `apps/api/tests/setup.ts`, con DB/R2 aislados y scripts vitest run sin watch ni passWithNoTests.
- [X] T009 Añadir `apps/api/tests/architecture/layers.test.ts` para rechazar dependencias externas, SQL, SDK/Web APIs concretas en domain/application y repositorios internos ajenos; permitir solo puertos TS y composición externa.
- [X] T010 Configurar `playwright.config.ts` y `e2e/support/fixtures.ts` para Vite+Wrangler locales, datos de prueba y arranque reproducible sin despliegue automático.

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Base bloqueante antes de todas las historias. Preparar persistencia futura sin implementar sus flujos.

- [X] T011 Definir DTO y esquemas HTTP en `packages/contracts/src/users.ts`, `catalog.ts` y `errors.ts` desde OpenAPI actualizado; separar tipos puros de validadores para que application no importe Zod.
- [X] T012 Definir Clock, IdGenerator, UnitOfWork y errores TS puros en `apps/api/src/platform/application/ports.ts`, sin tipos Hono/D1/R2 ni clases de infraestructura.
- [X] T013 Implementar requestId, errores, Origin, CSRF y no-store por defecto en `apps/api/src/platform/http/middleware.ts`; API desconocida devuelve JSON 404, sin registrar cookies/tokens/contraseñas.
- [X] T014 Copiar íntegro `specs/001-usuarios-catalogo/contracts/0001_initial.sql` a `apps/api/migrations/0001_initial.sql`, conservando FK/CHECK/UNIQUE/índices/triggers y semillas de los ocho módulos sin cuentas privilegiadas. Las citas canónicas de todos los campos se detallan inmediatamente debajo.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `administration_audit_entries.id`, `administration_audit_entries.actor_id`, `administration_audit_entries.action`, `administration_audit_entries.entity_type`, `administration_audit_entries.entity_id`, `administration_audit_entries.metadata_json`, `administration_audit_entries.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `administration_idempotency_keys.actor_id`, `administration_idempotency_keys.operation`, `administration_idempotency_keys.request_key`, `administration_idempotency_keys.request_hash`, `administration_idempotency_keys.status_code`, `administration_idempotency_keys.response_json`, `administration_idempotency_keys.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `administration_moderation_actions.id`, `administration_moderation_actions.admin_id`, `administration_moderation_actions.user_id`, `administration_moderation_actions.listing_id`, `administration_moderation_actions.action`, `administration_moderation_actions.reason`, `administration_moderation_actions.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `administration_mutation_guards.operation_id`, `administration_mutation_guards.entity_type`, `administration_mutation_guards.entity_id`, `administration_mutation_guards.actor_id`, `administration_mutation_guards.expected_version`, `administration_mutation_guards.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_acceptances.agreement_id`, `agreements_acceptances.version`, `agreements_acceptances.user_id`, `agreements_acceptances.accepted_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_agreements.id`, `agreements_agreements.request_id`, `agreements_agreements.listing_id`, `agreements_agreements.buyer_id`, `agreements_agreements.seller_id`, `agreements_agreements.status`, `agreements_agreements.current_version`, `agreements_agreements.lock_version`, `agreements_agreements.created_at`, `agreements_agreements.updated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_cancellations.id`, `agreements_cancellations.agreement_id`, `agreements_cancellations.requested_by`, `agreements_cancellations.reason`, `agreements_cancellations.status`, `agreements_cancellations.resolved_by`, `agreements_cancellations.created_at`, `agreements_cancellations.resolved_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_deliveries.agreement_id`, `agreements_deliveries.fulfilled_by`, `agreements_deliveries.fulfilled_at`, `agreements_deliveries.received_by`, `agreements_deliveries.received_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_requests.id`, `agreements_requests.listing_id`, `agreements_requests.buyer_id`, `agreements_requests.seller_id`, `agreements_requests.status`, `agreements_requests.created_at`, `agreements_requests.resolved_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `agreements_versions.agreement_id`, `agreements_versions.version`, `agreements_versions.amount_cents`, `agreements_versions.currency`, `agreements_versions.conditions`, `agreements_versions.due_at`, `agreements_versions.created_by`, `agreements_versions.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `catalog_categories.id`, `catalog_categories.slug`, `catalog_categories.name`, `catalog_categories.listing_type`, `catalog_categories.active`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `catalog_listing_history.listing_id`, `catalog_listing_history.version`, `catalog_listing_history.actor_id`, `catalog_listing_history.snapshot_json`, `catalog_listing_history.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `catalog_listing_images.listing_id`, `catalog_listing_images.media_id`, `catalog_listing_images.position`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `catalog_listings.id`, `catalog_listings.owner_id`, `catalog_listings.type`, `catalog_listings.category_id`, `catalog_listings.title`, `catalog_listings.description`, `catalog_listings.search_text`, `catalog_listings.price_kind`, `catalog_listings.price_cents`, `catalog_listings.currency`, `catalog_listings.condition`, `catalog_listings.service_kind`, `catalog_listings.modality`, `catalog_listings.status`, `catalog_listings.restricted`, `catalog_listings.version`, `catalog_listings.created_at`, `catalog_listings.updated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `media_objects.id`, `media_objects.owner_id`, `media_objects.object_key`, `media_objects.context`, `media_objects.content_type`, `media_objects.size_bytes`, `media_objects.sha256`, `media_objects.state`, `media_objects.claimed_entity_id`, `media_objects.claimed_at`, `media_objects.abandoned_at`, `media_objects.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `notifications_email_tasks.id`, `notifications_email_tasks.event_id`, `notifications_email_tasks.user_id`, `notifications_email_tasks.template`, `notifications_email_tasks.encrypted_payload`, `notifications_email_tasks.key_version`, `notifications_email_tasks.status`, `notifications_email_tasks.attempts`, `notifications_email_tasks.next_attempt_at`, `notifications_email_tasks.lease_until`, `notifications_email_tasks.provider_message_id`, `notifications_email_tasks.last_error_code`, `notifications_email_tasks.created_at`, `notifications_email_tasks.sent_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `notifications_events.id`, `notifications_events.event_type`, `notifications_events.aggregate_type`, `notifications_events.aggregate_id`, `notifications_events.payload_json`, `notifications_events.created_at`, `notifications_events.published_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `notifications_notifications.id`, `notifications_notifications.event_id`, `notifications_notifications.user_id`, `notifications_notifications.type`, `notifications_notifications.target_path`, `notifications_notifications.created_at`, `notifications_notifications.read_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `payments_details.id`, `payments_details.owner_id`, `payments_details.method`, `payments_details.holder_name`, `payments_details.destination_encrypted`, `payments_details.key_version`, `payments_details.active`, `payments_details.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `payments_events.id`, `payments_events.payment_id`, `payments_events.event_type`, `payments_events.actor_id`, `payments_events.report_version`, `payments_events.reason`, `payments_events.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `payments_records.id`, `payments_records.agreement_id`, `payments_records.receiver_id`, `payments_records.status`, `payments_records.received_by`, `payments_records.received_at`, `payments_records.lock_version`, `payments_records.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `payments_refunds.id`, `payments_refunds.payment_id`, `payments_refunds.amount_cents`, `payments_refunds.reason`, `payments_refunds.status`, `payments_refunds.evidence_id`, `payments_refunds.reported_by`, `payments_refunds.confirmed_by`, `payments_refunds.created_at`, `payments_refunds.confirmed_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `payments_reports.payment_id`, `payments_reports.report_version`, `payments_reports.reporter_id`, `payments_reports.amount_cents`, `payments_reports.method`, `payments_reports.paid_at`, `payments_reports.reference`, `payments_reports.evidence_id`, `payments_reports.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `trust_incident_access.incident_id`, `trust_incident_access.user_id`, `trust_incident_access.granted_by`, `trust_incident_access.justification`, `trust_incident_access.granted_at`, `trust_incident_access.revoked_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `trust_incident_evidence.incident_id`, `trust_incident_evidence.media_id`, `trust_incident_evidence.added_by`, `trust_incident_evidence.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `trust_incident_resolutions.id`, `trust_incident_resolutions.incident_id`, `trust_incident_resolutions.admin_id`, `trust_incident_resolutions.resolution`, `trust_incident_resolutions.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `trust_incidents.id`, `trust_incidents.reporter_id`, `trust_incidents.target_user_id`, `trust_incidents.target_listing_id`, `trust_incidents.target_agreement_id`, `trust_incidents.reason`, `trust_incidents.status`, `trust_incidents.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `trust_reviews.id`, `trust_reviews.agreement_id`, `trust_reviews.author_id`, `trust_reviews.subject_id`, `trust_reviews.rating`, `trust_reviews.comment`, `trust_reviews.valid`, `trust_reviews.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `tutoring_availability.id`, `tutoring_availability.tutor_id`, `tutoring_availability.starts_at`, `tutoring_availability.ends_at`, `tutoring_availability.active`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `tutoring_offers.listing_id`, `tutoring_offers.tutor_id`, `tutoring_offers.course`, `tutoring_offers.topic`, `tutoring_offers.duration_minutes`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `tutoring_reschedules.id`, `tutoring_reschedules.reservation_id`, `tutoring_reschedules.proposed_by`, `tutoring_reschedules.starts_at`, `tutoring_reschedules.ends_at`, `tutoring_reschedules.status`, `tutoring_reschedules.resolved_by`, `tutoring_reschedules.created_at`, `tutoring_reschedules.resolved_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `tutoring_reservations.id`, `tutoring_reservations.listing_id`, `tutoring_reservations.agreement_id`, `tutoring_reservations.tutor_id`, `tutoring_reservations.student_id`, `tutoring_reservations.starts_at`, `tutoring_reservations.ends_at`, `tutoring_reservations.modality`, `tutoring_reservations.status`, `tutoring_reservations.version`, `tutoring_reservations.created_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `tutoring_session_access.reservation_id`, `tutoring_session_access.access_encrypted`, `tutoring_session_access.key_version`, `tutoring_session_access.updated_by`, `tutoring_session_access.updated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_accounts.id`, `users_accounts.email`, `users_accounts.password_hash`, `users_accounts.password_salt`, `users_accounts.password_algorithm`, `users_accounts.password_iterations`, `users_accounts.password_pepper_version`, `users_accounts.role`, `users_accounts.verified_at`, `users_accounts.enabled`, `users_accounts.auth_version`, `users_accounts.created_at`, `users_accounts.updated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_auth_consumptions.token_id`, `users_auth_consumptions.operation_id`, `users_auth_consumptions.purpose`, `users_auth_consumptions.consumed_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_auth_tokens.id`, `users_auth_tokens.user_id`, `users_auth_tokens.purpose`, `users_auth_tokens.token_hash`, `users_auth_tokens.created_at`, `users_auth_tokens.expires_at`, `users_auth_tokens.consumed_at`, `users_auth_tokens.invalidated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_faculties.id`, `users_faculties.name`, `users_faculties.active`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_mfa_challenges.id`, `users_mfa_challenges.user_id`, `users_mfa_challenges.challenge_hash`, `users_mfa_challenges.created_at`, `users_mfa_challenges.expires_at`, `users_mfa_challenges.consumed_at`, `users_mfa_challenges.attempts`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_mfa_credentials.user_id`, `users_mfa_credentials.encrypted_secret`, `users_mfa_credentials.key_version`, `users_mfa_credentials.enabled_at`, `users_mfa_credentials.last_accepted_step`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_profiles.user_id`, `users_profiles.display_name`, `users_profiles.school_id`, `users_profiles.description`, `users_profiles.photo_id`, `users_profiles.version`, `users_profiles.updated_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_rate_limits.scope`, `users_rate_limits.key_hash`, `users_rate_limits.window_start`, `users_rate_limits.count`, `users_rate_limits.expires_at`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_schools.id`, `users_schools.faculty_id`, `users_schools.name`, `users_schools.active`.

  Fuente [data-model.md](data-model.md) → contrato SQL enlazado: `users_sessions.id`, `users_sessions.user_id`, `users_sessions.auth_version`, `users_sessions.created_at`, `users_sessions.expires_at`, `users_sessions.revoked_at`, `users_sessions.mfa_verified_at`.

- [X] T015 Crear `apps/api/migrations/0002_catalog_cache.sql` con `catalog_cache_state.id=1`, `revision` INTEGER creciente y triggers en la misma transacción de cambios de publicaciones/imágenes, perfiles/cuentas, categorías/directorio y reputación; adición a data-model.md documentada en T001, sin alterar la copia de 0001.
- [X] T016 Probar ambas migraciones con Vitest en `apps/api/tests/integration/schema.test.ts`: integridad/FK/semillas, guardas de consumo/CAS, medios, restricciones de futuras reservas/acuerdos y rollback de revisión; ningún endpoint futuro.
- [X] T017 Implementar AuditWriter y su adaptador mínimo en `apps/api/src/modules/administration/application/audit-writer.ts` y `infrastructure/d1-audit-writer.ts`, para acciones sensibles de este corte. Fuente: [data-model.md](data-model.md): `administration_audit_entries.actor_id`, `administration_audit_entries.action`, `administration_audit_entries.entity_id`, `administration_audit_entries.created_at`.
- [X] T018 Implementar lectores públicos puros en `apps/api/src/modules/users/application/ports.ts` y `infrastructure/d1-users-repository.ts`; allowlist y escuela→facultad sin exportar repositorios privados. Fuente: [data-model.md](data-model.md): `users_profiles.display_name`, `users_profiles.school_id`, `users_profiles.description`, `users_profiles.photo_id`, `users_accounts.enabled`, `users_accounts.verified_at`, `users_schools.faculty_id`, `users_faculties.active`.
- [X] T019 Implementar lector readonly de reputación en `apps/api/src/modules/trust/application/reputation-reader.ts` y `infrastructure/d1-reputation-reader.ts`; ausencia null/0 sin ratings ficticios ni escritura M06. Fuente: [data-model.md](data-model.md): `trust_reviews.author_id`, `trust_reviews.agreement_id`, `trust_reviews.rating`, `trust_reviews.valid`, `trust_reputation_summary.user_id`, `trust_reputation_summary.review_count`, `trust_reputation_summary.average_rating`.
- [X] T020 Crear `apps/api/tests/support/fixture.ts` y `apps/api/tests/support/fixture.ts`: cuentas verificadas, medios/ofertas, composición de prueba y reloj controlado; resúmenes simulados solo en pruebas, nunca semillas de producción.
- [X] T021 Crear cliente fetch tipado, layout y rutas públicas en `apps/web/src/app/api-client.ts`, `router.tsx` y `components/layout/AppLayout.tsx`; loading/errores y estado inicial anónimo; sesión real se conecta en US3.

## Phase 3: User Story 1 - Explorar ofertas sin crear cuenta (Priority: P1) — MVP

**Purpose**: Catálogo, detalle y oferente públicos con caché segura.

**Independent Test**: Sin cookie, combinar filtros sobre fixtures y consultar detalle/oferente; ningún dato privado ni oferta retirada se filtra, y las entradas de revisión anterior no reaparecen.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T022 [P] [US1] Escribir Vitest en `apps/api/tests/domain/rules.test.ts`: normalización, literalidad, intersección, límites y cotización excluida de rangos sin convertirla en cero; reputación ausente no satisface mínimo.
- [X] T023 [P] [US1] Escribir contratos GET /catalog, /listings, /listings/:id, /users/:id y directorios en `apps/api/tests/contracts/public-catalog.test.ts`, sin email completo, datos financieros ni referencias privadas.
- [X] T024 [P] [US1] Escribir integración en `apps/api/tests/integration/catalog-cache.test.ts`: MISS/HIT por query normalizada, revisión cambiada, rollback, dos cachés de centros simulados, put tardío, cookies, errores y exclusión de rutas privadas.
- [X] T025 [US1] Implementar consulta/predicados puros en `apps/api/src/modules/catalog/domain/search-criteria.ts`, según límites de contrato, sin SQL/Zod y sin convertir null en cero. Fuente: [data-model.md](data-model.md): `catalog_listings.search_text`, `catalog_listings.price_kind`, `catalog_listings.price_cents`, `catalog_listings.modality`, `users_schools.faculty_id`, `trust_reviews.rating`.
- [X] T026 [US1] Definir ListingQuery, CategoryReader, lectores públicos y contrato de consulta pública envuelto por el respondedor de caché en `apps/api/src/modules/catalog/application/ports.ts`, solo DTO/puertos TS según contracts/interfaces.md.
- [X] T027 [US1] Implementar SearchPublicListings, GetPublicListing y ListCategories en `apps/api/src/modules/catalog/application/catalog-service.ts`, con lectores públicos users/trust y sin repositorios internos ajenos. Fuente: [data-model.md](data-model.md): `catalog_listings.status`, `catalog_listings.restricted`, `users_accounts.enabled`, `users_accounts.verified_at`.
- [X] T028 [US1] Implementar consultas D1 preparadas en `apps/api/src/modules/catalog/infrastructure/d1-catalog-repository.ts`, filtros, paginación y orden estable, sin interpolación SQL ni N+1. Fuente: [data-model.md](data-model.md): `catalog_listings.type`, `catalog_listings.category_id`, `catalog_listings.price_cents`, `catalog_listings.modality`, `catalog_listings.search_text`, `catalog_listings.created_at`, `catalog_listings.id`, `users_profiles.school_id`, `users_schools.faculty_id`.
- [X] T029 [US1] Implementar lectura pública de imágenes sin esperar US4: puerto puro `apps/api/src/platform/application/media-ports.ts`, adaptador readonly D1/R2 `apps/api/src/platform/media/d1-media-repository.ts` y GET /media/:id en `apps/api/src/platform/http/media-routes.ts`; verificar vínculo PROFILE/LISTING visible y no-store/nosniff, excluir STAGED/ABANDONED/PAYMENT/INCIDENT; pruebas en `apps/api/tests/integration/profile.test.ts`. Fuente: [data-model.md](data-model.md): `media_objects.context`, `media_objects.state`, `media_objects.claimed_entity_id`, `users_profiles.photo_id`, `catalog_listing_images.media_id`.
- [X] T030 [US1] Implementar `apps/api/src/modules/catalog/infrastructure/cloudflare-catalog-cache.ts`: revisión de primario antes del match, clave por query/revisión, TTL interno 60 s y revalidación externa; solo proyección pública sin Set-Cookie.
- [X] T031 [US1] Montar Hono/Zod en `apps/api/src/modules/catalog/presentation/routes.ts` y `users/presentation/routes.ts`: /catalog cacheado, alias /listings/detalle/directorios/oferente no-store; wiring en `apps/api/src/composition.ts` sin reglas en controladores.
- [X] T032 [US1] Completar `apps/api/tests/integration/catalog-cache.test.ts` con triggers 0002: cambios de perfil/restricción/imagen/reputación invalidan lógicamente; la primera petición iniciada después del commit no recibe revisión previa.
- [X] T033 [US1] Crear `apps/web/src/features/catalog/CatalogPage.tsx` y `CatalogFilters.tsx` con query string, soles↔céntimos exactos, filtros/paginación y cancelación de requests previos; consumir GET /api/v1/catalog.
- [X] T034 [US1] Crear `apps/web/src/features/catalog/ListingDetailPage.tsx` y `PublicUserPage.tsx`, allowlist, sin valoraciones inventadas ni botones operativos de compra/reserva; conectar `apps/web/src/app/router.tsx`.
- [X] T035 [US1] Probar UI/estados con Vitest en `apps/web/tests/catalog.test.tsx` y recorrido sin cuenta en `e2e/us1-public-catalog.spec.ts`, incluyendo respuestas fuera de orden y recarga directa SPA.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 4: User Story 2 - Crear y verificar una cuenta institucional (Priority: P1)

**Purpose**: Alta, verificación y reenvío sin abrir acceso privado.

**Independent Test**: Registrar y verificar correo institucional, probar excepción controlada, unicidad concurrente, propósito y vencimiento sin depender de publicaciones.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T036 [P] [US2] Escribir Vitest en `apps/api/tests/domain/rules.test.ts` para normalización, dominio exacto/sufijos engañosos y política de pruebas inyectada, sin leer entorno en dominio.
- [X] T037 [P] [US2] Escribir contrato/integración register/verify-email/resend en `apps/api/tests/integration/registration.test.ts`: unicidad, consumo concurrente, expiración, propósito y fallo de correo con respuesta genérica.
- [X] T038 [US2] Implementar Email y el DTO de cuenta (reglas puras de registro/perfil y autorización en aplicación) en `apps/api/src/modules/users/domain/email.ts` y `apps/api/src/modules/users/application/ports.ts`, dominio admitido por política inyectada y asignación pública solo STUDENT. Fuente: [data-model.md](data-model.md): `users_accounts.email`, `users_accounts.role`, `users_accounts.enabled`, `users_accounts.verified_at`, `users_accounts.auth_version`.
- [X] T039 [US2] Implementar AuthToken puro en `apps/api/src/modules/users/domain/auth-token.ts`, propósito/consumo/vigencia sin criptografía concreta. Fuente: [data-model.md](data-model.md): `users_auth_tokens.purpose`, `users_auth_tokens.created_at`, `users_auth_tokens.expires_at`, `users_auth_tokens.consumed_at`, `users_auth_tokens.invalidated_at`.
- [X] T040 [US2] Definir PasswordHasher, TokenSecrets, AccountRepository, AuthTokenRepository, AuthEmailOutbox y AbuseLimiter en `apps/api/src/modules/users/application/ports.ts`, sin Web Crypto/Resend/Zod/Cloudflare.
- [X] T041 [US2] Implementar PBKDF2/pepper, tokens y hashes en `apps/api/src/modules/users/infrastructure/web-crypto-security.ts`, parámetros de R03/R04 y pruebas de vectores en `apps/api/tests/integration/crypto.test.ts`. Fuente: [data-model.md](data-model.md): `users_accounts.password_hash`, `users_accounts.password_salt`, `users_accounts.password_algorithm`, `users_accounts.password_iterations`, `users_accounts.password_pepper_version`, `users_auth_tokens.token_hash`.
- [X] T042 [US2] Implementar repositorio y emisión/consumo guardado en `apps/api/src/modules/users/infrastructure/d1-users-repository.ts`, batch y respuestas genéricas; cero filas no permite efectos secundarios. Fuente: [data-model.md](data-model.md): `users_auth_consumptions.token_id`, `users_auth_consumptions.operation_id`, `users_auth_consumptions.purpose`, `users_auth_consumptions.consumed_at`, `users_profiles.user_id`.
- [X] T043 [US2] Implementar límites R04 en `apps/api/src/modules/users/infrastructure/d1-users-repository.ts` y Vitest `apps/api/tests/integration/security.test.ts`, con contadores atómicos y 429/Retry-After. Fuente: [data-model.md](data-model.md): `users_rate_limits.scope`, `users_rate_limits.key_hash`, `users_rate_limits.window_start`, `users_rate_limits.count`, `users_rate_limits.expires_at`.
- [X] T044 [US2] Implementar outbox cifrado de correo esencial en `apps/api/src/modules/notifications/infrastructure/auth-email-outbox.ts` y `auth-email-outbox.ts`, lease/idempotencia/reintentos y captura segura local; sin centro M07. Fuente: [data-model.md](data-model.md): `notifications_events.id`, `notifications_events.payload_json`, `notifications_email_tasks.status`, `notifications_email_tasks.attempts`, `notifications_email_tasks.lease_until`.
- [X] T045 [US2] Implementar RegisterStudent, VerifyEmail y ResendVerification en `apps/api/src/modules/users/application/users-service.ts`, coordinando puertos de cuenta/token/outbox/auditoría sin envío de correo dentro del batch.
- [X] T046 [US2] Montar register/verify-email/resend en `apps/api/src/modules/users/presentation/routes.ts`, Zod/Origin en borde y respuestas genéricas; conectar scheduled del outbox en `apps/api/src/index.ts`.
- [X] T047 [US2] Crear `apps/web/src/features/auth/RegisterPage.tsx` y `VerifyEmailPage.tsx`, reenvío, retirar fragmento antes de requests y POST explícito; visitar un enlace por GET nunca consume token.
- [X] T048 [US2] Completar Vitest de límites de 24 h, reenvío, rollback/outbox en `apps/api/tests/integration/registration.test.ts`, UI en `apps/web/tests/registration.test.tsx` y recorrido `e2e/us2-registration.spec.ts`.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 5: User Story 3 - Acceder, cerrar sesión y recuperar acceso (Priority: P1)

**Purpose**: Sesiones revocables, recuperación y segundo factor ADMIN.

**Independent Test**: Con cuentas fixture iniciar/cerrar sesión, rechazar reutilización, recuperar contraseña y probar ADMIN con/sin OTP sin publicaciones.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T049 [P] [US3] Escribir Vitest de sesión con reloj/puertos en `apps/api/tests/domain/profile-session.test.ts`, vigencia/revocación/authVersion sin JWT concreto en dominio.
- [X] T050 [P] [US3] Escribir contratos login/session/logout/forgot/reset en `apps/api/tests/integration/auth-session.test.ts` y MFA en `apps/api/tests/integration/auth-session.test.ts`, propósito/reuso y sesiones antiguas.
- [X] T051 [US3] Implementar Session y el DTO de desafío administrativo en `apps/api/src/modules/users/domain/session.ts` y `apps/api/src/modules/users/application/ports.ts`, métodos autenticados y estado actual sin SDK. Fuente: [data-model.md](data-model.md): `users_sessions.auth_version`, `users_sessions.created_at`, `users_sessions.expires_at`, `users_sessions.revoked_at`, `users_sessions.mfa_verified_at`, `users_mfa_challenges.expires_at`, `users_mfa_challenges.consumed_at`, `users_mfa_challenges.attempts`.
- [X] T052 [US3] Definir JwtCodec, SessionRepository y MfaPort en `apps/api/src/modules/users/application/ports.ts`, solo DTO/errores TS y sin duplicar puertos de registro.
- [X] T053 [US3] Implementar ES256 y kid en `apps/api/src/modules/users/infrastructure/web-crypto-security.ts`, validar firma/algoritmo/iss/aud/exp/sid/authVersion/amr, nunca autorizar por decode sin firma.
- [X] T054 [US3] Implementar sesiones primarias D1 en `apps/api/src/modules/users/infrastructure/d1-users-repository.ts`: crear, consultar cuenta vigente, revocar sid y todas las sesiones; cookie pertenece al borde HTTP. Fuente: [data-model.md](data-model.md): `users_sessions.id`, `users_sessions.user_id`, `users_sessions.auth_version`, `users_accounts.role`, `users_accounts.enabled`, `users_accounts.verified_at`.
- [X] T055 [US3] Implementar TOTP y desafíos en `apps/api/src/modules/users/infrastructure/web-crypto-security.ts` y `d1-users-repository.ts`, AES-GCM, intentos, consumo y rechazo del paso reutilizado. Fuente: [data-model.md](data-model.md): `users_mfa_credentials.encrypted_secret`, `users_mfa_credentials.key_version`, `users_mfa_credentials.last_accepted_step`, `users_mfa_challenges.challenge_hash`, `users_mfa_challenges.attempts`.
- [X] T056 [US3] Implementar Login y CompleteAdminMfa en `apps/api/src/modules/users/application/users-service.ts`, error genérico de credenciales y sesión ADMIN solo tras OTP, con puertos puros.
- [X] T057 [US3] Implementar GetSession y Logout en `apps/api/src/modules/users/application/users-service.ts`, revocación efectiva/idempotente del sid actual y resultado anónimo para sesión inexistente.
- [X] T058 [US3] Implementar RequestPasswordReset y ResetPassword en `apps/api/src/modules/users/application/users-service.ts`, cambio y revocación atómicos, consumo único incluso en carrera. Fuente: [data-model.md](data-model.md): `users_auth_tokens.purpose`, `users_auth_tokens.expires_at`, `users_auth_consumptions.token_id`, `users_accounts.auth_version`, `users_sessions.revoked_at`.
- [X] T059 [US3] Montar login/mfa/session/logout en `apps/api/src/modules/users/presentation/routes.ts`, cookie HttpOnly y CSRF/no-store, sin JWT en JSON.
- [X] T060 [US3] Montar forgot/reset en `apps/api/src/modules/users/presentation/routes.ts`, respuestas genéricas y control de abuso; ningún secreto en URL de API.
- [X] T061 [US3] Conectar validación de identidad/actor en `apps/api/src/modules/users/presentation/routes.ts` y `apps/api/src/composition.ts`, con estado D1 actual y CSRF; propiedad se valida en casos de uso, no actorId del cuerpo.
- [X] T062 [US3] Crear provisión local controlada `apps/api/scripts/provision-admin.ts` y `apps/api/scripts/README.md`, entrada de secretos sin log y enrolamiento TOTP; sin endpoint público ni contraseña seed.
- [X] T063 [US3] Implementar `apps/web/src/app/session.tsx`: rehidratación/loading, CSRF en memoria, cookie solo navegador y returnTo interno; logout confirma revocación antes de informar éxito, fallos permiten reintentar.
- [X] T064 [US3] Crear `apps/web/src/features/auth/LoginPage.tsx` con challenge TOTP y mensajes del contrato, sin persistir JWT/contraseña en storage.
- [X] T065 [US3] Crear `apps/web/src/features/auth/RecoverPasswordPage.tsx` y `ResetPasswordPage.tsx`, fragmento eliminado, errores de vigencia y éxito sin consumir por GET.
- [X] T066 [US3] Completar Vitest en `apps/api/tests/integration/auth-session.test.ts`: recuperación concurrente, revocación real, spoof de rol, Origin/CSRF, caducidad y MFA; UI `apps/web/tests/session.test.tsx` y `e2e/us3-access.spec.ts`.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 6: User Story 4 - Mantener el perfil propio (Priority: P2)

**Purpose**: Edición de perfil y medio privado hasta vincularlo.

**Independent Test**: Con sesión fixture editar perfil/escuela/foto; rechazo de actor ajeno, límites y conflicto CAS no altera versión válida ni publica objetos staged.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T067 [P] [US4] Escribir Vitest de perfil en `apps/api/tests/domain/profile-session.test.ts`, campos editables/escuela/propiedad y actualización por versión, sin SDK ni HTTP en dominio.
- [X] T068 [P] [US4] Escribir integración GET/PATCH /me y medios en `apps/api/tests/integration/profile.test.ts`, escuelas, CAS, actor ajeno y efecto sobre revisión de catálogo.
- [X] T069 [US4] Implementar `apps/api/src/modules/users/domain/profile.ts`, campos editables limitados y control por versión sin permitir correo/rol/habilitación. Fuente: [data-model.md](data-model.md): `users_profiles.display_name`, `users_profiles.school_id`, `users_profiles.description`, `users_profiles.photo_id`, `users_profiles.version`.
- [X] T070 [US4] Definir ImageInspector, ObjectStorage y MediaRepository en `apps/api/src/platform/application/media-ports.ts`, reglas puras reutilizables en `apps/api/src/platform/domain/image-policy.ts`, sin importar infraestructura desde users/catalog. Fuente: [data-model.md](data-model.md): `media_objects.context`, `media_objects.content_type`, `media_objects.size_bytes`, `media_objects.owner_id`, `media_objects.state`, `media_objects.claimed_entity_id`.
- [X] T071 [US4] Implementar inspector acotado y adaptador R2 en `apps/api/src/platform/media/r2-image-storage.ts`, contenido real/tamaño/MIME, carga individual y ninguna clave pública; pruebas en `apps/api/tests/integration/image-inspector.test.ts`.
- [X] T072 [US4] Implementar `apps/api/src/platform/media/d1-media-repository.ts`, metadatos/vínculo/abandono y autorización; sin transacción R2+D1 ficticia ni borrado físico automático. Fuente: [data-model.md](data-model.md): `media_objects.object_key`, `media_objects.state`, `media_objects.claimed_entity_id`, `media_objects.claimed_at`, `media_objects.abandoned_at`, `users_profiles.photo_id`, `catalog_listing_images.media_id`.
- [X] T073 [US4] Implementar `apps/api/src/modules/users/infrastructure/d1-users-repository.ts`, batch guardado de perfil/foto, historial/auditoría y revisión; un conflicto revierte todos los efectos. Fuente: [data-model.md](data-model.md): `users_profiles.version`, `administration_mutation_guards.operation_id`, `administration_mutation_guards.entity_type`, `administration_mutation_guards.expected_version`, `administration_mutation_guards.actor_id`.
- [X] T074 [US4] Implementar GetOwnProfile y UpdateOwnProfile en `apps/api/src/modules/users/application/users-service.ts`, escuela/propiedad mediante puertos y ninguna dependencia a repositorio ajeno.
- [X] T075 [US4] Implementar UploadOwnImage/PreviewOwnImage/AbandonStagedImage/GetPublicImage en `apps/api/src/platform/application/media-use-cases.ts`, contexto explícito, vínculo público vigente y exclusión PAYMENT/INCIDENT.
- [X] T076 [US4] Montar GET/PATCH /me en `apps/api/src/modules/users/presentation/routes.ts` y rutas privadas /me/media en `apps/api/src/platform/http/media-routes.ts`, reutilizando GET /media de US1 sin duplicar handlers, Hono/Zod/no-store/nosniff y autorización antes de R2.get.
- [X] T077 [US4] Crear `apps/web/src/features/profile/ProfilePage.tsx`, directorio, añadir/reemplazar/quitar foto, progreso, guardar versión/IDs y conservar borrador ante 409 sin sobrescribir.
- [X] T078 [US4] Completar casos límite y fallos R2/D1 en `apps/api/tests/integration/profile.test.ts`, UI `apps/web/tests/profile.test.tsx` y recorrido `e2e/us4-profile.spec.ts`; ninguna fuga STAGED/ABANDONED ni medio ajeno.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 7: User Story 5 - Publicar y gestionar productos propios (Priority: P2)

**Purpose**: Productos y panel propio con mutaciones e invalidación.

**Independent Test**: Con cuentas/medios fixture crear, editar, pausar, reactivar y vender; los rechazos de precio/conservación/actor/CAS dejan catálogo, medios e historial coherentes.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T079 [P] [US5] Escribir Vitest en `apps/api/tests/domain/rules.test.ts`, campos canónicos, identidad, imágenes y transiciones; ninguna prueba de persistencia sustituye reglas de dominio.
- [X] T080 [P] [US5] Escribir contratos /me/listings y status en `apps/api/tests/contracts/coverage.test.ts` e integración de rol/propiedad/versión/restricción en `apps/api/tests/integration/listings.test.ts`.
- [X] T081 [US5] Implementar Listing/Product y estados en `apps/api/src/modules/catalog/domain/listing.ts` y `listing.ts`, sin Hono/Zod/SQL. Fuente: [data-model.md](data-model.md): `catalog_listings.owner_id`, `catalog_listings.type`, `catalog_listings.category_id`, `catalog_listings.title`, `catalog_listings.description`, `catalog_listings.price_kind`, `catalog_listings.price_cents`, `catalog_listings.currency`, `catalog_listings.condition`, `catalog_listings.status`, `catalog_listings.restricted`, `catalog_listings.version`, `catalog_listing_images.position`, `catalog_listing_images.media_id`.
- [X] T082 [US5] Definir ListingRepository de escritura, EligibilityReader, medios y UnitOfWork en `apps/api/src/modules/catalog/application/ports.ts`, reusando contratos puros y sin DTO Zod en aplicación.
- [X] T083 [US5] Implementar `apps/api/src/modules/catalog/infrastructure/d1-catalog-repository.ts`, guarda CAS, reclamación por entidad, historial y activación atómica; no confiar en UPDATE cero-filas. Fuente: [data-model.md](data-model.md): `administration_mutation_guards.entity_id`, `administration_mutation_guards.expected_version`, `catalog_listings.version`, `catalog_listing_history.listing_id`, `catalog_listing_history.version`, `catalog_listing_history.actor_id`, `catalog_listing_history.snapshot_json`, `catalog_listing_images.position`, `media_objects.claimed_entity_id`.
- [X] T084 [US5] Implementar PublishProduct en `apps/api/src/modules/catalog/application/catalog-service.ts`, elegibilidad/categoría/imágenes propias y activación después de vínculos válidos; no inferir venta/pago.
- [X] T085 [US5] Implementar ListOwnListings/GetOwnListing en `apps/api/src/modules/catalog/application/catalog-service.ts` y `infrastructure/d1-catalog-repository.ts`, PrivateListing con todos sus estados y ID ajeno como no encontrado.
- [X] T086 [US5] Implementar UpdateOwnListing en `apps/api/src/modules/catalog/application/catalog-service.ts`, reemplazo editable por variante, orden de imágenes, histórico y versión esperada sin cambiar identidad.
- [X] T087 [US5] Implementar ChangeListingStatus en `apps/api/src/modules/catalog/application/catalog-service.ts`, no-op con versión vigente, revalidación al reactivar y restricción administrativa independiente.
- [X] T088 [US5] Montar Hono/Zod en `apps/api/src/modules/catalog/presentation/routes.ts`, gestión propia con sesión/CSRF, errores 409 y DTO privado no-store; integrar `apps/api/src/composition.ts`.
- [X] T089 [US5] Verificar invalidación de todas las mutaciones sobre `apps/api/src/modules/catalog/infrastructure/d1-catalog-repository.ts` en `apps/api/tests/integration/catalog-cache.test.ts`: crear/editar/pausar/reactivar/vender, rollback y put tardío no devuelven revisión inválida.
- [X] T090 [US5] Crear `apps/web/src/features/my-listings/MyListingsPage.tsx`, paginación propia y acciones según estado con confirmación y errores; ninguna gestión de publicación ajena.
- [X] T091 [US5] Crear `apps/web/src/features/my-listings/ProductForm.tsx`, `NewListingPage.tsx` y `EditListingPage.tsx`, uploads separados, orden/cupos, conversión exacta de precio y control CAS.
- [X] T092 [US5] Completar Vitest en `apps/api/tests/integration/listings.test.ts`, UI `apps/web/tests/my-listings.test.tsx` y `e2e/us5-products.spec.ts`, incluidos oferta retirada y catálogo invalidado.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 8: User Story 6 - Ofrecer servicios con tarifas claras (Priority: P2)

**Purpose**: Servicios reutilizando gestión sin habilitar reservas.

**Independent Test**: Con sesión fixture publicar cuatro clases y modalidades con tarifa fija/cotización, gestionar disponibilidad y observar filtros sin precio cero inventado.

### Tests e implementación

Primero pruebas de comportamiento/contrato; luego núcleo, adaptadores, rutas y UI.

- [X] T093 [P] [US6] Escribir Vitest de Service en `apps/api/tests/domain/rules.test.ts`, tarifa exclusiva, categoría/clase/modalidad, no vendido y cotización excluida de filtros numéricos.
- [X] T094 [P] [US6] Escribir integración en `apps/api/tests/integration/listings.test.ts`, variantes/gestión/DTO y ausencia de horarios/reservas/acuerdos/pagos al publicar tutoría.
- [X] T095 [US6] Implementar Service/Pricing en `apps/api/src/modules/catalog/domain/listing.ts` y `listing.ts`, invariantes puras sin duplicar reglas Listing. Fuente: [data-model.md](data-model.md): `catalog_listings.type`, `catalog_listings.service_kind`, `catalog_listings.modality`, `catalog_listings.price_kind`, `catalog_listings.price_cents`, `catalog_listings.condition`, `catalog_categories.listing_type`.
- [X] T096 [US6] Implementar PublishService en `apps/api/src/modules/catalog/application/catalog-service.ts`, categoría/clase e imagen opcional mediante puertos; update/status usan invariantes de variante, sin SQL en presentation.
- [X] T097 [US6] Conectar SERVICE en `apps/api/src/modules/catalog/presentation/routes.ts` y `infrastructure/d1-catalog-repository.ts`, tipo inmutable y revisión al editar modalidad/cotización.
- [X] T098 [US6] Crear `apps/web/src/features/my-listings/ServiceForm.tsx` y conectarlo a `NewListingPage.tsx`/`EditListingPage.tsx`, modalidad y tarifa exclusiva, “Por cotización” sin precio cero ni reservas.
- [X] T099 [US6] Completar Vitest en `apps/api/tests/integration/listings.test.ts`, UI `apps/web/tests/service-form.test.tsx` y `e2e/us6-services.spec.ts`, filtros precio/modalidad sobre productos y servicios.

**Checkpoint**: Demostrar la prueba independiente; suites aplicables verdes y typecheck de todos los proyectos afectados sin errores.

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Cerrar criterios del curso y evidencia sin despliegue automático ni metas no medidas.

- [X] T100 Revalidar operaciones de `specs/001-usuarios-catalogo/contracts/openapi.json` y comprobar rutas montadas con `apps/api/tests/contracts/coverage.test.ts`, incluido /catalog/alias, sin endpoints RF-14+ ni campos privados públicos.
- [X] T101 Completar `apps/api/tests/integration/catalog-cache.test.ts`: Cache API solo /catalog, ninguna respuesta privada/error/media/Set-Cookie; revisión por cambios de perfil/restricción y primario entre centros simulados.
- [X] T102 Ejecutar `apps/api/tests/architecture/layers.test.ts` y `apps/api/tests/integration/security.test.ts`, roles, secretos en logs, CSRF/token/MFA, SQL parametrizado y fallos de dependencias; corregir cualquier incumplimiento.
- [ ] T103 Verificar UI móvil/teclado, estados y recorridos de `e2e/`; registrar evaluación real SC-006/SC-007 con participantes en `specs/001-usuarios-catalogo/validation.md`, sin sustituirla por resultados inventados.
- [X] T104 Actualizar `README.md`, `specs/001-usuarios-catalogo/quickstart.md` y `validation.md` con setup, Wrangler TOML, migraciones/correo de prueba/comandos y trazabilidad RF-01–13/SC-001–007; distinguir evidencia local de condiciones de producción.
- [X] T105 Ejecutar `npm exec --workspace apps/api -- tsc --noEmit`, `npm exec --workspace apps/web -- tsc --noEmit -p tsconfig.app.json`, `npm exec --workspace apps/web -- tsc --noEmit -p tsconfig.node.json` y `npm exec --workspace packages/contracts -- tsc --noEmit`; registrar cero errores, comandos/alcance en `specs/001-usuarios-catalogo/validation.md`.
- [X] T106 Ejecutar Vitest no interactivo verde en API/web con `npm run test:unit`, `npm run test:integration` y `npm run test:contracts`, scripts de `package.json`; registrar resultados reales en `specs/001-usuarios-catalogo/validation.md`, sin omitir fallos ni usar passWithNoTests.
- [X] T107 Ejecutar `npm run build` y `npm run test:e2e` según `playwright.config.ts`; registrar resultados/bloqueos en `specs/001-usuarios-catalogo/validation.md`, sin cerrar el slice si faltan comprobaciones requeridas ni desplegar por defecto.

## Dependencies & Execution Order

### Phase Dependencies

Setup → Foundational bloquea todas las historias. Dentro de una fase seguir IDs, salvo las
pruebas iniciales [P] que no dependen entre sí. Los archivos compartidos de composición,
router, package y contratos se integran en serie, sin ediciones concurrentes.

### User Story Dependencies

```mermaid
flowchart LR
  Setup --> Base
  Base --> US1
  Base --> US2
  US2 --> US3
  US3 --> US4
  US4 --> US5
  US5 --> US6
  US1 --> Cierre
  US6 --> Cierre
```

US1 usa fixtures y lectores readonly; no depende de altas ni ventas. US2 puede avanzar junto
a US1 al terminar base. US3 reutiliza credenciales/token/outbox de US2; US4 requiere sesión
US3; US5 reutiliza medios de US4; US6 reutiliza gestión de US5. Cierre requiere las seis.
Para probar una historia por separado se usan cuentas/medios fixture, sin declarar
construidas sus dependencias. Orden de entrega recomendado: US1 → US2 → US3 → US4 → US5 → US6.

### Within Each User Story

Pruebas primero, entidades/puertos antes de casos de uso, adaptadores y borde HTTP; integrar
UI y verificar el recorrido. Un adaptador implementado antes de un caso de uso depende
solo del puerto ya definido. Ningún controlador decide reglas de negocio; ningún caso
de uso conoce D1/R2/Hono/Zod/Cache API. Stub de un test rojo no acredita función completada.

### Parallel Opportunities

- US1: T022, T023, T024 en archivos distintos una vez cerrados sus prerrequisitos.
- US2: T036, T037 en archivos distintos una vez cerrados sus prerrequisitos.
- US3: T049, T050 en archivos distintos una vez cerrados sus prerrequisitos.
- US4: T067, T068 en archivos distintos una vez cerrados sus prerrequisitos.
- US5: T079, T080 en archivos distintos una vez cerrados sus prerrequisitos.
- US6: T093, T094 en archivos distintos una vez cerrados sus prerrequisitos.

US1/US2 pueden avanzar en paralelo tras base; coordinar la integración de composición.
No ejecutar US4/US5/US6 sin sus dependencias reales ni paralelizar archivos compartidos.

## Parallel Example: User Story 1

### US1

Después de cerrar base y dependencias de la historia:

```text
T022: Escribir Vitest en `apps/api/tests/domain/rules.test.ts`: normalización, literalidad, intersección, límites y cotización excluida de rangos sin convertirla en cero; reputación ausente no satisface mínimo.
T023: Escribir contratos GET /catalog, /listings, /listings/:id, /users/:id y directorios en `apps/api/tests/contracts/public-catalog.test.ts`, sin email completo, datos financieros ni referencias privadas.
T024: Escribir integración en `apps/api/tests/integration/catalog-cache.test.ts`: MISS/HIT por query normalizada, revisión cambiada, rollback, dos cachés de centros simulados, put tardío, cookies, errores y exclusión de rutas privadas.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

### US2

Después de cerrar base y dependencias de la historia:

```text
T036: Escribir Vitest en `apps/api/tests/domain/rules.test.ts` para normalización, dominio exacto/sufijos engañosos y política de pruebas inyectada, sin leer entorno en dominio.
T037: Escribir contrato/integración register/verify-email/resend en `apps/api/tests/integration/registration.test.ts`: unicidad, consumo concurrente, expiración, propósito y fallo de correo con respuesta genérica.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

### US3

Después de cerrar base y dependencias de la historia:

```text
T049: Escribir Vitest de sesión con reloj/puertos en `apps/api/tests/domain/profile-session.test.ts`, vigencia/revocación/authVersion sin JWT concreto en dominio.
T050: Escribir contratos login/session/logout/forgot/reset en `apps/api/tests/integration/auth-session.test.ts` y MFA en `apps/api/tests/integration/auth-session.test.ts`, propósito/reuso y sesiones antiguas.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

### US4

Después de cerrar base y dependencias de la historia:

```text
T067: Escribir Vitest de perfil en `apps/api/tests/domain/profile-session.test.ts`, campos editables/escuela/propiedad y actualización por versión, sin SDK ni HTTP en dominio.
T068: Escribir integración GET/PATCH /me y medios en `apps/api/tests/integration/profile.test.ts`, escuelas, CAS, actor ajeno y efecto sobre revisión de catálogo.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

### US5

Después de cerrar base y dependencias de la historia:

```text
T079: Escribir Vitest en `apps/api/tests/domain/rules.test.ts`, campos canónicos, identidad, imágenes y transiciones; ninguna prueba de persistencia sustituye reglas de dominio.
T080: Escribir contratos /me/listings y status en `apps/api/tests/contracts/coverage.test.ts` e integración de rol/propiedad/versión/restricción en `apps/api/tests/integration/listings.test.ts`.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

### US6

Después de cerrar base y dependencias de la historia:

```text
T093: Escribir Vitest de Service en `apps/api/tests/domain/rules.test.ts`, tarifa exclusiva, categoría/clase/modalidad, no vendido y cotización excluida de filtros numéricos.
T094: Escribir integración en `apps/api/tests/integration/listings.test.ts`, variantes/gestión/DTO y ausencia de horarios/reservas/acuerdos/pagos al publicar tutoría.
```

Consolidar las pruebas antes de las tareas de implementación siguientes de esa historia.

## Implementation Strategy

### MVP First (User Story 1 Only)

Completar setup/base y US1; demostrar búsqueda, filtros, detalle y oferente sin cuenta con
datos fixture, incluyendo caché/privacidad. Este MVP público no equivale al Slice 1 completo
y no debe ofrecer acciones ficticias de compra, reserva o pagos.

### Incremental Delivery

Agregar registro/verificación, acceso/recuperación, perfil/medios, productos/panel propio
y servicios en el orden indicado, manteniendo regresión de historias anteriores.
Completar el cierre transversal al finalizar las seis. No desplegar por esta lista.

### Parallel Team Strategy

Después de base, US1 y US2 pueden desarrollarse por separado, coordinando cambios de
composición. Dentro de cada historia solo los grupos [P] definidos son paralelos por defecto.
Mantener seriales los cambios posteriores en adaptadores y formularios reutilizados.

## Notes

- Estado actualizado tras implementar y verificar el alcance backend solicitado; los pendientes conservan trabajo de frontend/E2E o tareas mixtas.
- Conservar datos/cambios del usuario; no recrear el repositorio ni borrar su historial.
- Límites/TTL se toman del modelo/contratos; esta lista no redefine sus restricciones.
- Reservas, acuerdos, pagos, evidencias y accesos privados jamás se cachean.
- Gate de tarea con código: tsc correcto. Gate de historia: Vitest aplicable verde.
  Gate final: typecheck API/web/contracts, Vitest, build y recorridos de aceptación.
- No marcar completos tests externos o evaluación con personas que no se ejecutaron;
  registrar el bloqueo y no declarar cumplidos SC-006/SC-007 ni metas no medidas.

### Resumen de cobertura

| Grupo | Tareas | Criterio independiente |
| --- | --- | --- |
| Phase 1 | 10 | Inicializar monorepo y herramientas; reconciliar los ajustes expresos del usuario. |
| Phase 2 | 11 | Base bloqueante antes de todas las historias. Preparar persistencia futura sin implementar sus flujos. |
| US1 | 14 | Sin cookie, combinar filtros sobre fixtures y consultar detalle/oferente; ningún dato privado ni oferta retirada se filtra, y las entradas de revisión anterior no reaparecen. |
| US2 | 13 | Registrar y verificar correo institucional, probar excepción controlada, unicidad concurrente, propósito y vencimiento sin depender de publicaciones. |
| US3 | 18 | Con cuentas fixture iniciar/cerrar sesión, rechazar reutilización, recuperar contraseña y probar ADMIN con/sin OTP sin publicaciones. |
| US4 | 12 | Con sesión fixture editar perfil/escuela/foto; rechazo de actor ajeno, límites y conflicto CAS no altera versión válida ni publica objetos staged. |
| US5 | 14 | Con cuentas/medios fixture crear, editar, pausar, reactivar y vender; los rechazos de precio/conservación/actor/CAS dejan catálogo, medios e historial coherentes. |
| US6 | 7 | Con sesión fixture publicar cuatro clases y modalidades con tarifa fija/cotización, gestionar disponibilidad y observar filtros sin precio cero inventado. |
| Phase 9 | 8 | Cerrar criterios del curso y evidencia sin despliegue automático ni metas no medidas. |

**Total**: 107 tareas; 13 marcadas `[P]`.


## Seguimiento de implementación — 2026-12-06

**106 tareas completas; T103 parcialmente realizada y pendiente de evaluación humana.**
US1–US6 están implementadas en API y SPA. Se verificaron tipos, Vitest, build y 14
recorridos Playwright contra Workers/D1/R2 locales (escritorio y móvil). No se desplegó.

Casos de uso consolidados por módulo en UsersService/CatalogService y adaptadores D1;
formulario común ListingEditor con variantes ProductForm/ServiceForm. Se mantienen las
responsabilidades y dirección de dependencias; no se exigen archivos vacíos por caso de uso.

T103: comprobación automática de las seis historias en escritorio y móvil de 360 px,
catálogo de 390 px sin desborde y enlace de salto mediante teclado realizadas.
La evaluación real SC-006/SC-007 con 10 participantes permanece **pendiente** por indicación
expresa del usuario: «Todavía no; dejar evaluación humana pendiente». No se inventan
participantes, tiempos, porcentajes ni resultados de usabilidad. El slice no se declara
aceptado integralmente mientras falte esa evidencia. Checklists de requisitos sin cambios.

Comandos, resultados y límites: [validation.md](validation.md).
