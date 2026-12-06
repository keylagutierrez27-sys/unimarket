# Contratos internos y límites de capas

Las firmas siguientes son diseño de puertos, no archivos TypeScript implementados.
Los puertos viven en `application`; `domain` solo contiene TS puro. Resultados usan DTO
internos sin Request, Response, Context Hono, D1Database, R2Bucket, Zod ni clases `jose`.

## users: entradas y casos de uso completos

| Caso de uso | Entrada | Salida / efecto |
| --- | --- | --- |
| RegisterStudent | displayName,email,password,requestContext | Accepted; crea cuenta STUDENT pendiente + token + correo |
| VerifyEmail | opaqueToken,now | void; consumo único y verifiedAt |
| ResendVerification | email,requestContext | Accepted genérico, reemisión limitada |
| Login | email,password,requestContext | AuthenticatedSession o MfaChallenge |
| CompleteAdminMfa | challengeId,code,requestContext | AuthenticatedSession amr=password,otp |
| GetSession | verifiedTokenClaims o ausencia | SessionState vigente o anónimo |
| Logout | verifiedClaims o ausencia | void; revoca sid actual si existe |
| RequestPasswordReset | email,requestContext | Accepted genérico, encola enlace si corresponde |
| ResetPassword | opaqueToken,password,now | void; consumo, contraseña y revocación de todas las sesiones |
| GetOwnProfile | actor | PrivateUser |
| UpdateOwnProfile | actor,expectedVersion,campos permitidos | PrivateUser, conflicto si versión anterior |
| GetPublicUser | userId | PublicUser o NotFound |
| ListFaculties | sin entrada | Faculty[] activas |
| ListSchools | facultyId opcional | School[] activas |

`Actor` contiene userId, role, sessionId, verified, enabled y amr; se construye desde
identidad validada y estado actual, nunca desde JSON libre. `RequestContext` solo incluye
requestId, hash de claves de abuso y origen validado; no contamina entidades del dominio.

## users: puertos de salida

- `AccountRepository`: findByNormalizedEmail, findById, createWithProfile; no devuelve
  passwordHash a otro módulo. Sus métodos de credenciales solo se usan dentro de users.
- `ProfileRepository`: getOwn, getPublic, updateWithVersion; proyección pública explícita.
- `AcademicDirectory`: listFaculties, listSchools, requireActiveSchoolAndFaculty.
- `PasswordHasher`: hash(password)->versionedCredential, verify(password,credential),
  needsRehash. Adaptador Web Crypto conoce sal, pepper y parámetros; dominio no.
- `TokenSecrets`: generateOpaqueToken, sha256; `JwtCodec`: sign(sessionClaims), verify(jwt).
  Infraestructura implementa con Web Crypto y jose; no se exportan claves privadas.
- `SessionRepository`: create, findActiveBySid, revokeSid, revokeAllForUser; cada lectura
  autorizada comprueba cuenta y versión de autenticación actuales en D1 primario.
- `AuthTokenRepository`: issueReplacingPurpose, findMetadataByHash, consumeWithEffect;
  todo efecto se ejecuta por unidad atómica, sin API que permita marcar consumo a ciegas.
- `MfaPort`: verifyChallengeAndConsumeStep, createChallenge; secretos cifrados y TOTP en
  infraestructura. Provisión controlada fuera de HTTP ordinario.
- `AbuseLimiter`: consume(scope,keyHash,window,limit)->allowed,retryAfter.
- `AuthEmailOutbox`: enqueueEncryptedTemplate(template,to,token,expiresAt) dentro del
  resultado de emisión. `EmailSender`: send(task,idempotencyKey)->deliveryResult, Resend.
- `Clock`: nowEpochSeconds; `IdGenerator`: UUID; `AuditWriter`: append(actor,action,entity,
  time,metadataAllowlisted), sin tokens ni contraseñas.

## catalog: entradas y casos de uso completos

| Caso de uso | Entrada | Salida / efecto |
| --- | --- | --- |
| ListCategories | type opcional | categorías activas |
| SearchPublicListings | q + filtros validados + página | ListingPage de ofertas públicas |
| GetPublicListing | listingId | PublicListing o NotFound |
| ListOwnListings | actor,status/type/paginación | PrivateListingPage |
| GetOwnListing | actor,listingId | PrivateListing o NotFound |
| PublishProduct | actor,ProductCreate | PrivateListing con 1–4 imágenes |
| PublishService | actor,ServiceCreate | PrivateListing con tarifa/modo válidos |
| UpdateOwnListing | actor,id,expectedVersion,contenido completo | PrivateListing |
| ChangeListingStatus | actor,id,expectedVersion,status | PrivateListing o conflicto |
| UploadOwnImage | actor,purpose,stream acotado,declaredMime | MediaUpload STAGED |
| PreviewOwnImage | actor,mediaId | ImageDelivery privada |
| AbandonStagedImage | actor,mediaId | void; quita preview sin borrado físico automático |
| GetPublicImage | mediaId | ImageDelivery solo con vínculo público vigente |

## catalog: puertos de salida

- `ListingRepository`: findPublic, searchPublic, findOwned, listOwned, createWithImages,
  updateWithVersion, changeStatusWithVersion. Las mutaciones devuelven nueva versión y
  son atómicas con vínculos/historial mediante unidad de trabajo; no hacen SELECT+UPDATE inseguro.
- `CategoryReader`: listActive, requireCompatibleCategory; propiedad lógica de catalog.
- `AccountEligibilityReader` (contrato público users): getEligibility(userId) devuelve solo
  verified,enabled,role; sin acceso al repositorio users desde catalog.
- `PublicProfileReader` (users): getPublicByIds(userIds), para DTO de oferentes sin N+1.
- `AcademicFacultyReader` (users): resolveFacultyByUserIds, sin repositorio interno ajeno.
- `ReputationReader` (trust): getSummaries(userIds)->mapa average|null,count. Implementación
  mínima readonly sobre su vista/consulta; las escrituras de valoraciones no forman parte del slice.
- `MediaRepository`: stage, getOwned, claimForProfile/Listing, listBindings, abandonStaged,
  resolvePublicBinding. Valida dueño/contexto/cupos y nunca devuelve datos de PAYMENT/INCIDENT.
- `ObjectStorage`: putValidatedImage, getObject; el caso de uso no recibe un R2Bucket.
  El adaptador devuelve contenido/MIME acotados, no una URL R2 pública.
- `ImageInspector`: inspect(bytes)->mime,size,validity; rechaza formato o estructura inválida.
- `ListingHistoryWriter`, `AuditWriter`, `Clock`, `IdGenerator`: contratos pequeños inyectados.

## Atomicidad y colaboración

`UnitOfWork` ofrece operaciones de aplicación concretas para registro, consumo de tokens,
perfil y publicaciones. Su implementación D1 construye `batch` de prepared statements;
no expone una transacción interactiva ni callback que haga awaits de red dentro de ella.

Para CAS, el batch inserta primero una guarda persistente con operationId único; un trigger
valida actor/versión y genera error si no coincide. El resto liga su UPDATE y sus vínculos,
historial/auditoría a esa misma guarda. Cualquier fallo SQL revierte todo el batch. No se
exponen métodos que escriban vínculos ignorando la guarda. La guarda y sus invariantes
se especifican en data-model/SQL; se prueban mutaciones concurrentes y cero filas.

Para consumo de token, un INSERT de consumo protegido valida token/purpose/expiry y marca
uso; las escrituras siguientes se asocian al operationId de ese consumo. Lo recibido antes
mediante lectura es solo metadato, no autorización suficiente.

D1 no puede hacer atómico un put en R2 ni un envío Resend. R2 se prepara antes de reclamar
metadatos; correo se encola con la escritura de emisión y se envía después. `scheduled`
reintenta outbox mediante lease persistente y clave idempotente del proveedor; nunca guarda
token de enlace plano en payload_json. Un fallo no revierte una cuenta o publicación confirmada.

`administration` aporta auditoría mínima; `notifications` aporta entrega esencial de correo;
`trust` aporta solo proyección de reputación. Los otros módulos no montan rutas. No se importa
un repositorio privado ajeno para acelerar una consulta: cada dueño expone el lector necesario.

## Regla de dependencias

presentación -> aplicación -> dominio; infraestructura -> puertos de aplicación/dominio.
`composition.ts` es el único lugar que conoce los adaptadores concretos y los inyecta.
Contratos HTTP compartidos pertenecen al borde; pruebas arquitectónicas revisan imports,
sin duplicar entidades SQL dentro del frontend ni introducir SDK externos en el núcleo.

## Correspondencia con implementación

Los puertos de users se agrupan en application/ports.ts y los de catalog en su
application/ports.ts; cada método de mutación de repositorio es una unidad atómica explícita.
UnitOfWork genérico está en platform/application/ports.ts y el adaptador D1 en platform/d1.ts.
Los medios compartidos se coordinan desde platform/application con puertos puros;
ningún SDK entra en domain/application. Cache API se inyecta desde composición como
respondedor público, sin importar infraestructura en presentación.
