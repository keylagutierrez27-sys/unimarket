# UNIMARKET-Propuesta-V.5.0

## Carátula y metadatos

| Campo                        | Información oficial y técnica                                                                                                           |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Documento                    | **UNIMARKET-Propuesta-V.5.0 — Informe Final**                                                                                           |
| Universidad                  | Universidad Nacional de San Cristóbal de Huamanga — UNSCH                                                                               |
| Facultad / escuela           | Ingeniería de Minas, Geología y Civil / Ingeniería de Sistemas                                                                          |
| Curso                        | Laboratorio IS 488 — Arquitectura de Software                                                                                           |
| Docente                      | Ing. Lizbeth Jaico Quispe                                                                                                               |
| Integrantes                  | Keyla Jhazym Gutierrez Gutierrez y Thayli Roxana Yanasupo Romero                                                                        |
| Lugar y fecha de corte       | Ayacucho, Perú; **15 de diciembre de 2026**, America/Lima, PET (UTC−5)                                                                  |
| Producción                   | [unimarket.unimarket-unsch.workers.dev](https://unimarket.unimarket-unsch.workers.dev)                                                  |
| GitHub                       | [keylagutierrez27-sys/unimarket](https://github.com/keylagutierrez27-sys/unimarket)                                                     |
| Código inspeccionado         | Rama main, commit `45465b1`; este informe se incorpora en un commit documental posterior                                                |
| Despliegue remoto consultado | 100 % en versión `db2bf968-c44f-47c0-92f3-3e9f44c1a79b`, creada el 15/12/2026 02:01:47 UTC; fuente de aplicación documentada: `cc26808` |
| Frontend                     | React 19.3.1 + TypeScript 7.0.2 + Vite 8.4.1 + Tailwind CSS 4.3.5                                                                       |
| Backend y datos              | Workers, Hono 4.13.23, Zod 4.6.7, jose 6.3.0, D1/SQLite, Static Assets y Cache API; adaptador R2 opcional                               |
| Tooling                      | Node.js 24, Wrangler 4.171.0, Vitest 4.1.12, Playwright 1.65.2 y k6 2.4.0                                                               |

La afiliación, docente e integrantes proceden de la [propuesta 4.1.2](UniMarket_Propuesta_v4_1_2.pdf). Las versiones técnicas proceden de los manifiestos y lockfile reales. No se incluyen secretos, contraseñas, cookies ni datos productivos de usuarios.

### Resumen ejecutivo

UniMarket centraliza ofertas universitarias y registra compromisos verificables entre participantes. Su solución implementada es un monolito modular de ocho módulos, desplegado como Worker y SPA bajo un mismo origen HTTPS. Los pagos y reembolsos ocurren externamente; la plataforma conserva reportes, evidencias privadas y confirmaciones manuales, separando acuerdo, dinero y entrega.

El cierre automatizado obtiene **266 pruebas Vitest aprobadas**, contratos compartidos y 14 migraciones operativas. La carga productiva acredita **2.000 VUs con meseta de 120 segundos, p95 global de 411,91 ms y 0,00 % de fallos HTTP**. No se acreditan todavía 5.000/10.000 VUs: la última precomprobación recibió HTTP 429 / Error 1027 antes de iniciar carga. Existe un perfil nuevo con presupuesto máximo de 52.622 peticiones.

Los E2E documentados se ejecutan en entorno local aislado, no en producción. La evaluación humana de diez participantes sigue pendiente. GitHub Actions hace integración continua y verifica build; **no despliega automáticamente**. Estas diferencias se conservan en la matriz final para no atribuir aprobaciones sin evidencia.

### Fuentes y criterio de veracidad

Se inspeccionaron [API](../apps/api/src), [SPA](../apps/web/src), [contratos compartidos](../packages/contracts), [SQL operativo](../apps/api/migrations), [Wrangler](../apps/api/wrangler.toml), [CI](../.github/workflows/ci.yml), [Playwright](../playwright.config.ts), [CHANGELOG](../CHANGELOG.md), las especificaciones de los tres slices y los [resultados k6](k6-results/README.md). También se consultaron, sin modificar recursos, despliegues y migraciones remotas mediante Wrangler.

**Implementado** identifica código/persistencia; **verificado** identifica una ejecución y su entorno; **pendiente** identifica evidencia o funcionalidad que falta. Una meta del PDF no se presenta como una medición. Este informe organiza los dieciséis criterios solicitados; no sustituye la calificación docente.

## 1. Criterio 1 — Identificación del problema y requerimientos

### 1.1 Problema, justificación y objetivos

Las ofertas de libros, separatas, artículos usados y servicios académicos se dispersan en canales informales, sin catálogo común, filtros ni registro uniforme de lo acordado. Es difícil diferenciar pago declarado de dinero recibido, comprobar entrega y conservar evidencia de desacuerdos. En tutorías, aceptar solicitudes sin validar pago y disponibilidad puede producir reservas incompatibles.

El **objetivo general** es facilitar descubrimiento y contratación P2P en la UNSCH mediante identidad, permisos, trazabilidad e integridad transaccional. Los objetivos específicos son:

1. Ofrecer catálogo público y filtros sin divulgar información privada.
2. Permitir que una cuenta STUDENT compre, venda y ofrezca servicios.
3. Simplificar productos a Acuerdo → Pago → Entrega, conservando negociación para servicios.
4. Registrar dinero externo y devoluciones con evidencias y revisión del receptor.
5. Confirmar tutorías compatibles en horario, consentimiento y pago.
6. Incorporar reputación, incidentes, notificaciones y administración auditable.
7. Mantener contratos, migraciones y pruebas reproducibles y medir rendimiento real.

La problemática es la planteada en la propuesta; no se inventa una encuesta cuantitativa de adopción o satisfacción.

### 1.2 Alcance y exclusiones

Se incluyen identidad, catálogo, acuerdos, pagos, tutorías, confianza, notificaciones y administración. Servicios: tutorías, programación, diseño e impresiones. No hay chat interno, IA, pasarela bancaria, custodia de fondos, transferencias automáticas, videoconferencia propia, grabaciones ni reservas de salas. La sesión externa es creada por el tutor y solo se registra su referencia.

El registro exige dominio exacto `@unsch.edu.pe`, pero activa la cuenta directamente. **No demuestra acceso al buzón, matrícula vigente ni conducta.** ADMIN no se crea desde el registro público.

### 1.3 Tabla funcional RF-01–RF-54

Se conservan los identificadores de la propuesta. La tabla describe comportamiento actual, no una afirmación de que las 54 funciones hayan sido validadas en producción.

| RF    | Requerimiento               | Comportamiento de V5.0                                                                                                      | Módulo / situación                         |
| ----- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| RF-01 | Registro institucional      | Alta de STUDENT con dominio exacto @unsch.edu.pe, nombre y contraseña; activación directa.                                  | users                                      |
| RF-02 | Verificación del correo     | Cambio autorizado: alta sin prueba de buzón; endpoints de tokens conservados para compatibilidad.                           | users (alcance modificado)                 |
| RF-03 | Inicio y cierre de sesión   | JWT ES256 en cookie HttpOnly, sesión D1 revocable y logout.                                                                 | users                                      |
| RF-04 | Recuperación de acceso      | Token opaco de uso único, 24 h; envío por proveedor configurado y revocación de sesiones al cambiar clave.                  | users / notifications                      |
| RF-05 | Perfil                      | Nombre visible, escuela, descripción y foto; retirada explícita de avatar sin archivo vacío.                                | users / media                              |
| RF-06 | Control de acceso           | STUDENT compra y vende; ADMIN exige MFA y permisos por recurso.                                                             | users / platform                           |
| RF-07 | Productos                   | Libros, separatas y artículos con precio fijo, conservación e imágenes.                                                     | catalog                                    |
| RF-08 | Servicios                   | Tutorías, programación, diseño e impresiones; modalidad y precio fijo o cotización.                                         | catalog                                    |
| RF-09 | Gestión de publicaciones    | Edición, pausa, reactivación y estados terminales, historial y control de versión.                                          | catalog                                    |
| RF-10 | Catálogo público            | Solo publicaciones disponibles, oferentes habilitados y categorías activas; sin datos privados.                             | catalog                                    |
| RF-11 | Búsqueda                    | Texto normalizado; todos los términos y paginación estable.                                                                 | catalog                                    |
| RF-12 | Filtros                     | Tipo, categoría, precio, modalidad, facultad y reputación; QUOTE no equivale a cero.                                        | catalog                                    |
| RF-13 | Oferente                    | Perfil público con avatar, escuela y reputación; activación institucional no prueba matrícula.                              | users / trust                              |
| RF-14 | Datos de tutoría            | Publicación especializada con curso, tema, duración, escuela y modalidades.                                                 | tutoring / catalog                         |
| RF-15 | Disponibilidad              | Bloques propios futuros y sin solapamiento para el mismo tutor.                                                             | tutoring                                   |
| RF-16 | Solicitud de reserva        | Intervalo y modalidad vinculados a publicación, partes y acuerdo.                                                           | tutoring / agreements                      |
| RF-17 | Resolución y confirmación   | Continuar/rechazar; confirmar reserva solo con acuerdo aceptado y pago confirmado.                                          | tutoring / payments                        |
| RF-18 | Solapamiento                | Validación transaccional entre todas las ofertas del tutor; una sola confirmación compatible.                               | tutoring / D1                              |
| RF-19 | Registro de acceso          | Guardar lugar o enlace externo cifrado, sin crear reunión.                                                                  | tutoring                                   |
| RF-20 | Consulta de acceso          | Solo tutor y estudiante de reserva confirmada, acuerdo aceptado y pago confirmado; ADMIN no recibe enlace por esta ruta.    | tutoring (política más restrictiva)        |
| RF-21 | Reprogramación              | Máximo dos cambios aceptados; propuesta con >=12 h y consentimiento de contraparte.                                         | tutoring                                   |
| RF-22 | Solicitud de operación      | Solicitud estructurada desde oferta disponible, sin conversación interna.                                                   | agreements                                 |
| RF-23 | Resolución de solicitud     | Propietario continúa o rechaza; en producto crea acuerdo directo aceptado.                                                  | agreements                                 |
| RF-24 | Condiciones                 | Monto en céntimos, condiciones y plazo; producto fija instantánea de compra.                                                | agreements                                 |
| RF-25 | Versiones                   | Historial inmutable de condiciones; nuevas versiones solo para SERVICE.                                                     | agreements                                 |
| RF-26 | Aceptación conjunta         | Servicio: dos consentimientos sobre versión vigente. Producto: consentimiento comprador al solicitar y vendedor al aceptar. | agreements                                 |
| RF-27 | Estados independientes      | Acuerdo, pago, entrega y reembolso se muestran y validan por separado.                                                      | agreements / payments                      |
| RF-28 | Cumplimiento                | El vendedor/prestador informa entrega o realización; producto exige pago confirmado.                                        | agreements                                 |
| RF-29 | Recepción                   | El comprador confirma después del cumplimiento informado.                                                                   | agreements                                 |
| RF-30 | Finalización                | Acuerdo ACCEPTED + pago CONFIRMED + recepción confirmada; cierre y actualización de catálogo.                               | agreements / catalog                       |
| RF-31 | Cancelación                 | Motivo e historial; unilateral solo sin pago confirmado ni entrega informada; anulación conjunta según estado.              | agreements                                 |
| RF-32 | Historial propio            | Solicitudes, acuerdos, compras, ventas y reservas accesibles por participación.                                             | agreements / tutoring                      |
| RF-33 | Medios de cobro             | Yape, Plin o transferencia, titular, destino cifrado y QR opcional.                                                         | payments                                   |
| RF-34 | Consulta de cobro           | Solo comprador del acuerdo ACCEPTED; QR sujeto a la misma autorización.                                                     | payments                                   |
| RF-35 | Reporte de pago             | Monto, medio, fecha y referencia; pago ocurre externamente.                                                                 | payments                                   |
| RF-36 | Comprobante privado         | JPG/JFIF/PNG/WebP/PDF, hasta 5.000.000 bytes, descarga autenticada.                                                         | payments / media                           |
| RF-37 | Confirmación de dinero      | Solo receptor confirma manualmente; no existe verificación bancaria automática.                                             | payments                                   |
| RF-38 | Observación                 | Motivo obligatorio y evento persistente.                                                                                    | payments                                   |
| RF-39 | Aclaración                  | Nuevo reporte/versionado sin eliminar el historial anterior; nueva revisión del receptor.                                   | payments                                   |
| RF-40 | Reembolso externo           | Vendedor registra devolución y evidencia; comprador confirma recepción; no hay transferencia automatizada.                  | payments                                   |
| RF-41 | Valoración                  | Una reseña por participante y acuerdo COMPLETED, estrellas 1–5 y comentario.                                                | trust                                      |
| RF-42 | Reputación                  | Agregado e historial de valoraciones válidas recibidas.                                                                     | trust                                      |
| RF-43 | Incidente                   | Reporte sobre usuario, publicación u operación con evidencia privada.                                                       | trust                                      |
| RF-44 | Seguimiento de incidente    | Estado y resolución según permisos del reportante/participantes autorizados.                                                | trust                                      |
| RF-45 | Protección de evidencia     | Autorización por contexto y asignación/revocación explícita de ADMIN.                                                       | trust / media                              |
| RF-46 | Generación de avisos        | Eventos transaccionales de solicitudes, acuerdos, pagos, tutorías, incidentes y moderación.                                 | notifications                              |
| RF-47 | Bandeja interna             | Contador, lectura individual y masiva hasta el corte visible.                                                               | notifications                              |
| RF-48 | Correo del sistema          | Cola cifrada, proveedores Brevo/Resend y modo TEST; envío real depende de remitente y credenciales.                         | notifications (entrega real no acreditada) |
| RF-49 | Categorías                  | Alta, edición y baja lógica administrativa con control de concurrencia.                                                     | administration / catalog                   |
| RF-50 | Moderación de publicaciones | Restricción con motivo y auditoría, sin borrar historial.                                                                   | administration                             |
| RF-51 | Moderación de cuentas       | Suspensión/reactivación motivada, revocación de sesiones y auth_version.                                                    | administration / users                     |
| RF-52 | Resolución de incidentes    | Revisión autorizada y resolución documentada, sin sustituir confirmaciones de negocio.                                      | administration / trust                     |
| RF-53 | Auditoría                   | Actor, acción, entidad, fecha y metadatos; guardas de inmutabilidad.                                                        | administration                             |
| RF-54 | Dashboard y reportes        | Métricas por estados/categoría/facultad y XLSX autenticado; montos declarados no son conciliación bancaria.                 | administration                             |

### 1.4 Requerimientos no funcionales

AC conserva los atributos del PDF; RNF-V5 consolida decisiones de este informe sin renumerar la propuesta.

| ID                | Requerimiento o meta                                                 | Evidencia / situación                                                                                    |
| ----------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| AC-01 / RNF-V5-01 | Mantenibilidad: ocho módulos, cuatro capas, dominio puro             | Directorios, puertos y pruebas de arquitectura                                                           |
| AC-02 / RNF-V5-02 | Integridad, unicidad, CAS y operaciones atómicas                     | Restricciones, triggers, batches e integración D1                                                        |
| AC-03 / RNF-V5-03 | HTTPS, permisos backend, revocación y MFA administrativo             | ES256, Web Crypto, sesión D1 y guardas                                                                   |
| AC-04 / RNF-V5-04 | Privacidad y minimización                                            | DTO públicos, evidencia privada y autorización contextual                                                |
| AC-05 / RNF-V5-05 | Adaptabilidad, formularios claros y teclado                          | JSDOM y E2E local; satisfacción humana pendiente                                                         |
| AC-06 / RNF-V5-06 | SLO de carga: p95 <500 ms y fallos <1 %                              | Aprobado para 2.000 VUs; pendiente 5.000/10.000                                                          |
| AC-06 original    | 10.000 cuentas registradas; ensayo de 500 concurrentes y p95 <300 ms | Meta distinta: el ensayo de 2.000 a 411,91 ms no acredita p95 <300 ms ni población de 10.000 identidades |
| AC-07 / RNF-V5-07 | Disponibilidad 99,5 % mensual y recuperación en dos minutos          | Metas originales sin monitoreo mensual ni simulacro acreditado; hubo bloqueo por cuota                   |
| AC-08 / RNF-V5-08 | Presupuesto objetivo de hasta S/100 mensuales                        | Sin costo real certificado; requiere cotización de servicios y alertas                                   |
| AC-09 / RNF-V5-09 | Auditoría, avisos persistentes y reintentos sin duplicar negocio     | Outbox D1 e idempotencia                                                                                 |
| RNF-V5-10         | TypeScript sin errores antes de cerrar código                        | `npm run typecheck`, con `tsc --noEmit` por workspace y tooling                                          |
| RNF-V5-11         | Archivos hasta 5.000.000 bytes                                       | 4 imágenes/publicación, 1 avatar y hasta 5 evidencias/incidente                                          |
| RNF-V5-12         | Reproducibilidad y confidencialidad                                  | Lockfile, `npm ci`, SQL versionado y secretos ignorados por Git                                          |

### 1.5 Cambios de alcance que no deben ocultarse

| Diseño previo / término conceptual              | Implementación efectiva                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Express, Supabase y PostgreSQL previstos en PDF | Workers + Hono + D1; sin Express, Supabase, Prisma o Next.js                                           |
| Correo verificado obligatorio y excepción DEV   | Alta institucional directa; users.register no habilita dominios ajenos aunque DEV_ALLOW_ANY_EMAIL=true |
| R2 obligatorio                                  | MEDIA opcional y fallback durable D1 activo en la configuración desplegada                             |
| Versionado negociable en toda operación         | Producto con instantánea y consentimiento en solicitud/aceptación; SERVICE versionado                  |
| agreement_versions                              | Nombre físico: `agreements_versions`                                                                   |
| ACTIVE / PUBLISHED en catálogo                  | Estado real: `AVAILABLE`                                                                               |
| email_verified_at                               | Columna real: `users_accounts.verified_at`, usada para activación directa                              |
| Doce migraciones 0001–0012                      | Catorce migraciones 0001–0014                                                                          |

## 2. Criterio 2 — Análisis y diseño del sistema

### 2.1 Actores y casos de uso

| Actor                         | Casos principales                                                                | Restricciones                                     |
| ----------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------- |
| Visitante                     | Catálogo, detalle, oferente, tutorías y registro                                 | Sin datos de cobro, evidencia ni acceso de sesión |
| STUDENT comprador/solicitante | Solicitar, aceptar servicio, reportar pago, recibir, valorar, reportar incidente | Solo acciones de su participación                 |
| STUDENT vendedor/tutor        | Publicar, resolver solicitud, revisar pago, entregar y gestionar horarios        | No confirma en nombre de la contraparte           |
| ADMIN                         | Moderar, categorías, incidentes, auditoría y XLSX                                | MFA y autorización adicional para evidencia       |
| Proveedor de correo           | Entrega mediante API HTTP                                                        | No valida pagos ni decide estados de negocio      |

Comprador y vendedor son participaciones contextuales de una cuenta, no roles persistentes ni registros separados.

### 2.2 Reglas y flujos

**Productos:** el comprador solicita consintiendo una instantánea del precio y las condiciones de compra directa: entrega en lugar seguro del campus dentro de siete días desde la solicitud y pago externo con revisión manual. Al aceptar el vendedor, un batch crea acuerdo ACCEPTED, versión de registro, consentimientos, pago y entrega iniciales. No hay editor de monto/condiciones/plazo ni aceptación adicional. Cambios de precio o solicitudes vencidas requieren revisar/repetir; no se altera lo previamente consentido.

**Tutorías y servicios:** el propietario continúa o rechaza; las condiciones se registran en versiones. Mientras PENDING_ACCEPTANCE, una propuesta nueva no hereda consentimientos; solo ambas aceptaciones de la misma versión vigente llevan a ACCEPTED. La API y SQL bloquean nuevas versiones de PRODUCT. La versión interna inicial de producto es evidencia, no un paso de renegociación.

```mermaid
flowchart LR
  P[Producto disponible] --> S[Comprador solicita y consiente instantanea]
  S --> A[Vendedor acepta: ACCEPTED]
  T[Tutoria o servicio] --> V[Propuesta versionada]
  V --> B[Ambos aceptan version vigente]
  V --> V
  A --> G[Pago externo reportado y confirmado]
  B --> G
  G --> E[Entrega informada y recepcion confirmada]
  E --> C[Cierre COMPLETED y publicacion SOLD]
```

Las partes deben ser distintas y el vendedor propietario. Instrucciones de cobro se muestran solo al comprador del acuerdo ACCEPTED. Un comprobante no prueba dinero recibido. Cancelar no prueba devolución; un incidente no sustituye consentimientos. Cancelación unilateral: motivo, acuerdo PENDING_ACCEPTANCE/ACCEPTED, pago no confirmado y entrega PENDING; otros casos admitidos siguen anulación conjunta e historial. El reembolso implementado es externo y total respecto de su reporte fuente, confirmado por comprador.

Tutorías: intervalos `[inicio, fin)` permiten contigüidad, no solapamiento del tutor entre ofertas. Reserva CONFIRMED exige acuerdo ACCEPTED y pago recibido; un conflicto no borra dinero ni desplaza otra reserva. Máximo dos reprogramaciones aceptadas, propuesta con al menos 43.200 segundos de anticipación y consentimiento de contraparte. El horario anterior sigue vigente hasta aceptar y validar.

### 2.3 Diagrama entidad-relación principal

Es una vista de relaciones centrales: omite columnas y vínculos secundarios para legibilidad. SQL es la referencia completa; anexo A inventaría las 50 tablas.

```mermaid
erDiagram
  users_accounts ||--|| users_profiles : posee
  users_accounts ||--o{ users_sessions : inicia
  users_faculties ||--o{ users_schools : contiene
  users_schools ||--o{ users_profiles : agrupa
  users_accounts ||--o{ catalog_listings : publica
  catalog_categories ||--o{ catalog_listings : clasifica
  catalog_listings ||--o{ catalog_listing_images : tiene
  media_objects ||--o{ catalog_listing_images : vincula
  catalog_listings ||--o{ agreements_requests : recibe
  agreements_requests ||--o| agreements_agreements : origina
  agreements_agreements ||--|{ agreements_versions : conserva
  agreements_versions ||--o{ agreements_acceptances : recibe
  agreements_agreements ||--|| agreements_deliveries : sigue
  agreements_agreements ||--|| payments_records : registra
  payments_records ||--o{ payments_reports : versiona
  payments_records ||--o{ payments_refunds : devuelve
  users_accounts ||--o{ payments_details : configura
  catalog_listings ||--o| tutoring_offers : especializa
  users_accounts ||--o{ tutoring_availability : dispone
  agreements_agreements ||--o| tutoring_reservations : vincula
  tutoring_reservations ||--o{ tutoring_reschedules : propone
  tutoring_reservations ||--o| tutoring_session_access : protege
  agreements_agreements ||--o{ trust_reviews : habilita
  trust_incidents ||--o{ trust_incident_evidence : adjunta
  trust_incidents ||--o{ trust_incident_resolutions : resuelve
  notifications_events ||--o{ notifications_notifications : distribuye
  users_accounts ||--o{ notifications_notifications : recibe
  users_accounts ||--o{ notifications_email_tasks : destinatario
  users_accounts {
    text id PK
    text email UK
    text role
    integer verified_at
    integer auth_version
  }
  catalog_listings {
    text id PK
    text owner_id FK
    text type
    text status
    integer price_cents
    integer version
  }
  agreements_versions {
    text agreement_id PK
    integer version PK
    integer amount_cents
    text conditions
    integer due_at
  }
```

## 3. Criterio 3 — Arquitectura de alto y bajo nivel

### 3.1 Arquitectura desplegada y flujo de petición

```mermaid
flowchart TD
  U[Navegador React] --> DNS[HTTPS y red Anycast Cloudflare]
  DNS --> R{Ruta}
  R -->|SPA y archivos estaticos| AS[Static Assets: apps/web/dist]
  R -->|/api y /api/*| W[Worker unimarket: Hono]
  W --> MW[Origen, sesion, CSRF, validacion y permisos]
  MW --> PU{Lectura publica cacheable}
  PU -->|si| IM[Memoria isolate: JSON hasta 20 s]
  IM --> EC[caches.default: TTL 120 s]
  EC --> DB[D1 unimarket-prod]
  PU -->|privada o mutacion| UC[Casos de uso]
  UC --> DB
  UC --> FS[Puerto de archivos]
  FS --> FD[Fallback D1 activo]
  FS -. MEDIA opcional .-> R2[R2 privado]
  UC --> OB[Outbox y cola D1]
  OB --> MAIL[Brevo o Resend via HTTP]
  CR[Cron cada 5 minutos] --> OB
```

`index.ts` distingue API de assets. `[assets]` configura ASSETS, fallback single-page-application y run_worker_first para API. El despliegue no requiere Node/Express persistente; Node es tooling. Wrangler usa placement=smart y compatibility_date=2026-12-06. La cola es una tabla D1, no un despliegue de Cloudflare Queues.

La SPA llama `fetch('/api/v1' + path, {credentials:'same-origin'})`; no usa localhost ni requiere VITE_API_BASE_URL para las llamadas actuales de producción. Vite proxifica API local. Las mutaciones validan origen/CSRF, ejecutan negocio, invalidan caché local al tener éxito y programan despacho de correo con ctx.waitUntil. Errores incluyen requestId; el startup fallido devuelve 503 genérico y no-store, sin exponer secretos. Error 1027 ocurre antes del Worker y no lo corrige ese manejador.

### 3.2 Ocho módulos, cuatro capas

| Módulo físico  | Responsabilidad                                    |
| -------------- | -------------------------------------------------- |
| users          | Identidad, perfil, sesión y MFA                    |
| catalog        | Publicaciones, directorios y búsqueda              |
| agreements     | Solicitudes, condiciones, consentimiento y entrega |
| payments       | Medios, reportes, revisión y reembolsos            |
| tutoring       | Horarios, reservas y acceso académico              |
| trust          | Reseñas, reputación e incidentes                   |
| notifications  | Eventos, avisos y tareas de correo                 |
| administration | Moderación, auditoría, categorías y reportes       |

Son ocho directorios aunque los pedidos de slices empleen M01/M02/M04/M05/M06–M09; no son nueve microservicios.

```text
presentation (Hono, Zod y DTO HTTP)
        ↓
application (casos de uso y puertos)
        ↓
domain (reglas TypeScript puras)
        ↑ implementa puertos
infrastructure (D1, Cache API, archivos, correo, XLSX)
```

composition.ts conecta adaptadores por petición y platform agrupa servicios transversales. Las unidades de trabajo D1 usan batch, versiones esperadas, guardas e idempotencia. La autorización no depende del navegador.

### 3.3 Seguridad criptográfica

| Control      | Implementación                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Contraseña   | Prehash HMAC-SHA256 con PASSWORD_PEPPER; PBKDF2-SHA256 de 100.000 iteraciones, sal aleatoria de 16 bytes y resultado de 256 bits     |
| JWT          | ES256 con jose; JWT_PRIVATE_JWK firma y JWT_PUBLIC_JWKS verifica; restricciones kid, issuer, audience y expiración                   |
| Sesión       | Claims sub/sid/authVersion/amr y validación de cuenta/sesión D1 para revocar                                                         |
| Cookie       | um_session, HttpOnly, Secure fuera de local, SameSite=Lax, Path=/api, maxAge 86.400 s                                                |
| Cifrado      | AUTH_DATA_KEY, AES-GCM, IV aleatorio de 12 bytes y versión como dato autenticado; destinos/accesos/payloads sensibles según contexto |
| CSRF y abuso | X-CSRF-Token, origen permitido, ABUSE_KEY_SECRET y contadores D1                                                                     |
| ADMIN        | TOTP, desafío y control de repetición; provisión controlada                                                                          |
| Token opaco  | Aleatorio, hash persistido y consumo único; recuperación/compatibilidad por 24 h                                                     |
| Evidencias   | Endpoint autenticado y participación/asignación contextual; nunca Data URL pública de comprobantes                                   |

JWT_SECRET no sustituye la pareja ES256. No regenerar PASSWORD_PEPPER/AUTH_DATA_KEY sin una estrategia de rotación: podría impedir login o descifrado. Los valores no se versionan. APP_ORIGIN=auto se resuelve desde la petición enrutada, no desde Origin; workers.dev/pages.dev solo se aceptan cuando coinciden con el mismo origen HTTPS de la petición, no como confianza universal en cualquier subdominio tercero.

## 4. Criterio 4 — Desarrollo basado en SDD

Los slices conservan spec.md, plan.md, tasks.md, investigación/modelos y contratos. packages/contracts comparte Zod/DTO entre SPA y API; presentación valida entradas, dominio permanece independiente de infraestructura.

| Corte                                                      | Contratos                                                                                   | Implementación / trazabilidad                                    |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [Slice 1](../specs/001-usuarios-catalogo/spec.md)          | [OpenAPI](../specs/001-usuarios-catalogo/contracts/openapi.json): 27 operaciones declaradas | users/catalog, RF-01–13                                          |
| [Slice 2](../specs/002-acuerdos-pagos-p2p/spec.md)         | [OpenAPI](../specs/002-acuerdos-pagos-p2p/contracts/openapi.json): 31 operaciones           | agreements/payments, RF-22–40                                    |
| [Slice 3](../specs/003-tutorias-confianza-gestion/spec.md) | [OpenAPI](../specs/003-tutorias-confianza-gestion/contracts/openapi.json): 48 operaciones   | tutoring/trust/notifications/administration, RF-14–21 y RF-41–54 |

Son conteos declarados, no Swagger dinámico publicado ni necesariamente todo alias de compatibilidad. Los cambios posteriores se concilian con CHANGELOG: alta directa, R2 opcional y compra directa no deben interpretarse como los diseños originales sin modificar. La trazabilidad no garantiza actualización automática de toda especificación histórica.

### 4.1 Rutas HTTP representativas

Todas tienen prefijo `/api/v1`:

| Método / ruta                                                    | Finalidad                                    |
| ---------------------------------------------------------------- | -------------------------------------------- |
| POST /auth/register; POST /auth/login                            | Alta institucional y sesión                  |
| GET /auth/session; POST /auth/logout                             | Sesión y cierre no-store                     |
| GET /catalog; GET /listings                                      | Lista pública y alias cacheado               |
| GET /listings/:listingId; GET /users/:userId                     | Detalle y oferente público                   |
| GET/PATCH /me; POST /me/media                                    | Perfil y medios propios                      |
| GET/POST /me/listings                                            | Panel propio y publicación                   |
| POST /requests; POST /requests/:requestId/decision               | Solicitud y resolución                       |
| POST /agreements/:agreementId/versions                           | Nueva propuesta solo para servicio           |
| GET /agreements/:agreementId/payment-details                     | Cobro solo al comprador de ACCEPTED          |
| POST /agreements/:agreementId/payment-reports                    | Reporte privado                              |
| POST /payments/:paymentId/confirmation                           | Revisión del receptor                        |
| POST /agreements/:agreementId/fulfillment, /receipt, /completion | Cumplimiento, recepción y cierre             |
| GET /tutoring/offers                                             | Lista académica pública                      |
| GET /tutoring/reservations/:reservationId/session-access         | Acceso condicionado por reserva/acuerdo/pago |
| GET /me/notifications; POST /me/notifications/read-all           | Avisos propios                               |
| GET /admin/reports/:kind/export.xlsx                             | Exportación ADMIN con MFA                    |

Las mutaciones financieras requieren Idempotency-Key y versiones esperadas según contrato. Los importes son enteros de céntimos PEN; QUOTE se representa como null, no cero.

### 4.2 Estados independientes

```mermaid
stateDiagram-v2
  [*] --> PENDING_ACCEPTANCE: servicio propuesto
  [*] --> ACCEPTED: producto aceptado por vendedor
  PENDING_ACCEPTANCE --> PENDING_ACCEPTANCE: nueva version sin consentimientos heredados
  PENDING_ACCEPTANCE --> ACCEPTED: ambos aceptan version vigente
  PENDING_ACCEPTANCE --> CANCELLED: cancelacion autorizada
  ACCEPTED --> CANCELLED: politica unilateral o anulacion conjunta
  ACCEPTED --> COMPLETED: pago y recepcion confirmados
```

| Eje         | Estados / transiciones principales                                                |
| ----------- | --------------------------------------------------------------------------------- |
| Pago        | UNREPORTED → REPORTED → CONFIRMED; REPORTED → OBSERVED → REPORTED por aclaración  |
| Entrega     | PENDING → FULFILLMENT_REPORTED → RECEIPT_CONFIRMED                                |
| Reembolso   | Registro externo con evidencia; confirmación del comprador expuesta como REFUNDED |
| Publicación | AVAILABLE, PAUSED, SOLD, UNAVAILABLE; restricción administrativa separada         |

La persistencia legada usa `payments_records.status='RECEIVED'`, traducido a CONFIRMED por dominio/API. Reembolso SQL CONFIRMED se expone como REFUNDED. Entrega se deriva de marcas de cumplimiento/recepción. No se debe escribir SQL copiando literalmente todos los estados de pantalla. Los eventos no sustituyen cambios confirmados por la unidad de trabajo.

## 5. Criterio 5 — Pruebas unitarias e integración

El 15/12/2026 se ejecutó nuevamente `npm test`, con resultado completo aprobado:

| Suite      | Archivos | Pruebas aprobadas | Inicio local / duración        |
| ---------- | -------: | ----------------: | ------------------------------ |
| API Vitest |       52 |               184 | 00:55:41 PET / 229,54 s        |
| Web Vitest |       33 |                82 | 00:59:32 PET / 27,33 s         |
| **Total**  |   **85** |           **266** | Cero archivos/pruebas fallidos |

Los tiempos son del generador local, no latencias productivas. Las integraciones usan runtime Workers y bindings sintéticos D1/R2, no la base productiva. Vitest limita la API a dos trabajadores. No se cuentan dentro de 266 los E2E ni los cuatro tests Node del presupuesto k6.

| Área                     | Evidencia representativa                                                          | Reglas verificadas                                               |
| ------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Dominio / arquitectura   | apps/api/tests/domain y pruebas de arquitectura                                   | Correo, publicación, aceptación, cancelación y dependencias      |
| Identidad / criptografía | crypto.test.ts, auth-session.test.ts, direct-registration-edge.test.ts            | Credenciales, ES256, revocación, MFA y alta directa              |
| Perfil / archivos        | Suites de perfil/avatar e inspectores en integración                              | Guardar texto sin foto nueva, retirada, MIME, límites y permisos |
| Catálogo / caché         | listings.test.ts, catalog-cache.test.ts, catalog-memory-cache.test.ts             | Filtros, QUOTE, TTL, normalización, invalidación y ráfagas       |
| Reintentos               | d1-retry.test.ts                                                                  | Backoff 50/100/150 ms y rechazo de replays ambiguos              |
| Operaciones              | direct-products.test.ts, slice2-operations.test.ts, slice2-conflicts.test.ts      | Producto directo, servicio versionado, idempotencia y rollback   |
| Tutorías / confianza     | tutoring-confirmation.test.ts, slice3-operations.test.ts, slice3-security.test.ts | Horarios, reservas, reprogramación, reseñas y evidencia          |
| Administración / Excel   | admin-reports.test.ts, admin-xlsx.test.ts                                         | Permisos, filtros y archivo XLSX válido                          |
| SPA                      | apps/web/tests, Testing Library/JSDOM                                             | Formularios, carga, errores, navegación, roles y estados         |

No se dispone de un porcentaje global de cobertura de líneas/ramas que permita afirmar 100 %. Cantidad de pruebas aprobadas y porcentaje de cobertura son métricas diferentes.

Comandos reproducibles: `npm test`, `npm run test:unit`, `npm run test:integration`, `npm run test:contracts`; tipos mediante `npm run typecheck`. Las cuatro pruebas de `tests/load/budget-profile.test.mjs` sustituyen HTTP/temporizadores para ejecutar el script real sin generar carga y verificar sus topes, mezcla y setup.

## 6. Criterio 6 — Pruebas End-to-End

### 6.1 Entorno y resultados

Playwright usa Chromium, desktop 1280×900 y mobile 360×800, un trabajador y base `http://127.0.0.1:5189`. La API está en 127.0.0.1:8789 y la persistencia en `apps/api/.wrangler/e2e`; aplica migraciones, usa MAIL_MODE=test y no envía correo real. No apunta a workers.dev.

La [validación del Slice 3](../specs/003-tutorias-confianza-gestion/validation.md#playwright-y-cierre-efectivos) registra una corrida histórica completa **52/52 aprobada** de ese corte. Existen archivos adicionales posteriores, incluidos producto directo y alta institucional: 52 no se presenta como total actual ni como una ejecución nueva para este informe. Tampoco se suman casos repetidos de corridas focalizadas como nuevos recorridos.

| Recorrido implementado                 | Archivos de evidencia                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Catálogo y consulta adaptable          | e2e/us1-public-catalog.spec.ts                                                                                                        |
| Registro institucional directo y login | e2e/us2-registration.spec.ts, us3-access.spec.ts                                                                                      |
| Perfil, foto y retirada                | e2e/us4-profile.spec.ts                                                                                                               |
| Publicación con imagen y servicios     | e2e/us5-products.spec.ts, us6-services.spec.ts                                                                                        |
| Producto sin renegociación             | e2e/direct-products.spec.ts: solicitud, aceptación, pago manual, entrega, recepción y cierre                                          |
| Negociación y pago de servicio         | e2e/slice2-agreements.spec.ts, slice2-payments.spec.ts                                                                                |
| Evidencia, devolución e historial      | e2e/slice2-evidence.spec.ts, slice2-refunds.spec.ts, slice2-history.spec.ts                                                           |
| Tutorías y conflictos                  | e2e/slice3-offers.spec.ts, slice3-reservations.spec.ts, slice3-reschedules.spec.ts                                                    |
| Confianza y gestión                    | e2e/slice3-reviews.spec.ts, slice3-incidents.spec.ts, slice3-notifications.spec.ts, slice3-moderation.spec.ts, slice3-reports.spec.ts |

### 6.2 Qué puede afirmarse de producción

La evidencia productiva adjunta es despliegue, comprobaciones HTTP y k6 de lectura. **No existe evidencia de un E2E completo registro → publicación con imagen → pago → entrega ejecutado en producción.** No se inventa una comprobación bancaria ni se crean operaciones reales para redactar el informe. Un futuro ensayo productivo requiere cuentas/datos autorizados, pagos simulados etiquetados y registro separado de resultados y limpieza.

Para reproducir localmente: preparar claves y build, ejecutar `npm exec playwright -- install chromium`, instalar `openpyxl==3.1.5` para verificar Excel y correr `npm run test:e2e`. Solo su persistencia sintética se reconstruye/reinicia.

## 7. Criterio 7 — Interfaz y experiencia de usuario

| Elemento            | Diseño efectivo                                                                         |
| ------------------- | --------------------------------------------------------------------------------------- |
| Primario            | Burdeos #6B141A; hover #520E13                                                          |
| Acento              | Dorado #E5B33B                                                                          |
| Fondo y superficies | Crema #F7F3EC; blanco #FFFFFF; borde #E6DDD3                                            |
| Precio              | Píldora compacta #FDF3D7 con texto #5C3D00                                              |
| Identidad           | logo-unimarket.png como isotipo y favicon                                               |
| Autenticación       | Split-screen, campus/estudiantes, overlay institucional y formulario centrado           |
| Navegación          | Explorar, Tutorías, campana, cuenta y + Publicar; secundarios agrupados por cuenta      |
| Operaciones         | Compras/ventas según participación, tres etapas, acción contextual y mensajes de espera |
| Perfil              | Avatar/iniciales, métricas reales, carga/arrastre y retirada explícita al guardar       |

Los tokens están en styles.css. Los archivos `logo-unimarket.png`, `unsch-campus.jfif` y `unsch-estudiantes.jfif` existen en apps/web/public/images y Vite los copia a dist al compilar. La retirada envía avatarMediaId:null; guardar texto no sube un archivo vacío application/octet-stream.

| Vista                          | Ruta SPA real                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Catálogo / detalle / oferente  | /, /publicaciones/:id, /oferentes/:id                                                                             |
| Alta y acceso                  | /registro, /login, /recuperar, /restablecer                                                                       |
| Compatibilidad de verificación | /verificar, /verify-email; no obligatorias para alta directa                                                      |
| Perfil y publicaciones         | /perfil, /mis-publicaciones, /mis-publicaciones/nueva, /mis-publicaciones/:id/editar                              |
| Operaciones y cobro            | /operaciones, /solicitudes/:id, /acuerdos/:id, /acuerdos/:id/versiones, /medios-de-cobro                          |
| Tutorías                       | /tutorias, /tutorias/ofertas/:listingId, /mis-tutorias, /tutorias/reservas, /tutorias/reservas/:id                |
| Confianza y gestión            | /incidentes, /incidentes/nuevo, /incidentes/:id, /notificaciones, /administracion, /administracion/incidentes/:id |

No se inventan rutas /profile, /register o /notifications a partir de nombres de componentes ingleses. La evaluación de diez participantes con Likert 1–5, éxito por tarea y observaciones sigue pendiente; no hay promedio real de satisfacción.

## 8. Criterio 8 — Escalabilidad del frontend y backend

Static Assets distribuye el build y Workers ejecuta por petición en isolates V8, sin servidores dedicados ni proceso Express por usuario. El modelo evita el arranque pesado de una VM/contenedor por función; no elimina todos los costos de inicialización/importación o la latencia. La distribución horizontal depende de la plataforma y sus límites. [Referencia Workers](https://developers.cloudflare.com/workers/reference/how-workers-works/) y [Static Assets](https://developers.cloudflare.com/workers/static-assets/).

La SPA usa el mismo origen y el catálogo caliente amortiza SQL. La memoria del isolate puede perderse: es una optimización, no fuente de verdad. La sesión permanece sin caché pública.

Autoescalado de cómputo no equivale a D1 ilimitado, archivos sin costo, correo ilimitado ni ausencia de cuota. El ensayo con dos sesiones y un catálogo pequeño no representa diez mil identidades escribiendo simultáneamente. Faltan cargas con dataset representativo, escrituras y varias redes/regiones.

## 9. Criterio 9 — Escalabilidad e integridad de base de datos

### 9.1 Esquema y catorce migraciones

D1 conserva SQLite relacional con claves foráneas, CHECK, unicidad, índices y triggers, sin Prisma ni PostgreSQL. El directorio operativo es **apps/api/migrations**; no existe /migrations operativo en raíz. La copia inicial bajo specs es documental.

Reconstruir 0001–0014 en SQLite aislado produce **50 tablas de aplicación, 62 índices explícitos y 134 triggers**, excluyendo tablas internas y el registro de migraciones D1. Es inventario estructural, no tamaño/filas productivas. La consulta remota `wrangler d1 migrations list DB --remote --env=""` respondió **No migrations to apply** al cierre, sin modificar datos.

| Archivo                                    | Cambio principal                                                 |
| ------------------------------------------ | ---------------------------------------------------------------- |
| 0001_initial.sql                           | Ocho módulos, relaciones, restricciones y directorios            |
| 0002_catalog_cache.sql                     | catalog_cache_state y revisión transaccional                     |
| 0003_auth_guards.sql                       | Sesiones/MFA y consumo de segundo factor                         |
| 0004_public_profiles.sql                   | Proyección pública de perfiles                                   |
| 0005_listing_eligibility.sql               | Elegibilidad de publicaciones                                    |
| 0006_slice2_operations.sql                 | Guardas de operaciones, medios y eventos de reembolso            |
| 0007_slice3_tutoring_trust_admin.sql       | Tutorías, confianza, correo y administración                     |
| 0008_completed_listings.sql                | SOLD automático en producto/servicio y restricciones compatibles |
| 0009_reconcile_completed_listings.sql      | Conciliar publicaciones de acuerdos completados                  |
| 0010_real_email_providers.sql              | Cola compatible con proveedores reales                           |
| 0011_direct_institutional_registration.sql | Activación directa sin reactivar suspendidos                     |
| 0012_optional_r2_fallback.sql              | Objetos/chunks D1 para archivos sin R2                           |
| 0013_profile_avatar_cleanup.sql            | Retirada segura de avatar sin alterar comprobantes               |
| 0014_direct_product_agreements.sql         | Instantánea y guardas de compra directa                          |

Seeds: Libros, Separatas, Electrónica/Artículos, Tutorías, Programación, Diseño e Impresiones. Directorio de nueve facultades con escuelas: Ciencias Agrarias; Ciencias Biológicas; Ciencias Económicas, Administrativas y Contables; Ciencias Sociales; Ciencias de la Educación; Ciencias de la Salud; Derecho y Ciencias Políticas; Ingeniería Química y Metalurgia; Ingeniería de Minas, Geología y Civil. No se crean usuarios/operaciones sintéticos para aparentar actividad.

### 9.2 Índices, concurrencia y límites

Índices concretos: tutoring_availability_active, tutoring_offer_school_course, trust_incident_agreement_status, trust_access_admin y email_mode_due, además de los de catálogo/sesiones/operaciones. SQL parametrizado, listas paginadas y orden estable reducen riesgo y trabajo repetido. No se afirma un buscador FTS distribuido ni planes EXPLAIN medidos sobre grandes datos.

La composición utiliza `DB.withSession('first-primary')`: no acredita sharding ni réplicas de lectura configuradas por el proyecto. Una base D1 individual procesa consultas secuencialmente y su capacidad depende del trabajo por consulta. Batch/caché amortizan solicitudes, no convierten escrituras en multi-master. [Concurrencia y límites D1](https://developers.cloudflare.com/d1/platform/limits/).

withD1Retry añade hasta tres reintentos: 50, 100 y 150 ms, solo ante SQLITE_BUSY, database is locked o sobrecarga explícita/7429. No repite errores ambiguos de red/commit, restricciones o conflictos de negocio. Batch conserva atomicidad; CAS e idempotencia siguen rechazando versiones obsoletas.

### 9.3 Archivos, Excel y recuperación

No hay r2_buckets activo en el despliegue. createMediaStorage selecciona fallback D1 durable con objetos/chunks de 256 KiB, máximo 5.000.000 bytes y visibilidad separada. No son Data URLs públicas ni RAM temporal. Con MEDIA, el puerto utiliza R2 y permite leer archivos anteriores del fallback. R2 es recomendable para volumen institucional: conservar medios en D1 consume capacidad del motor relacional.

SheetJS CE 0.20.3 genera XLSX real en un adaptador Workers, con límites agregados de 5.000 filas /100.000 celdas y sin cuentas, QR, comprobantes o enlaces privados. scripts/verify-xlsx.py utiliza openpyxl fuera del runtime para validación independiente.

Migraciones reproducen esquema, no sustituyen backup de datos. Se requiere política de exportación/Time Travel, retención y simulacro de restauración; no se declara un RTO real de dos minutos.

## 10. Criterio 10 — Dominio, DNS, CDN y TLS

unimarket.unimarket-unsch.workers.dev es el subdominio HTTPS actual de Cloudflare, coherente con workers_dev=true y Worker unimarket. CDN/Anycast distribuye entrada y assets; no se afirma que el equipo controle la zona institucional o haya comprado un dominio propio.

**unimarket.unsch.edu.pe es una propuesta:** requiere aprobación UNSCH, control de DNS, Custom Domain/ruta Workers, certificado, actualización de APP_BASE_URL/orígenes y pruebas de cookies, CSRF y enlaces de correo. No existe delegación institucional demostrada en este repositorio.

La campaña observó timeouts IPv4 del generador. Preferir IPv6 permitió el ensayo aprobado sin modificar DNS del sistema ni desactivar TLS; no acredita todas las rutas/clientes. El rechazo 1027 es de cuota y no una demostración de fallo DNS/HTTPS.

## 11. Criterio 11 — Caché multicapa y mitigación de stampede

| Capa            | Política                                                        | Consistencia / privacidad                                                           |
| --------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Memoria isolate | JSON hasta 20 s, 256 entradas/8 MiB, máximo 512 KiB por entrada | Solo público; desechable; sin promesas/streams/sesiones compartidos                 |
| caches.default  | Respuestas públicas exitosas; TTL interno estricto 120 s        | Clave con revisión; no almacena Set-Cookie ni errores                               |
| HTTP            | public, max-age=30, s-maxage=120, stale-while-revalidate=300    | La SPA usa fetch cache:no-store; cabecera no demuestra caché de navegador utilizada |
| D1              | catalog_cache_state.revision                                    | Consulta amortizada hasta cada 20 s por isolate                                     |

Se cachean GET /api/v1/catalog, alias /api/v1/listings y GET /api/v1/tutoring/offers, incluidas búsquedas/filtros de esas listas. No se atribuye caché pública a todos los directorios, detalle, sesión, operaciones o evidencia.

La clave ordena parámetros, omite vacíos, normaliza términos/defaults y añade revisión. La memoria responde primero sin D1/Edge; en frío consulta revisión y Edge, y solo el miss carga SQL. Leases de datos con vencimiento coordinan cargas brevemente sin compartir I/O entre contextos; un error no deja una promesa rechazada permanente. Esto mitiga stampede, no constituye un bloqueo global distribuido.

Mutaciones exitosas invalidan memoria local; la revisión persistente deja obsoletas las claves Edge. Otros isolates pueden conservar datos **hasta 20 s** y consumidores respetar su TTL HTTP. No se promete invalidación mundial instantánea de SOLD. La base/lectura fresca solo ofrece AVAILABLE; el propietario conserva SOLD en Mis publicaciones.

Cache API no implementa stale-while-revalidate automáticamente: el almacenamiento interno usa TTL estricto. X-Edge-Cache:HIT puede proceder de memoria o Edge; X-Cache-Layer distingue MEMORY/EDGE/D1. HIT entre HTTP 200 no oculta errores de red o cuota en http_req_failed. [Diseño y límites](k6-cache-hardening.md).

## 12. Criterio 12 — CI/CD y procedimiento de despliegue

[ci.yml](../.github/workflows/ci.yml) se ejecuta en push/pull_request a main: checkout, Node 24, npm ci, npm run typecheck, npm test y npm run build. Tiene contents:read, cancelación de corrida previa y timeout de 20 minutos.

Build raíz compila Vite y hace `wrangler deploy --dry-run --outdir dist`. **No publica**, no migra remoto, no corre Playwright/k6 y no contiene un job de deployment ni credenciales Cloudflare referenciadas. No se inventa un resultado remoto de Actions no consultado. Lo implementado es CI más validación de empaquetado; CD automático está pendiente.

El despliegue existente se realizó con Wrangler CLI. `--env=""` selecciona el Worker predeterminado unimarket; `--env production` selecciona unimarket-production, una configuración distinta a la URL publicada.

```powershell
# Raiz, con Node 24
npm ci
npm run typecheck
npm test
npm run build
# Desde apps/api, con recursos/secretos ya provisionados
npx wrangler d1 migrations list DB --remote --env=""
npx wrangler d1 migrations apply DB --remote --env=""
npx wrangler deploy --env=""
```

El informe no vuelve a desplegar. Para CD real se recomienda job protegido con permisos mínimos, migraciones controladas, health checks y rollback. No regenerar claves existentes para una demostración ni introducir secretos en Git.

## 13. Criterio 13 — Pruebas de carga k6

### 13.1 Resultado productivo aprobado de 2.000 VUs

[Ensayo 20261214-v2-2000](k6-results/20261214-v2-2000.md) y [JSON original](k6-results/20261214-v2-2000.summary.json): final 15/12/2026 02:09:15 UTC, equivalente al 14/12 21:09:15 PET; salida k6 0 y todos los thresholds aprobados.

| Métrica                                  |                             Resultado |
| ---------------------------------------- | ------------------------------------: |
| Pico VUs / máximo preasignado            |                          2.000 /2.000 |
| Calentamiento / subida / meseta / bajada | 10 s a 20 VUs /120 s /**120 s** /30 s |
| Duración observada                       |                              285,56 s |
| HTTP totales / carga / preparación       |                   168.472 /168.467 /5 |
| Throughput global                        |                          589,98 req/s |
| p50 /p90                                 |                     317,49 /389,01 ms |
| **p95 /p99 globales**                    |                 **411,91 /557,05 ms** |
| **Fallos HTTP**                          |                            **0,00 %** |
| Peticiones durante meseta                |                               102.867 |
| p95 /p99 meseta                          |                     408,52 /499,71 ms |
| Throughput de meseta calculado           |            857,23 req/s =102.867 /120 |
| 5xx /status 0 de carga                   |                        0,00 % /0,00 % |

steady_reqs.rate original divide por duración global, no solo por 120 s. http_req_duration excluye DNS/TCP/TLS, conservados por separado en JSON. p99 no tenía umbral de 500 ms; el objetivo p95 sí se cumplió.

| Endpoint          | Peticiones de carga | p95 ms | Fallos % | HIT lógico entre HTTP 200 |
| ----------------- | ------------------: | -----: | -------: | ------------------------: |
| Catálogo          |              75.814 | 377,61 |     0,00 |                   99,97 % |
| Búsqueda filtrada |              42.115 | 367,76 |     0,00 |                   99,96 % |
| Tutorías          |              33.692 | 362,49 |     0,00 |                   99,98 % |
| Sesión            |              16.846 | 449,33 |     0,00 |       No aplica: no-store |

Perfil 90/10, pausas 1–3 s y dos sesiones técnicas. Generador Windows/i7-1065G7/ocho procesadores lógicos/15,79 GiB RAM y preferencia IPv6. Dataset: una publicación y cero ofertas académicas. No representa diez mil identidades, grandes listas ni escrituras financieras.

### 13.2 Errores exactos y cuota

La campaña inicial encontró status 0 y 503 en rutas públicas/cache. El setup histórico hacía GET públicos, no cientos de registros/logins. Se amortizó revisión D1, eliminaron promesas I/O globales y añadieron reintentos explícitos. Sin trazas históricas no se atribuyen todos los 503 a SQLITE_BUSY ni una causa única demostrada.

En v2, 5.000 alcanzó solo 3.735 VUs antes de parada manual (salida 103), 96,02 % de fallos y sin meseta; 10.000 recibió 429 en setup, salida 107 y cero VUs activos. Ambos siguen pendientes. [Informe completo v2](k6-results/20261214-v2-report.md) y [rechazo exacto 1027](k6-results/20261214-v2-edge-rejection.json).

Workers Free tiene **100.000 peticiones/día**, reinicio a **00:00 UTC**, equivalentes a **19:00 PET del día calendario anterior en Lima**. Error 1027 indica cuota y puede producirse antes de ejecutar código. La caché interna ahorra SQL, no evita contar invocaciones API. [Límites oficiales](https://developers.cloudflare.com/workers/platform/limits/#daily-requests).

La nueva [precomprobación](k6-results/20261215-budget-v3-budget.json), 15/12/2026 05:17:07 UTC (00:17 PET), todavía recibió 429/1027: **cero carga nueva** y ninguna renovación/alta para forzar el ensayo. Medianoche local no implica reinicio de cuota UTC.

### 13.3 Perfil pendiente y presupuesto de 52.622

| Parámetro              | 5.000 /10.000 VUs                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Calentamiento          | 5 s, 15 VUs                                                                         |
| Subida /meseta /bajada | 15 s /15 s /5 s; gracia termina iteraciones sin superar el tope                     |
| Pausa                  | Aleatoria 10–12 s por GET                                                           |
| Mezcla objetivo        | Catálogo 45 %, búsqueda 25 %, tutorías 25 %, sesión 5 %                             |
| Límite por VU          | Primera mitad hasta 4 GETs; segunda hasta 3; luego espera sin HTTP                  |
| Máximo por ensayo      | 17.500 y 35.000 peticiones de carga                                                 |
| Setup                  | Hasta 11 GETs por ensayo; reutiliza tokens, renueva login secuencial solo si expiró |
| Reserva de control     | 100 peticiones                                                                      |
| **Tope combinado**     | **52.500 +22 +100 =52.622 <55.000**                                                 |
| SLO                    | p95 <500 ms y fallos <1 % global/endpoint/meseta; HIT público >95 %                 |

Pausas 2,5–4 s en las curvas propuestas podrían superar el presupuesto; las mayores pausas y topes lo acotan independientemente del ritmo del generador. El presupuesto cubre esta campaña, no tráfico ajeno de la cuenta. La nueva meseta es de **15 s**, no 120 s; cambiar ventana/mezcla debe declararse al presentar resultados. VUs incluyen tiempo pensando, no equivalen a HTTP simultáneos.

run-budget-campaign.mjs precomprueba catálogo, exige pool existente ignorado por Git, corre 5.000, espera diez segundos y corre 10.000 solo si el primero cumple pico, meseta y SLO. Aborta ante 1027, conserva identificadores y no evade cuota. El consolidado calcula acreditación desde resultados, no fija un aprobado manual.

```powershell
$env:BASE_URL = 'https://unimarket.unimarket-unsch.workers.dev'
curl.exe -I --connect-timeout 5 --max-time 12 "$env:BASE_URL/api/v1/catalog"
# Solo con HTTP 200/cuota suficiente; identificador nuevo
node tests/load/run-budget-campaign.mjs campana-nueva
# Regenerar informe sin HTTP
node tests/load/build-budget-report.mjs campana-nueva
```

**Dictamen: parcialmente demostrado.** 2.000 aprobado; 5.000/10.000 pendientes. Los tests locales de presupuesto no acreditan rendimiento. [Consolidado y hashes](k6-results/20261215-budget-v3-consolidated.json) y [reproducción](../tests/load/README.md).

## 14. Criterio 14 — Código y esquema en GitHub

```text
/
├── apps/api/                 Worker, modulos, SQL y pruebas
├── apps/web/                 React y pruebas de interfaz
├── packages/contracts/      Zod y DTO compartidos
├── specs/                   Especificaciones, planes, tareas y OpenAPI
├── .specify/                Constitucion y plantillas SDD
├── e2e/                     Playwright y fixtures aislados
├── tests/load/              k6 y reportes/presupuesto
├── scripts/                 Validadores, incluido XLSX
├── docs/                    Informe, propuesta, licencias y evidencia
├── .github/workflows/ci.yml
├── CHANGELOG.md
└── package-lock.json
```

GitHub contiene código y esquema/semillas SQL, **no una copia de datos productivos privados**. Se excluyen .dev.vars, .env, .wrangler, node_modules, dist y artefactos de navegador. Un push autenticado no demuestra por sí solo visibilidad pública del repositorio ni reglas de protección de rama.

| Commit  | Hito                                                                                     |
| ------- | ---------------------------------------------------------------------------------------- |
| bae56c9 | Frontend Slice 3 y E2E del corte                                                         |
| d63d58f | Plantillas humanas T103/T120/T162                                                        |
| 50a6ba7 | Inicio/configuración de API productiva                                                   |
| 2ab4d51 | Identidad institucional y split-screen                                                   |
| 8568bea | Foto de perfil y navegación de cuenta                                                    |
| f7a3595 | Producto directo y seguimiento por rol                                                   |
| cc26808 | Caché, ráfagas y k6 mixto                                                                |
| 39058de | Evidencia aprobada 2.000 y cuota                                                         |
| 45465b1 | Presupuesto 52.622 y precomprobación 429; su título no prueba aprobación de 5.000/10.000 |

### Reproducción local

```powershell
# Node 24, desde raiz
npm ci
npm exec --workspace apps/api -- tsx scripts/setup-local.ts
npm run build
npm run db:migrate --workspace apps/api
# Terminal 1
npm run dev:api
# Terminal 2
npm run dev:web
```

Setup crea claves locales si .dev.vars no existe, sin imprimir/sobrescribirlas. Vite: localhost:5173; Wrangler: 8787. Catálogo vacío es válido: seeds solo contienen directorios. ADMIN se provisiona localmente por herramienta controlada, no alta pública. [Herramientas](../apps/api/scripts/README.md).

Verificar con npm run typecheck, npm test, npm run build, tests del presupuesto y E2E local. Reproducir remoto requiere credenciales/recursos propios; Git no entrega acceso productivo.

## 15. Criterio 15 — Conclusiones y recomendaciones

La solución implementa contratación universitaria trazable, producto directo, versiones de servicio y estados independientes. Reglas, contratos, SQL y pruebas proporcionan una base reproducible. El rendimiento acredita un perfil concreto de 2.000 VUs, sin demostrar capacidad ilimitada, SLA mensual o comportamiento de escritura masiva.

| Prioridad | Recomendación                                                            | Evidencia necesaria para cerrar                                   |
| --------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Alta      | Cuota suficiente; evaluar Workers Paid con presupuesto/alertas aprobados | Salud y ensayos 5.000/10.000 completos sin 1027                   |
| Alta      | R2 para volumen de medios                                                | Migración/lectura histórica privada y medición de costo/latencia  |
| Alta      | Definir prueba institucional de buzón o integración autorizada           | Titularidad demostrada; no equiparar activación con matrícula     |
| Alta      | MAIL_FROM y credenciales Brevo/Resend                                    | Recuperación/avisos entregados con evidencia de proveedor         |
| Alta      | Respaldos, retención y rotación de claves                                | Simulacro de restauración con RTO/RPO medidos                     |
| Alta      | Diez participantes UNSCH                                                 | T103/T120/T162 con Likert, éxito por tarea y observaciones reales |
| Media     | unimarket.unsch.edu.pe                                                   | DNS/TLS/orígenes aprobados y verificados por UNSCH                |
| Media     | CD protegido                                                             | Job real de deploy, migración, health y rollback                  |
| Media     | Cargas representativas                                                   | Dataset poblado, escrituras y varias redes/regiones               |
| Media     | Conciliar documentos históricos                                          | Reflejar alta directa, R2 opcional y consentimiento de producto   |

Workers Paid y dominio institucional son recomendaciones, no contrataciones realizadas ni gastos autorizados. No se asegura el costo mensual, disponibilidad o escalabilidad que no se midieron.

## 16. Criterio 16 — Sustento para presentación

### 16.1 Guion demostrable

1. Problema, actores y exclusiones: pago externo, sin chat/IA.
2. Arquitectura y recorrido presentación → aplicación → dominio/adaptador.
3. Catálogo, perfil y publicación en entorno preparado, sin datos privados ajenos.
4. Producto directo frente a servicio versionado y consentimientos.
5. Reporte/confirmación manual, entrega, recepción, cierre e historial privado.
6. Tutoría pagada, horario compatible y reprogramación; enlaces restringidos.
7. Tests, migraciones, contratos y Excel con ADMIN local autorizado.
8. JSON original k6: 2.000 aprobado, cuota y ensayos pendientes, sin confundir vus_max con VUs activos.
9. Evaluación humana pendiente, CI frente a deploy real y hoja de ruta institucional.

Si cuota bloquea producción, mostrar evidencia y demostrar funcionalidad en local identificado como tal. No usar pagos/datos reales de terceros ni presentar local como producción.

### 16.2 Matriz de los dieciséis criterios

| Criterio                   | Situación sustentable                                   | Evidencia / límite                                                          |
| -------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1. Problema/requerimientos | Documentado e implementado con cambios                  | RF-01–54 y AC/RNF; activación no prueba buzón                               |
| 2. Análisis/diseño         | Documentado                                             | Actores, reglas, flujos y ER contra SQL real                                |
| 3. Arquitectura            | Implementado y documentado                              | Ocho módulos/cuatro capas, Worker/Assets/D1; R2 opcional                    |
| 4. SDD                     | Implementado; conciliación recomendable                 | Specs/planes/tareas/OpenAPI/DTO y cambios posteriores                       |
| 5. Unitarias/integración   | Aprobado automatizado                                   | 184 API +82 web =266; sin porcentaje inventado                              |
| 6. E2E                     | Evidencia local; producción pendiente                   | Histórico 52/52 del corte, archivos posteriores; no E2E productivo completo |
| 7. UI/UX                   | Interfaz implementada; evaluación humana pendiente      | Paleta/rutas reales; T103/T120/T162 sin puntajes                            |
| 8. Escala frontend/backend | Diseño; capacidad parcialmente medida                   | Workers/Assets y caché; no diez mil identidades escribiendo                 |
| 9. Escala de BD            | Integridad; escala avanzada pendiente                   | 14 migraciones sin pendientes remotas, índices y backoff; sin sharding      |
| 10. Dominio/DNS/CDN        | workers.dev desplegado; dominio institucional propuesto | HTTPS actual; sin delegación edu.pe demostrada                              |
| 11. Caché                  | Implementado y probado                                  | Memoria 20 s/Edge 120 s; propagación de revisión hasta 20 s                 |
| 12. CI/CD                  | CI implementado; CD automático pendiente                | Actions prueba/build; deployment por Wrangler                               |
| 13. Carga                  | **Parcial: 2.000 aprobado; 5.000/10.000 pendientes**    | p95 411,91 ms, 0 %; 1027 y nuevo presupuesto sin ejecutar                   |
| 14. Código/esquema GitHub  | Versionado y reproducible                               | Monorepo, lockfile y SQL; no datos privados productivos                     |
| 15. Conclusiones           | Documentado                                             | Hoja de ruta verificable, sin SLA/gasto simulado                            |
| 16. Sustentación           | Material preparado; exposición por evaluar              | Guion/fuentes/matriz; no aprobación docente atribuida                       |

## Anexo A — Inventario físico de datos

Inventario de las 50 tablas permanentes tras las catorce migraciones, excluyendo temporales y tablas internas:

| Propiedad lógica   | Tablas reales                                                                                                                                                                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| users (11)         | `users_accounts`, `users_auth_consumptions`, `users_auth_tokens`, `users_faculties`, `users_mfa_challenges`, `users_mfa_consumptions`, `users_mfa_credentials`, `users_profiles`, `users_rate_limits`, `users_schools`, `users_sessions` |
| catalog (5)        | `catalog_cache_state`, `catalog_categories`, `catalog_listing_history`, `catalog_listing_images`, `catalog_listings`                                                                                                                     |
| agreements (7)     | `agreements_acceptances`, `agreements_agreements`, `agreements_cancellations`, `agreements_deliveries`, `agreements_operation_guards`, `agreements_requests`, `agreements_versions`                                                      |
| payments (7)       | `payments_details`, `payments_events`, `payments_media_links`, `payments_records`, `payments_refund_events`, `payments_refunds`, `payments_reports`                                                                                      |
| tutoring (5)       | `tutoring_availability`, `tutoring_offers`, `tutoring_reschedules`, `tutoring_reservations`, `tutoring_session_access`                                                                                                                   |
| trust (5)          | `trust_incident_access`, `trust_incident_evidence`, `trust_incident_resolutions`, `trust_incidents`, `trust_reviews`                                                                                                                     |
| notifications (3)  | `notifications_email_tasks`, `notifications_events`, `notifications_notifications`                                                                                                                                                       |
| administration (4) | `administration_audit_entries`, `administration_idempotency_keys`, `administration_moderation_actions`, `administration_mutation_guards`                                                                                                 |
| media (3)          | `media_fallback_chunks`, `media_fallback_objects`, `media_objects`                                                                                                                                                                       |

Las guardas protegen unicidad de consentimientos y reseñas, integridad de reservas y versiones, incluso ante clientes manipulados. Auditoría inmutable por aplicación/SQL no equivale a un almacenamiento externo inviolable ante privilegios completos de administración de base de datos.

## Anexo B — Evaluación humana pendiente

| Tarea         | Plantilla para diez participantes                                                   | Estado                                              |
| ------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------- |
| T103, Slice 1 | [Identidad/catálogo](../specs/001-identidad-catalogo/validation.md)                 | Likert 1–5, éxito y observaciones sin datos reales  |
| T120, Slice 2 | [Acuerdos/pagos/entrega](../specs/002-acuerdos-pagos-entrega/validation.md)         | Sin muestra, promedio ni tasa obtenida              |
| T162, Slice 3 | [Tutorías/confianza/gestión](../specs/003-tutorias-confianza-gestion/validation.md) | Evaluación humana pendiente; no confundir con tests |

Calcular promedio solo sobre respuestas válidas, indicando tamaño de muestra y ausencias; éxito por tarea con numerador/denominador. Una tabla vacía no equivale a 0 % ni a 100 %.

## Anexo C — Registro de cierre documental

- Inspección de código/manifiestos/SQL/contratos/rutas/CI y evidencia al 15/12/2026.
- Wrangler remoto: versión db2bf968-c44f-47c0-92f3-3e9f44c1a79b al 100 %; migraciones sin pendientes. Operaciones de lectura.
- Reconstrucción aislada: 50 tablas, 62 índices explícitos y 134 triggers; sin modificar D1 remota.
- Nueva ejecución npm test: 52 archivos/184 pruebas API y 33 archivos/82 pruebas web, todos aprobados.
- Revisión editorial: RF-01–54, dieciséis criterios, enlaces a fuentes y bloques Markdown/Mermaid equilibrados.
- Sin deploy, pagos, carga k6 masiva, migraciones remotas ni cambios de aplicación durante la redacción.
