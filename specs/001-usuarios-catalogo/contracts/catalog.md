# Contrato catalog y medios — Slice 1

Base `/api/v1`; contrato estructurado en [openapi.json](openapi.json). Lecturas públicas sin
sesión; toda escritura exige sesión verificada y habilitada, propietario, Origin y CSRF.
No se habilitan compras, reservas ni acuerdos al publicar. Sin HTML enriquecido ejecutable.

## DTO de publicación

- `type`: PRODUCT o SERVICE, inmutable después de crear; propietario sale de la sesión.
- `title`: 5–120 caracteres, trim; `description`: 10–5000, trim; `categoryId` activo y
  compatible con el tipo. Moneda PEN implícita, respuesta `currency: PEN`.
- Producto: `pricingMode: FIXED`, `priceCents` entero positivo <=100000000, `condition`
  LIKE_NEW/GOOD/FAIR, `imageIds` propios 1–4 y distintos. Sin modality ni serviceKind.
- Servicio: `serviceKind` TUTORING/PROGRAMMING/DESIGN/PRINTING; `modality`
  IN_PERSON/ONLINE/BOTH. `pricingMode` FIXED con priceCents positivo o QUOTE con
  priceCents=null. `imageIds` propios 0–4 y distintos; sin condition.
- Categorías iniciales: Libros, Separatas, Electrónica/Artículos (PRODUCT); Tutorías,
  Programación, Diseño, Impresiones (SERVICE). serviceKind debe coincidir con categoría
  inicial correspondiente; una futura categoría usa el catálogo de tipos definido para ella.
- Respuesta: ID, campos públicos anteriores, imágenes `{mediaId,url,position}` (posición HTTP 0–3, SQL 1–4), propietario público,
  status AVAILABLE/PAUSED/SOLD/UNAVAILABLE, createdAt, updatedAt y version.
  Detalle privado usa `{listing,restricted,restrictionReason,imageIds}`; listado privado
  pagina esos objetos. Nunca revela secretos. No expone claves R2.
- PATCH: `expectedVersion` y todos los campos mutables de la variante original (reemplazo
  completo del contenido editable); `type` identifica la variante y debe coincidir con la guardada; no permite cambiarla.
  No se envían ownerId ni status. La lista de
  imágenes representa el orden completo. Una imagen retirada deja de ser pública; la
  política de eliminación física sigue pendiente, sin borrar R2 automáticamente.

## Operaciones

| Método y ruta | Entrada | Resultado |
| --- | --- | --- |
| GET /categories | type opcional | 200 categorías activas y tipos compatibles |
| GET /listings | filtros/paginación | 200 `{items,pagination:{page,pageSize,total,totalPages}}` públicos |
| GET /listings/{listingId} | ID | 200 detalle disponible; 404 si no publicable |
| GET /me/listings | status,type,page,pageSize opcionales | 200 listado propio con todos sus estados |
| GET /me/listings/{listingId} | ID | 200 detalle propio; ajeno 404 |
| POST /me/listings | CreateProductInput o CreateServiceInput | 201 PrivateListing; 422 campos/archivos inválidos |
| PATCH /me/listings/{listingId} | expectedVersion + contenido editable completo | 200 PrivateListing; 409 versión obsoleta |
| POST /me/listings/{listingId}/status | expectedVersion,status | 200 PrivateListing; 409 transición inválida |
| POST /me/media | multipart file,purpose PROFILE/LISTING | 201 `{mediaId,purpose,mime,sizeBytes,previewUrl,state}` STAGED |
| GET /me/media/{mediaId} | ID de imagen propia | 200 binario, preview privado; ajeno 404 |
| DELETE /me/media/{mediaId} | ID de imagen STAGED propia | 204 desvincula preview/abandona; no eliminación masiva ni de objeto CLAIMED |
| GET /media/{mediaId} | ID | 200 binario solo si vinculada a perfil público u oferta disponible; 404 en otro caso |

El upload puede residir en plataforma como mecanismo, pero su ruta sigue los permisos de users/catalog.
No se ofrece DELETE de publicaciones ni vinculación de URLs o claves de archivo libres.

## Filtros y orden

`q` <=200 caracteres, máximo 10 términos; título y descripción normalizados sin distinguir
mayúsculas/tildes. Cada término debe coincidir en alguno de ambos campos mediante coincidencia literal `instr(search_text,término)>0` (AND). No se interpretan operadores SQL ni expresiones de búsqueda avanzada.

`type=PRODUCT|SERVICE`, `categoryId`, `minPriceCents` y `maxPriceCents` enteros de 1 a
100000000 inclusivos, `modality=IN_PERSON|ONLINE|BOTH`, `facultyId`, `minRating` número
1–5 inclusive; `page>=1`, `pageSize=1..50`, default 20. Sin filtros, se conserva catálogo.
Todos se combinan con AND. Rango invertido o valor fuera del dominio: 422.

Cotización NULL no satisface límites de precio; producto sin modalidad no satisface modalidad.
BOTH satisface IN_PERSON y ONLINE; filtro BOTH exige ambas. Facultad procede de la escuela
actual del titular; sin escuela no coincide. Reputación sin historial devuelve average=null,
count=0 y no satisface mínimo. Promedio se deriva de valoraciones válidas, sin estrellas seed.
Orden `created_at DESC, id DESC`, estable si no hay escrituras; offset por page con total.
Cambios concurrentes pueden alterar páginas: el cliente permite recargar, no promete snapshot.

## Estados y concurrencia

| Estado actual | Acción permitida | Estado resultante |
| --- | --- | --- |
| AVAILABLE | pausar | PAUSED |
| PAUSED | reactivar | AVAILABLE |
| AVAILABLE o PAUSED | marcar vendido, solo PRODUCT | SOLD |
| AVAILABLE o PAUSED | marcar no disponible | UNAVAILABLE |
| SOLD o UNAVAILABLE | ninguna reactivación en este slice | sin cambio, 409 |

Repetir el estado actual con versión vigente es no-op 200. Si versión es obsoleta, 409 incluso
si status coincide, para no ocultar otros cambios. Restricción administrativa es independiente
y nunca se elimina mediante reactivación. Perfil/publicación usan CAS por versión y el batch
no continúa efectos cuando la condición falla. Cambio a AVAILABLE revalida todos los datos,
cuenta, categoría e imágenes. Ediciones terminales no reabren el anuncio.

## Archivos y autorización

JPG/PNG/WebP, hasta 5000000 bytes exactos, no cero bytes. 5000001 se rechaza; validar conteo
real además de metadatos. Carga por archivo, máximo multipart 5100000 bytes. MIME/firma y
estructura compatibles; rechazar SVG, GIF, archivos truncados detectables y contenido simulado.
Cantidad y pertenencia se verifican otra vez en D1 al vincular, no solo durante upload.

R2 permanece privado. Metadatos STAGED se reclaman dentro de la escritura de perfil/listing;
ningún ID ajeno o ya usado en otro vínculo concede acceso. `claimed_entity_id` se fija
al reclamar y nunca cambia; DELETE STAGED marca ABANDONED y retira preview, sin borrar R2. Una foto y cuatro slots de imagen
como máximo mediante restricciones de persistencia. Perfil, listing y enlaces de imagen
se actualizan coordinadamente; fallo preserva versión anterior. R2 no participa en batch D1.

GET de binario: Content-Type validado, X-Content-Type-Options nosniff, Cache-Control no-store.
STAGED solo preview autenticado del dueño; nunca ruta pública. Visibilidad se consulta antes
de cada entrega, incluidos cambios por pausa o restricción de cuenta. No se devuelven datos
financieros, evidencias de incidencias ni sessionAccess, aunque exista su esquema futuro.

Errores comunes según users.md. Identificador ajeno se responde 404 para no enumerar objetos.
RF cubiertos: RF-07 a RF-13 y controles de RF-05/RF-06; pruebas US1, US5, US6 y casos límite.

## Entrega backend operativa

GET `/api/v1/catalog` es la ruta canónica cacheada por revisión primaria D1.
GET `/api/v1/listings` sigue como alias no-store. Detalles, directorios, perfil y medios
no usan caché pública. Implementación de casos de uso en catalog/application/catalog-service.ts,
repositorio en catalog/infrastructure/d1-catalog-repository.ts y rutas en catalog/presentation/routes.ts.
La revisión de caché se invalida por triggers dentro de las mutaciones; no solo por borrado local.
