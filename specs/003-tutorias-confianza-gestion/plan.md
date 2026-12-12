# Implementation Plan: Slice 3 — Tutorías, confianza y gestión

**Branch**: `main` (rama real; setup-plan devuelve identificador `003-tutorias-confianza-gestion`) | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Especificación Slice 3, políticas explícitas del pedido de planificación y aclaración sobre dos reprogramaciones/12 horas. Este comando diseña: no implementa funcionalidades, no instala paquetes y no aplica migraciones.

## Summary

Completar el monorepo con `tutoring`, `trust`, `notifications`, `administration` y la integración mínima de `agreements`, `payments`, `catalog`, `users`. Se conservan exactamente ocho módulos; los rótulos M06–M09 de la solicitud se corresponden con M03/M06/M07/M08 del PDF según la tabla de spec.

Tutorías especializan catalog_listings; horario aceptado se conserva en versiones del acuerdo y reservas solo se crean tras ACCEPTED. Confirmación requiere dinero CONFIRMED y disponibilidad sin solapamiento; conflicto no revierte el pago. Hasta dos reprogramaciones aceptadas, siempre bilaterales y propuestas al menos 12 h antes del inicio vigente. Sesión privada exige reserva confirmada y pago; incidentes de acuerdos permiten acceso contextual de sus partes y ADMIN asignado/MFA, máximo cinco pruebas privadas. Avisos y correo se encolan junto al negocio, con despacho de prueba en memoria. Administración incluye categorías, moderación, auditoría y XLSX válido mediante SheetJS CE aislado en infraestructura.

## Technical Context

**Language/Version**: TypeScript 7.0.2 strict; Node 24 solo herramientas. Mantener lockfile actual salvo dependencia de exportación al implementar.

**Primary Dependencies**: Hono 4.13.23, Zod 4.6.7, jose 6.3.0, pdf-lib 1.17.1; React 19.3.1, react-router-dom 7.18.7, Vite 8.4.1, Tailwind CSS 4.3.5. Nueva dependencia prevista: SheetJS CE 0.20.3 desde tarball oficial fijado e integridad, solo infrastructure. No Supabase/Express/Prisma/Next.

**Storage**: D1/SQLite y R2 privados existentes; ASSETS estáticos. 0007_slice3_tutoring_trust_admin.sql será aditiva a 0001–0006, sin nuevas tablas de negocio ni renumeración. Los campos requeridos faltantes justifican la migración; contrato en [migration-0007.md](contracts/migration-0007.md).

**Testing**: Vitest 4.1.12 unit/arquitectura + @cloudflare/vitest-plugin real D1/R2; jsonschema/OpenAPI; React Testing Library/jsdom y Playwright escritorio/360 px. Tooling independiente valida ZIP/OOXML/Excel con openpyxl; no dependencia runtime Python. Baseline registrada de S2: 104 API y 42 web, 36 E2E distintos validados entre corrida general y rechecks, no repetir afirmación de una corrida general toda verde inexistente.

**Target Platform**: Cloudflare Workers con Hono, D1/R2; navegador moderno con React y cookie HttpOnly JWT de mismo origen. Resend solo correo real; test sink en memoria sin proveedor.

**Project Type**: Monorepo web y monolito modular de cuatro capas; sin servicio Node persistente ni nuevo despliegue por módulo.

**Performance Goals**: Integridad de horarios/dinero y permisos como gates funcionales; listas 20 por defecto, máximo 50; consulta de disponibilidad hasta 31 días; exportación hasta 5000 filas/100000 celdas, sin truncado. Cifras PDF de 500 concurrentes, p95<300 ms, disponibilidad/costo requieren medición posterior; no se declaran cumplidas.

**Constraints**: Dos cambios de horario aceptados y >=43200 s de antelación de propuesta; sin diferencia económica. Evidencias máximo cinco, 1–5000000 bytes JPEG/JFIF/PNG/WebP/PDF. Reportes XLSX solo ADMIN/MFA, no-store y sin campos privados. No chat, IA, pasarela, reuniones propias, expiraciones comerciales o eliminación inventadas.

**Scale/Scope**: RF-14–21 y RF-41–54 con integración RF-06/10–13/22–40. Ocho historias, 42 FR y 10 SC de spec; no nuevas tablas de funcionalidad y no cambio del vocabulario SQL RECEIVED. Contratos completos de operaciones nuevas y extensiones compatibles de S2 en [api.md](contracts/api.md)/[openapi.json](contracts/openapi.json).

## Constitution Check

| Puerta | Antes de investigación | Después del diseño |
| --- | --- | --- |
| I: Cloudflare/stack | PASS: runtime y almacenamiento existentes | PASS: XLSX binario ESM en Worker, adaptador Resend solo correo; sin proveedores prohibidos |
| II: módulos/capas/propiedad | PASS: ocho módulos y contratos públicos | PASS: fragmentos D1 por dueño, coordinadores externos al núcleo; sin SQL/SDK/SheetJS en domain/application |
| III: consentimiento/P2P | PASS: política nueva no sustituye receptor ni comprador | PASS: dinero recibido preservado en conflicto, resolución independiente y reembolso externo separado |
| IV: tutorías | PASS: pago+acuerdo+horario, RN-09 bilateral | PASS: predicado/escritura indivisibles, interoferta y terminales; acceso no se revela por pago aislado |
| V: seguridad/calidad | PASS: JWT/CSRF/MFA y evidencia privada vigentes | PASS: guardas en commit, asignación ADMIN, outbox, auditoría inmutable, tsc y pruebas definidas |
| Anexo A | PASS: política solicitada/clarificada incorporada | PASS: dos/12h/cinco archivos/correo/Excel concretos; sin plazos o automatización ajenos |

No hay excepción constitucional. Se permite registrar acceso antes de confirmar con respuesta solo metadatos; no se revela al estudiante ni al tutor vía GET hasta los gates exigidos por el pedido. Un acuerdo solo puede restringir más el acceso. No interpretar «o según regla del acuerdo» como bypass de pago/disponibilidad. La asignación contextual continúa restringiendo lectura ADMIN de evidencia; no confiere acceso al enlace externo.

## Project Structure

### Documentation (this feature)

```text
specs/003-tutorias-confianza-gestion/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md
│   ├── openapi.json
│   ├── interfaces.md
│   ├── migration-0007.md
│   ├── events.md
│   ├── reports.md
│   └── frontend.md
└── checklists/requirements.md
```

tasks.md se generará con speckit-tasks; no forma parte de este comando.

### Source Code (repository root)

```text
apps/api/
├── migrations/0007_slice3_tutoring_trust_admin.sql        # futura implementación
├── src/modules/
│   ├── tutoring/
│   │   ├── domain/{offer,availability,reservation,reschedule,session-access}.ts
│   │   ├── application/{tutoring-service,ports,public-contracts}.ts
│   │   ├── infrastructure/{d1-tutoring-repository,d1-tutoring-mutations}.ts
│   │   └── presentation/routes.ts
│   ├── trust/
│   │   ├── domain/{review,incident,evidence-policy}.ts
│   │   ├── application/{reviews-service,incidents-service,public-contracts}.ts
│   │   ├── infrastructure/{d1-trust-repository,d1-trust-mutations,r2-incident-storage}.ts
│   │   └── presentation/routes.ts
│   ├── notifications/
│   │   ├── domain/{notification,email-task}.ts
│   │   ├── application/{notifications-service,email-dispatcher,ports,public-contracts}.ts
│   │   ├── infrastructure/{d1-notifications-repository,d1-business-events,resend-email-sender,memory-email-sender}.ts
│   │   └── presentation/routes.ts
│   ├── administration/
│   │   ├── domain/{moderation,report-criteria}.ts
│   │   ├── application/{administration-service,reports-service,ports}.ts
│   │   ├── infrastructure/{d1-admin-repository,d1-slice3-support,sheetjs-report-exporter}.ts
│   │   └── presentation/routes.ts
│   ├── users/infrastructure/d1-users-repository.ts      # enqueue de acceso compatible
│   └── {users,catalog,agreements,payments}/application/public-contracts.ts
├── src/platform/{application/slice3-operation-ports.ts,infrastructure/d1-slice3-unit-of-work.ts}
├── src/platform/media/private-evidence-inspector.ts
├── src/{composition,index}.ts
└── tests/{domain,integration,contracts,architecture}/slice3-*.test.ts
apps/web/
├── src/features/{tutoring,trust,notifications,administration}/
├── src/app/{router,session,api-client,use-operation}.ts[x]
├── src/components/layout/AppLayout.tsx
└── tests/{tutoring,trust,notifications,administration}-*.test.tsx
packages/contracts/src/{tutoring,trust,notifications,administration}.ts
e2e/slice3-*.spec.ts
```

**Structure Decision**: domain en TS puro y application con comandos/puertos sin SDK. Infrastructure de cada módulo solo escribe sus tablas mediante builders; administration no modifica users/catalog/trust saltando sus puertos. Presentation Hono/Zod adapta HTTP; contratos externos Zod se mantienen fuera del núcleo. La composición provee el coordinador de batch y adaptadores. Se puede consolidar por responsabilidad sin crear archivos vacíos.

## Diseño de coordinación

1. Nuevos comandos S3.* usan guardas aditivas sobre administration_idempotency_keys, con sesión/authVersion, MFA cuando corresponda y versiones esperadas; batch único negocio+auditoría+eventos+avisos+email. Replay reautoriza recurso actual y permiso, sin reutilizar respuestas privadas almacenadas.
2. M04 acepta tutoringSelection opcional al solicitar y tutoringTerms opcional al proponer condiciones pendientes; ambos se vuelven snapshots en la versión antes de aceptación. Campos desconocidos/actores del body siguen rechazados. Los flujos genéricos sin tutoría permanecen compatibles.
3. M05 CONFIRM_PAYMENT y M04 cancelaciones inyectan fragmentos tutoring; no copian SQL de otros módulos a application. Conflicto de reserva se registra como resultado alternativo, no excepción que deshaga dinero.
4. Tutoring usa intervalos UTC [inicio,fin); disponibilidad activa no se superpone por tutor. Reserva confirmada cabe en bloque y no se solapa con otras confirmadas. Dos reprogramaciones exitosas, guardas de plazo/CAS y una propuesta PROPOSED vigente por reserva.
5. Trust conserva estado de incidencia independiente. Descarga valida PRIVATE, contexto y pertenencia en cada solicitud. ADMIN consulta metadatos mínimos para asignar, pero no adjuntos sin asignación activa; la resolución motivada y auditoría se confirman juntas.
6. Notifications unifica outbox de acceso y negocio con payload discriminado/cifrado, delivery_mode explícito, lease_token y sink de prueba predeterminado. No hay llamada externa dentro del batch ni cola de negocio solo en memoria.
7. Categorías/usuarios/publicaciones se moderan por contratos de su dueño; suspensión incrementa auth_version y revoca sesiones. No se borra historia ni se restaura sesión al rehabilitar. Cache de catálogo solo pública conserva ADR-10; revisiones se invalidan por cambios de reputación/categoría/habilitación/especialización.
8. Exportador recibe DTO planos de snapshot sin secretos, construye XLSX y revalida ADMIN/MFA antes de auditar/entregar. Filas de texto no se convierten en fórmulas. Descarga tiene MIME XLSX real, attachment y no-store.

## Secuencia de entrega y pruebas

- Base: contratos, preflight 0007, guardas/UoW S3 y eventos nuevos, con regresión S1/S2. Aplicar 0007 solo al implementar y probar desde limpio/legado.
- US1–US3: especialización, disponibilidad, intención aceptada, reservas, conflicto pagado, acceso y reprogramación; pruebas de concurrencia reales antes del adaptador final.
- US4–US5: reseñas, reputación, cinco pruebas privadas, permisos de ambas partes y ADMIN asignado, resolución independiente.
- US6: campana/centro, no leídas, outbox test/real, leases concurrentes, fallo/proveedor incierto sin rollback de negocio.
- US7–US8: moderación/categorías, auditoría, dashboard y Excel válido, protección de texto y autorización final.
- Integración UI/E2E: dos actores y ADMIN/MFA, 360 px/teclado, archivos límite, carreras y regresiones de sesión/Blob; tsc --noEmit todos los proyectos, Vitest, Playwright y build dry-run antes de cerrar implementación.

Cobertura y matriz concreta en [quickstart.md](quickstart.md). SC humanos y metas de producción se registran como pendientes hasta medir; no cerrar T103 de Slice 1 ni T120 de Slice 2.

## Complexity Tracking

No hay violaciones que justificar. Los dos coordinadores S2/S3 son variantes de infraestructura de una misma unidad de operación, no dos arquitecturas ni nuevos módulos: permiten conservar los CHECK/triggers e historial de S2 sin reconstrucción destructiva.

## Artefactos y estado

Phase 0 completada con decisiones/fuentes en research.md. Phase 1 define modelo, migración contractual, OpenAPI, puertos, UI y guía de validación. Validación documental completada: OpenAPI3.1 formal válido, 48 operaciones,64 esquemas,585 referencias resueltas, parámetros/headers/enlaces/marcadores y git diff --check correctos; no equivalen a código implementado ni a mediciones Workers/SheetJS. No existe .specify/extensions.yml, sin hooks before/after_plan que ejecutar.


## Registro de implementación del backend

Se mantuvieron ocho módulos y cuatro capas. Las reglas pequeñas se consolidaron en `tutoring/domain/rules.ts` y `trust/domain/rules.ts`; administración y correo mantienen sus políticas puras separadas. La aplicación usa puertos TS y comandos discriminados S3; los DTO/Zod se concentran en `packages/contracts/src/slice3.ts` con exports por módulo. Composición inyecta factories D1 propietarias, UoW S3 separado de S2, almacenamiento/inspección privada de plataforma, dispatcher y exportador XLSX.

Las referencias concretas consolidadas y las tareas pendientes se mantienen en [tasks.md](tasks.md). Estado de migración, hashes, pruebas, build y validación independiente XLSX: [validation.md](validation.md). La implementación posterior de la SPA integra US1–US8, pruebas de interfaz y recorridos Playwright; su resultado efectivo está en validation.md. La evaluación humana permanece pendiente.

La UI se organiza por features `tutoring`, `trust`, `notifications` y `administration`, con políticas de fecha/archivo/rutas/descarga en `slice3`. Reutiliza el cliente autenticado, idempotencia, borradores en memoria y visor privado de S2. La guarda ADMIN comprueba el rol local y un endpoint servidor protegido por MFA antes de montar el panel. Dos ajustes backend descubiertos durante integración: puerto puro de elegibilidad de reseña para `canReview` y normalización acentuada de búsqueda de tutorías; no requieren cambiar migraciones.
