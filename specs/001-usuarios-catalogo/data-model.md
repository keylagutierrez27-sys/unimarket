# Data model — Slice 1 y base relacional de ocho módulos

Fecha: 2026-12-06. Contrato SQL: [contracts/0001_initial.sql](contracts/0001_initial.sql).
Destino futuro: `apps/api/migrations/0001_initial.sql`; este comando no aplica migraciones
ni crea código de aplicación. Las tablas futuras reservan persistencia, no endpoints ni
funcionalidades RF-14 en adelante.

## Convenciones

- IDs de dominio: UUID en `TEXT`; IDs estables legibles para directorios semilla.
- Tiempos: `INTEGER` Unix UTC en segundos; presentación en zona del usuario.
- Dinero: `INTEGER` de céntimos, moneda PEN; nunca coma flotante para importes.
- Booleanos: `INTEGER CHECK IN (0,1)`; enumeraciones: `TEXT CHECK`.
- Relaciones con claves foráneas e índices por propietario/estado/fecha; sin borrado
  en cascada de historiales comerciales. No hay políticas automáticas de retención.
- SQL preparado y parámetros enlazados; no interpolar búsqueda, filtros ni identificadores.
- La aplicación comprueba actor, habilitación y permisos antes de acceder al repositorio;
  el esquema refuerza invariantes de forma independiente.

## M01 users

| Tabla | Campos y relaciones relevantes | Invariantes |
| --- | --- | --- |
| `users_faculties` | id, name único, active | Nueve facultades oficiales semilla |
| `users_schools` | id, faculty_id FK, name, active | Escuela pertenece a una facultad; 28 escuelas semilla |
| `users_accounts` | email normalizado único, password_hash/salt/algorithm/iterations/pepper_version, role, verified_at, enabled, auth_version, fechas | STUDENT por defecto; ADMIN solo por provisión controlada; email minúscula y sin espacios exteriores |
| `users_profiles` | user_id PK/FK, display_name, school_id FK nullable, description, photo_id FK único nullable, version | Un perfil y como máximo una foto por cuenta; nombre 2–80 y descripción hasta 1000 caracteres |
| `users_sessions` | id sid, user_id FK, auth_version, created_at, expires_at, revoked_at, mfa_verified_at | Vigencia absoluta máxima 24 h; cierre revoca sid y recuperación incrementa auth_version |
| `users_auth_tokens` | user_id FK, purpose, token_hash único, created_at, expires_at, consumed_at, invalidated_at | Solo SHA-256 del secreto; propósito VERIFY_EMAIL o RESET_PASSWORD; exactamente 24 h; un token activo por usuario/propósito |
| `users_auth_consumptions` | token_id PK/FK, operation_id único, purpose, consumed_at | Guard transaccional con INSERT que falla ante token inválido, expirado o ya consumido |
| `users_mfa_credentials` | user_id PK/FK, encrypted_secret, key_version, enabled_at, last_accepted_step | TOTP cifrado con clave de Workers; no reusar el mismo paso aceptado |
| `users_mfa_challenges` | user_id FK, challenge_hash único, created_at, expires_at, consumed_at, attempts | Reto previo a sesión administrativa, límite de intentos y consumo único |
| `users_rate_limits` | scope, key_hash, window_start PK compuesta; count, expires_at | Contadores persistentes por ámbito, no locks en memoria |

Contraseñas: PBKDF2-SHA256 con Web Crypto, 100 000 iteraciones almacenadas por credencial,
sal aleatoria de 16 bytes y salida de 32 bytes; HMAC con pepper secreto antes de derivar,
según `research.md`. `password_pepper_version` identifica la clave de pepper de Workers Secrets
(inicialmente `v1`) para verificar y rotar credenciales. No almacenar JWT completos ni secretos
de enlaces en claro.
JWT ES256 en cookie HttpOnly del mismo origen: `sub`, `sid`, `authVersion`, `iss`, `aud`,
`iat`, `exp` y `amr` (métodos autenticados). Cada operación privada valida cuenta y sesión persistidas; el rol actual se
obtiene de la cuenta, sin confiar en un rol enviado por el navegador.

Verificación y recuperación: token aleatorio de 32 bytes, URL con secreto enviado al titular,
hash SHA-256 indexado. La consulta inicial por hash identifica token_id pero no lo consume.
El caso de uso ejecuta un único `D1.batch()` con: (1) INSERT en `users_auth_consumptions`
que valida propósito, vigencia y disponibilidad mediante trigger; su trigger AFTER marca
consumo; (2) UPDATE de cuenta asociado al token y operation_id generado para ese intento;
(3) para recuperación, reemplazo de credencial, incremento auth_version e invalidación de
resto de tokens/sesiones; (4) auditoría/evento. Cualquier fallo revierte el batch completo.
Un UPDATE con cero filas no es una guarda: D1 lo considera éxito. El INSERT protegido es
obligatorio para que dos consumos concurrentes no produzcan dos cambios de contraseña.

Reenvío: invalidar el token pendiente anterior y crear el nuevo más tarea de correo cifrada
en un batch. La respuesta no incorpora el token. Los mensajes pendientes llevan sobre
cifrado en el outbox para poder reintentarse; la clave de cifrado vive en Workers Secrets.

## Archivos y vínculo R2

`media_objects` registra id, owner_id, object_key único, context, content_type, size_bytes,
SHA-256 del contenido, state STAGED/CLAIMED/ABANDONED, claimed_entity_id, claimed_at,
abandoned_at y fecha. Contextos PROFILE y LISTING admiten
solo `image/jpeg`, `image/png`, `image/webp`, tamaño positivo y máximo **5 000 000 bytes**
(5 MB decimal). PAYMENT e INCIDENT quedan privados y sus políticas futuras no heredan
por accidente límites de imagen del catálogo.

La subida verifica tamaño real, firma y estructura de imagen antes de crear metadatos.
R2 almacena con claves aleatorias; una clave nunca equivale a autorización. No hay bucket
público de comprobantes. Las rutas de lectura pública solo proyectan medios ligados a un
perfil/oferta visible y nunca atraviesan contextos PAYMENT/INCIDENT.

R2 y D1 no comparten transacción. Primero se guarda el objeto validado y metadatos STAGED;
el guardado del perfil/publicación reclama medios del actor y contexto correctos en un
batch D1. La primera reclamación fija `claimed_entity_id` (user_id para PROFILE, listing_id para
LISTING y el identificador de pago/incidencia para contextos futuros) y `claimed_at`.
Los triggers de vínculo exigen ese identificador además de dueño/contexto/estado. Desvincular
una imagen no libera ni altera esa asociación: nunca puede reutilizarse en otra entidad. Una foto tiene FK único y una oferta hasta cuatro posiciones **1 a 4**,
únicas por publicación y por media_id. Los triggers verifican dueño, contexto y estado.
Los metadatos identificadores y la asociación reclamada del medio son inmutables.
Se permite STAGED → CLAIMED una sola vez o STAGED → ABANDONED; ABANDONED es final y
CLAIMED nunca vuelve a STAGED ni cambia entidad/fecha de reclamación. CLAIMED exige entidad
y fecha; STAGED carece de ambas; ABANDONED fija fecha de abandono y no puede reclamarse.
DELETE de una subida STAGED solo la marca ABANDONED y retira su vista previa; no borra
el objeto físico ni sus metadatos. El objeto previo no se borra
hasta una política de retención aprobada; los objetos huérfanos se registran para revisión,
sin introducir borrado automático durante este slice.

## M02 catalog

| Tabla | Campos y relaciones relevantes | Invariantes |
| --- | --- | --- |
| `catalog_categories` | id, slug y name únicos, listing_type, active | Siete categorías iniciales; producto/servicio coherente |
| `catalog_listings` | owner_id FK, type, category_id FK, title, description, search_text, price_kind, price_cents, currency, condition, service_kind, modality, status, restricted, version, fechas | Producto requiere precio fijo y conservación; servicio requiere modalidad y clase; cotización implica precio NULL |
| `catalog_listing_images` | listing_id FK, media_id FK único, position 1–4 | Máximo cuatro imágenes; propietario/contexto correctos |
| `catalog_listing_history` | listing_id+version PK, actor_id FK, snapshot_json, fecha | Instantánea por versión; no reescribe acuerdos |

`title`: 5–120 caracteres tras trim. `description`: 10–5000. Precio fijo: entero positivo hasta 100 000 000 céntimos,
PEN; el contrato HTTP valida hasta dos decimales antes de convertir a céntimos. Producto:
condition LIKE_NEW/GOOD/FAIR. Servicio: TUTORING/PROGRAMMING/DESIGN/PRINTING;
modality IN_PERSON/ONLINE/BOTH. No cambiar owner_id ni type tras creación.

Disponibilidad: AVAILABLE → PAUSED → AVAILABLE; AVAILABLE o PAUSED → SOLD solo productos;
AVAILABLE o PAUSED → UNAVAILABLE para ambos. SOLD y UNAVAILABLE son finales en este slice.
`restricted` es ortogonal y solo se modifica por un contrato administrativo futuro.

Creación de producto: insertar PAUSED, reclamar imágenes y vincularlas, guardar instantánea
y activar AVAILABLE en un único batch. El trigger rechaza producto AVAILABLE sin imágenes.
Edición con sustitución de imágenes: CAS por `version` y propietario, pausar dentro del
batch si requiere quitar la última imagen, actualizar vínculos y recuperar disponibilidad
anterior si sigue válida. Ningún estado intermedio sale de la transacción. El primer INSERT del batch en `administration_mutation_guards` valida por trigger actor,
habilitación, propiedad, versión esperada y ausencia de restricción. Si falla, aborta todo.
Luego UPDATE con CAS, incremento de versión e historial comparten esa transacción serial.
No se asume que UPDATE cero-filas revierte D1; se comprueba `RETURNING` como postcondición.
La misma guarda aplica a edición de perfil, con entity_type PROFILE.

Lecturas públicas: JOIN cuenta habilitada/verificada, publicación AVAILABLE no restringida,
perfil y resumen público de reputación. Las consultas del propietario usan otra proyección.
`search_text` se genera en aplicación con NFD, eliminación de marcas combinadas y minúsculas;
se evalúa cada término con `instr(search_text,?)>0` (AND). Evita escapes de LIKE y FTS no
necesarios para este corte. Orden estable `created_at DESC,id DESC`; índices compuestos
sirven filtros habituales. El filtro de facultad sigue profile.school_id → school.faculty_id.

## Persistencia preparada para M03–M08

| Módulo | Tablas y relaciones |
| --- | --- |
| tutoring | `tutoring_offers` (listing/tutor, curso, tema, duración), `tutoring_availability` (intervalos), `tutoring_reservations` (acuerdo único, participantes, intervalo, modalidad, estado, versión), `tutoring_session_access` (acceso cifrado), `tutoring_reschedules` (propuesta y resolución) |
| agreements | `agreements_requests`, `agreements_agreements`, `agreements_versions`, `agreements_acceptances`, `agreements_deliveries`, `agreements_cancellations` |
| payments | `payments_details` (destino cifrado), `payments_records`, `payments_reports` versionados, `payments_events` inmutables, `payments_refunds` externos |
| trust | `trust_reviews`, vista `trust_reputation_summary`, `trust_incidents`, `trust_incident_evidence`, `trust_incident_access`, `trust_incident_resolutions` |
| notifications | `notifications_events` durable outbox, `notifications_notifications` por destinatario, `notifications_email_tasks` con intentos, lease y sobre cifrado |
| administration | `administration_audit_entries` inmutable, `administration_moderation_actions`, `administration_idempotency_keys` por actor/operación/clave con hash de petición, `administration_mutation_guards` para CAS protegido |

Acuerdos: comprador distinto del vendedor y vendedor corresponde al propietario. FK
compuesta diferida garantiza existencia de la versión vigente; acuerdo y versión inicial
se insertan juntos en batch. Versiones y aceptaciones son inmutables; aceptar exige versión
vigente y participante. Pasar a ACCEPTED/COMPLETED exige dos aceptaciones. Entrega y pago
permanecen independientes; completar exige recepción de pago y recepción del comprador
posterior al cumplimiento del vendedor. Los casos de uso futuros validarán además cada
transición y autor: las tablas no conceden permisos de aplicación.

Pagos: reportes inmutables con evidencia privada; recibido se registra únicamente por el
receptor autorizado y nunca se revierte por conflicto de reserva. Reembolsos separados.
El esquema no contiene credenciales bancarias ni integra una pasarela.

Tutorías: intervalos semiabiertos `[starts_at,ends_at)` con inicio menor al fin. Triggers
INSERT y UPDATE impiden solapamiento de CONFIRMED por tutor **entre todas sus ofertas**;
permiten sesiones adyacentes. Otro trigger exige pago RECEIVED y acuerdo ACCEPTED con
participantes coherentes. CANCELLED/REJECTED no se reactivan. El coordinador futuro guarda
primero el hecho de recepción idempotente del dinero, luego intenta confirmación protegida;
si un conflicto revierte la reserva, no revierte el pago ya persistido y abre seguimiento.
No se habilita ese flujo en Slice 1. Reprogramación conserva horario hasta validación y
aceptación de contraparte; el trigger también protege el nuevo intervalo.

Reputación: valoración única por autor/acuerdo, puntuación 1–5 y acuerdo completado entre
los dos participantes. Sin filas válidas no existe promedio; la proyección devuelve
`averageRating:null, reviewCount:0`. No hay seed de reputación ni cuentas ficticias.

Incidencias: exactamente un objetivo usuario/publicación/acuerdo, evidencias privadas y
accesos excepcionales con justificación. Administración registra motivo y auditoría, sin
simular aceptación, pago o recepción de los participantes.

## Datos semilla y autoridad

Categorías: Libros, Separatas, Electrónica/Artículos (PRODUCT); Tutorías, Programación,
Diseño e Impresiones (SERVICE). Facultades y 28 escuelas tomadas del
[directorio oficial UNSCH](https://enlinea.unsch.edu.pe/index.php/facultades/) consultado
el 2026-12-06. Las denominaciones reflejan ese directorio; su gestión posterior no borra
referencias históricas. No se incluyen usuarios, ADMIN, contraseñas ni claves en semillas.

## Validación prevista y límites de evidencia

El contrato se carga íntegro en SQLite en memoria y se comprueban integridad referencial,
conteos semilla, restricciones de precio, máximo de imágenes, propiedad, tokens consumidos
una vez, aceptaciones y solapamiento. La ejecución posterior en D1 local mediante Wrangler
es una puerta de implementación: SQLite local no acredita por sí solo compatibilidad del
runtime, capacidad, costo o comportamiento concurrente remoto. No se declara `tsc`
ejecutado porque este artefacto es diseño SQL/documentación, sin TypeScript generado.



Validación realizada en esta fase (SQLite en memoria, 2026-12-06): **43 tablas, 40 triggers,
7 categorías, 9 facultades y 28 escuelas**; `foreign_key_check` sin filas e `integrity_check`
igual a `ok`. Se verificaron 31 rechazos de invariantes (correo, precio, longitudes, medios,
propiedad, CAS, tokens, aceptación, solapamiento, reversión de pago, valoración anticipada,
asociación inmutable de medios y abandono irreversible)
y se admitieron dos reservas adyacentes del mismo tutor. Esta evidencia no sustituye la
validación posterior en D1 ni afirma implementación de los módulos futuros.



## Ampliaciones operativas del backend Slice 1

La copia operativa de 0001 permanece idéntica al contrato. Migraciones aditivas:

- `0002_catalog_cache.sql`: `catalog_cache_state.id` singleton 1 y
  `catalog_cache_state.revision` INTEGER creciente; triggers actualizan la revisión en el
  mismo commit de modificaciones que afectan a la proyección pública.
- `0003_auth_guards.sql`: `users_mfa_consumptions.challenge_id` PK/FK consumible una vez,
  `user_id` FK, `step` monotónico por cuenta y `consumed_at`; triggers validan desafío,
  intentos, rol/estado y reutilización. La inserción de sesión revalida elegibilidad/authVersion.
- `0004_public_profiles.sql`: vista pública propiedad de users, sin email ni credenciales,
  consumida por catalog para elegibilidad y facultad. No se exporta un repositorio interno.
- `0005_listing_eligibility.sql`: revalidación de cuenta habilitada/verificada dentro de la
  escritura de creación de publicación.

El esquema operativo tiene 45 tablas de aplicación (excluye metadatos D1/migraciones).
Posición SQL de imágenes: 1–4; contrato HTTP: `mediaId` y posición 0–3. Paginación HTTP
incluye `totalPages`. PATCH de perfil preserva campos omitidos y permite null para
retirar escuela/foto. Esas representaciones no alteran las restricciones del modelo.

En D1 se verifica `PRAGMA quick_check` y `foreign_key_check`; `integrity_check` se limita
a validación SQLite independiente porque el binding D1 no lo admite. Los resultados de
esta entrega se registran en validation.md, sin sustituir mediciones remotas.
