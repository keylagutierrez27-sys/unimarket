# Implementation Plan: Slice 1 — Usuarios, acceso y catálogo público

**Branch**: `main`; feature `001-usuarios-catalogo` resuelta por `.specify/feature.json`.
**Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: `specs/001-usuarios-catalogo/spec.md`, RF-01 a RF-13 y parámetros aprobados en la
petición de planificación. Constitución v1.0.0. Este comando entrega diseño hasta fase 1;
no crea aplicaciones ejecutables ni aplica migraciones.

## Summary

Diseñar un monorepo TypeScript con SPA React pública y API Hono en un Worker Cloudflare.
El Slice 1 implementará M01/M02: identidad institucional, verificación/recuperación por correo,
sesiones JWT revocables, perfil y catálogo de productos/servicios con gestión de propiedad.
Los ocho módulos tendrán sus cuatro capas, pero seis quedarán sin endpoints de negocio.
El esquema inicial cubrirá los ocho para evitar un modelo de datos incompatible con pagos,
acuerdos y tutorías posteriores. Ninguna tabla preparada acredita una función implementada.

Los diseños y contratos están en [research.md](research.md), [data-model.md](data-model.md),
[contracts/](contracts/) y [quickstart.md](quickstart.md). El SQL de contrato
`contracts/0001_initial.sql` se materializará como `apps/api/migrations/0001_initial.sql`
durante implementación, junto con el esqueleto y las vistas. No se crea `tasks.md` en este comando.

## Technical Context

**Language/Version**: TypeScript 7.0.2 estricto y ESM; Node 24.x solo para herramientas.
Base compatible investigada en R01, a fijar con lockfile al implementar; CI usa `npm ci`,
sin resolución flotante. Runtime API: Workers Web APIs.

**Primary Dependencies**: React, Vite, Tailwind CSS con plugin Vite, `react-router-dom`;
Hono 4.13.23, Zod 4.6.7, `jose` 6.3.0; Wrangler 4.171.0, Vitest 4.1.0
con pool Workers 0.23.0 (no Vitest 5), Testing Library y Playwright 1.65.2.
React 19.3.1, Vite 8.4.1, Tailwind 4.3.5 y react-router-dom 7.18.7.
No ORM; SQL preparado mediante binding D1. Zod permanece fuera de `domain` y `application`.

**Storage**: D1 `DB`, R2 privado `MEDIA`, binding `ASSETS`; Resend vía adaptador HTTP.
No Supabase, Express, Prisma, Next.js, KV de sesiones ni almacenamiento persistente en memoria.

**Testing**: Dominio puro en Vitest; integración SQL y auth en Workers/D1 local; contrato HTTP
contra OpenAPI; Playwright para seis historias; staging D1/R2 para confirmar garantías reales.
Toda tarea con código exige `tsc --noEmit` en todos los proyectos afectados sin errores.

**Target Platform**: Cloudflare Workers con Static Assets y SPA móvil/escritorio por HTTPS.
Un mismo origen y API REST JSON `/api/v1`. Desarrollo con proxy Vite al Worker.

**Project Type**: Monorepo npm workspaces, aplicación web + backend monolítico modular.

**Performance Goals**: Heredar metas del PDF: 10000 cuentas registradas, ensayo de 500
usuarios concurrentes y p95 de API menor a 300 ms; disponibilidad 99.5% y recuperación
2 minutos como objetivos por medir. No se promete su cumplimiento ni que sean simultaneidad
real comprobada. Evaluación funcional/usabilidad según SC-001 a SC-007.

**Constraints**: JPG/PNG/WebP, <=5000000 bytes por imagen, hasta 4 imágenes de publicación y
una de perfil; enlaces de verificación y recuperación 24 h de un solo uso. Sesión absoluta
24 h, revocable. `DEV_ALLOW_ANY_EMAIL` solo desarrollo/pruebas, false por defecto y error de
configuración en producción si true. ADMIN con segundo factor. Objetivo S/100/mes sujeto
a cotización, CPU y cuotas; la investigación detecta límite PBKDF2 que debe probarse en runtime.

**Scale/Scope**: RF-01 a RF-13; seis historias; 31 FR derivados; siete criterios SC. Contratos
completos users/catalog y preparación de persistencia para los ocho módulos sin activar
RF-14 en adelante. Nueve facultades y 28 escuelas verificadas en directorio institucional.

## Constitution Check

*GATE: revisión inicial antes de investigar y revisión final después del diseño.*

| Principio | Comprobación inicial | Resultado de diseño |
| --- | --- | --- |
| I. Cloudflare y stack | PASS: stack solicitado coincide | PASS: Workers + Static Assets, D1, R2; Resend solo correo; sin tecnologías prohibidas |
| II. Arquitectura Limpia | PASS: ocho módulos, cuatro capas | PASS: composición externa y puertos en aplicación; SQL/SDK en infraestructura; Zod en borde |
| III. Acuerdos/P2P | PASS: ningún flujo comercial en slice | PASS: esquema conserva versiones/aceptaciones, pago y entrega separados; sin endpoints financieros |
| IV. Tutorías transaccionales | PASS: solo catálogo de servicios | PASS: esquema prevé exclusión por tutor; ningún pago o reserva se confirma desde catálogo |
| V. Seguridad/calidad | PASS: diseño debe precisar permisos y sesiones | PASS: JWT revocable, CSRF, TOTP, R2 privado, controles de concurrencia y puerta tsc |
| Gobernanza y pendientes | PASS: nuevos parámetros son explícitos del usuario | PASS: imágenes y TTL resueltos; retención y políticas comerciales sin automatizar |

No hay excepciones constitucionales. La revisión final valida diseño, no acredita compilación,
seguridad, capacidad o despliegue. La validación SQLite del contrato no sustituye integración D1.

## Project Structure

### Documentation (this feature)

```text
specs/001-usuarios-catalogo/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/requirements.md
└── contracts/
    ├── openapi.json
    ├── users.md
    ├── catalog.md
    ├── interfaces.md
    ├── frontend.md
    └── 0001_initial.sql
```

### Source Code (repository root)

Estructura prevista, a crear en implementación:

```text
package.json                       # workspaces y scripts raíz
package-lock.json
tsconfig.base.json
packages/contracts/                # DTO/esquemas HTTP, nunca entidades del dominio
  src/{users,catalog,errors}.ts
  tsconfig.json
apps/api/
  package.json
  tsconfig.json
  wrangler.toml
  migrations/0001_initial.sql
  src/
    index.ts                       # fetch/scheduled + /api/* antes del fallback SPA
    composition.ts                 # inyección de adaptadores; sin reglas de negocio
    platform/{bindings,http,clock,crypto,media,outbox}/
    modules/
      users/{domain,application,infrastructure,presentation}/
      catalog/{domain,application,infrastructure,presentation}/
      tutoring/{domain,application,infrastructure,presentation}/
      agreements/{domain,application,infrastructure,presentation}/
      payments/{domain,application,infrastructure,presentation}/
      trust/{domain,application,infrastructure,presentation}/
      notifications/{domain,application,infrastructure,presentation}/
      administration/{domain,application,infrastructure,presentation}/
  tests/{domain,integration,contracts}/
apps/web/
  package.json
  tsconfig.app.json
  tsconfig.node.json
  vite.config.ts
  src/
    app/{router,session,api-client}.tsx
    features/{catalog,auth,profile,my-listings}/
    components/{forms,feedback,layout}/
    styles.css
  tests/
e2e/
```

**Structure Decision**: npm workspaces evita un gestor adicional. El paquete contracts es
un borde HTTP compartido, sin imports de infraestructura; aplicaciones y dominio no comparten
entidades persistentes. La carpeta platform ofrece mecanismos mediante puertos, no un noveno
módulo funcional. Cada uno de los seis módulos futuros tendrá cuatro carpetas con límites
explícitos y sin rutas activas; trust aporta solo el lector público mínimo de reputación,
notifications solo correo esencial y administration el puerto de auditoría necesario para M01/M02.

### Phase 0 — Investigación cerrada

Decisiones R01 a R09 en `research.md`: topología de despliegue, límites de runtime, D1,
contraseñas, sesiones/CSRF/MFA, archivos, búsqueda, semillas y políticas fuera del corte.
Las alternativas y fuentes están junto a cada decisión. Sin aclaraciones técnicas abiertas
que impidan diseñar M01/M02; secretos y dominios de despliegue se suministran al configurar.

### Phase 1 — Diseño y contratos

1. `data-model.md`: entidades, restricciones, propiedad por módulo y transiciones; contrato
   SQL inicial con claves foráneas, índices y semillas, sin datos personales ni cuentas privilegiadas.
2. `contracts/openapi.json`, users y catalog: rutas completas, DTO, permisos, errores,
   validación y concurrencia. Los puertos públicos y unidad de trabajo se documentan aparte.
3. `contracts/frontend.md`: rutas SPA, sesión, formularios, filtros, estados y accesibilidad.
4. `quickstart.md`: comandos futuros, prerrequisitos, validación reproducible y resultados
   esperados. No contiene cuerpos de servicios, controladores ni migraciones.
5. Revisión de conformidad final y validación de referencias/contratos. Siguiente fase:
   `$speckit-tasks`, seguida de `$speckit-implement` para producir el código.

### Secuencia prevista para tareas posteriores

Preparar workspaces y ocho módulos; materializar esquema/semillas; implementar users y correo;
implementar catálogo/medios; construir SPA; integrar escenarios y validaciones de concurrencia,
permisos y privacidad. Cada bloque termina con typecheck y pruebas que correspondan; el plan
no declara terminado el slice ni sus funciones.

## Complexity Tracking

No hay violaciones que justificar. Se conserva un despliegue API, una D1 y un bucket R2 privado.
La revocación persistente, outbox y objetos staged son mecanismos requeridos por cierre de
sesión efectivo, correo fiable y ausencia de transacción conjunta entre R2 y D1.

### Evidencia de validación del diseño

Validado el 2026-12-06: OpenAPI 3.1 formalmente válido, 26 operaciones, 40 esquemas y
referencias internas correctas; proyección pública sin correo completo. SQL cargado en
SQLite en memoria: 43 tablas, 40 triggers, semillas de 7 categorías, 9 facultades y
28 escuelas; cero cuentas semilla, `foreign_key_check` sin filas e `integrity_check=ok`.
La revisión de esquema comprobó 31 rechazos de invariantes, además de rutas válidas de
reclamación/abandono de medios y reservas adyacentes. Documentos sin marcadores pendientes
ni enlaces locales rotos. No existe `.specify/extensions.yml`: sin hooks posteriores.

Estos resultados corresponden a contratos y diseño. No se ejecutó `tsc --noEmit` porque
no se generó TypeScript; tampoco se aplicó SQL a D1 ni se probó una aplicación desplegada.
Las pruebas de D1/Workers y UI descritas en quickstart son puertas de la implementación.

## Ajuste de implementación

GET `/api/v1/catalog` es canónico y usa caché pública versionada por D1.
GET `/api/v1/listings` permanece como alias no-store. La migración 0002 incrementa
la revisión en el mismo commit de los cambios de catálogo/perfil/habilitación/directorio/reputación.
TTL interno 60 s; navegador revalida con max-age=0,must-revalidate. Rutas privadas y medios no-store.

## Estado de implementación de esta entrega

Workspaces, backend y SPA de US1–US6 implementados. Frontend React/TypeScript/Vite/Tailwind v4,
sesión HttpOnly/CSRF en memoria, catálogo y gestión propia con versiones e imágenes R2.
UsersService/CatalogService conservan puertos puros y rutas agrupadas por módulo.

Verificación: tsc sin errores; 72 pruebas API, 20 web y 14 recorridos Playwright sobre
Workers/D1/R2 locales en escritorio/móvil. Configuración E2E usa puertos 8789/5189 y
persistencia aislada `.wrangler/e2e`; desarrollo conserva 8787/5173 y `.wrangler/state`.
106/107 tareas completas. T103 conserva únicamente la evaluación humana con 10 participantes
pendiente, según instrucción del usuario. Evidencia y límites en [validation.md](validation.md).

## Ajustes autorizados posteriores — 2026-12-06

Se admite JFIF declarado como image/jpeg o image/pjpeg, validando bytes JPEG reales.
El alias pjpeg se normaliza a image/jpeg antes de guardar en R2/D1; no requiere migración
ni amplía el límite de 5 000 000 bytes ni los cupos. Frontend incluye .jfif en accept.

Excepción de desarrollo solicitada expresamente: APP_ENV development/test junto con
MAIL_MODE=test devuelve verificationToken al registrar/reenviar y resetToken al recuperar,
solo cuando realmente se emite un token. No hay token en duplicados, cuentas inexistentes
o no elegibles. Respuestas no-store; los tokens conservan propósito, 24 h y un solo uso.
Con Resend no se exponen; staging/producción rechazan MAIL_MODE=test.
El frontend los mantiene exclusivamente en memoria, sin URL ni storage, y ofrece el botón
«Verificar ahora (Modo Prueba)» en /verificar y atajo a /restablecer. Este modo permite
activar cuentas de prueba sin acreditar control real del correo; no se utiliza en producción.
Esta excepción sustituye las afirmaciones anteriores de respuesta siempre genérica en modo
de prueba; en operación real la respuesta permanece genérica y no incluye tokens.
