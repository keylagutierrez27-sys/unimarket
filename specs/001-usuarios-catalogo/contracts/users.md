# Contrato users — Slice 1

Contrato HTTP normativo: [openapi.json](openapi.json). Base `/api/v1`; JSON UTF-8, campos
camelCase, fechas ISO-8601 UTC y IDs opacos string. Persistencia usa segundos Unix, con
conversión en presentación. Zod valida y rechaza propiedades desconocidas. Sin CORS abierto.

## DTO y validaciones

- Registro: `displayName` 2–80 caracteres tras trim; `email` válido <=254, trim/lowercase,
  dominio exacto unsch.edu.pe salvo excepción de desarrollo; `password` 12–128 caracteres,
  sin truncar, normalizar ni incluir en respuestas. El servidor asigna STUDENT.
- Perfil mutable: `expectedVersion` entero >=1 y campos opcionales `displayName`,
  `schoolId` válido o null, `bio` <=1000 o cadena vacía, `avatarMediaId` propio o null.
  Al menos un campo mutable; omisión conserva valor, null retira los campos nullable.
  Correo, rol, verificación, restricción y propietario se rechazan si aparecen en PATCH.
- Perfil privado: `id,email,displayName,schoolId,facultyId,bio,avatarUrl,role,emailVerified,
  enabled,avatarMediaId,version`. Nunca passwordHash, sal, pepper, secret TOTP o tokens.
- Perfil público: `id,displayName,school,faculty,bio,avatarUrl,
  emailVerified,reputation:{average,count}`. `school` y `faculty` son objetos del directorio o null. Ausentes nullable; sin email completo, rol,
  habilitación interna, credenciales o datos de operaciones.
- Sesión: `user` (perfil privado o null), `expiresAt` ISO o null, `csrfToken` string o null.
  Expira a las 24 h desde login, sin renovación silenciosa; no devuelve JWT en JSON.
- MFA challenge: `challengeId,expiresAt`; caduca en 5 min, no autoriza endpoints privados.
  TOTP 6 dígitos y máximo 5 intentos; una vez aceptado, se consume junto con el contador.

## Operaciones

| Método y ruta | Entrada | Acceso | Resultado |
| --- | --- | --- | --- |
| POST /auth/register | displayName,email,password | público + Origin | 202 genérico; cuenta pendiente creada si procede, correo encolado |
| POST /auth/verify-email | token | público + Origin | 204, verifica una vez; 400 token inválido/vencido/consumido |
| POST /auth/resend-verification | email | público + Origin | 202 genérico, invalida anterior y encola nuevo si corresponde |
| POST /auth/login | email,password | público + Origin | 200 sesión y cookie; ADMIN 202 challenge sin cookie autorizada |
| POST /auth/mfa/verify | challengeId,code | público + Origin | 200 sesión con segundo factor; 400/401 challenge o código inválidos |
| GET /auth/session | sin cuerpo | público, cookie opcional | 200 sesión o user=null; no-store |
| POST /auth/logout | sin cuerpo | cookie, Origin, CSRF si sesión vigente | 204, revoca sid actual y limpia cookie; repetido 204 |
| POST /auth/forgot-password | email | público + Origin | 202 sin distinguir si existe cuenta |
| POST /auth/reset-password | token,password | público + Origin | 204 cambia contraseña y revoca sesiones/tokens; inválido 400 |
| GET /me | sin cuerpo | sesión vigente y cuenta habilitada | 200 perfil privado |
| PATCH /me | expectedVersion + campos permitidos | titular, Origin y CSRF | 200 perfil actualizado; 409 versión obsoleta |
| GET /users/{userId} | ID | público | 200 perfil público de oferente habilitado; 404 no publicable |
| GET /faculties | sin cuerpo | público | 200 directorio de facultades activas |
| GET /schools | facultyId opcional | público | 200 escuelas activas y su facultyId; 422 filtro inválido |

Login de cuenta no verificada o restringida se deniega con 403 tras comprobar contraseña,
sin conceder sesión. Cuenta inexistente/contraseña incorrecta: 401 genérico. Registro
repetido responde 202 genérico sin duplicar cuenta ni sobrescribir contraseña existente.
Reenvío explícito gestiona cuentas pendientes, no registro repetido como reseteo de credenciales.

## Consumo de tokens y sesiones

Token de 32 bytes aleatorios base64url, SHA-256 en D1; propósitos VERIFY_EMAIL y
RESET_PASSWORD separados. Validez de exactamente 24 h, límite exclusivo (`now < expiresAt`).
Reenvío del propósito invalida los previos, sin afectar otros propósitos. Consumo y efecto
(verificación o cambio de contraseña) deben realizarse como una unidad atómica con guarda
persistente; no se acepta un SELECT previo como prueba de vigencia.

La unidad de trabajo debe comprobar consumo único y ligar cada escritura al mismo ID de
operación. Un `UPDATE` de cero filas en un batch no es un error de transacción: si el claim
no se consiguió, ninguna otra escritura puede modificar la cuenta. Recuperación cambia
credencial y revoca sesiones y tokens en ese mismo resultado atómico. Prueba requerida:
dos recuperaciones simultáneas del mismo token solo pueden aplicar una contraseña.

JWT ES256 con authVersion y amr, clave identificada por kid y validación exacta de emisor/audiencia/algoritmo;
sid identifica sesión revocable en D1. Se verifica cuenta y rol actuales en primario.
Logout con sesión ausente o ya revocada elimina cookie y responde 204 sin revocar otra sesión.
Cookie de desarrollo puede omitir Secure solo en localhost; producción requiere HTTPS.
No se habilita autenticación a partir de un JWT decodificado sin verificar firma.

## Correo y secretos

Resend recibe verificación, recuperación y ningún comprobante o dato bancario. La URL usa
fragmento y `APP_ORIGIN` validado, nunca un Host del cliente. La SPA elimina el fragmento
antes del POST y aplica Referrer-Policy: no-referrer. Un GET de enlace no verifica automáticamente.
Outbox contiene payload cifrado si necesita conservar token para reintento; el token de
autorización en su tabla permanece hasheado. Ningún log contiene credencial, cookie o token.
No se crea centro de notificaciones ni envío de marketing en este slice.

## Errores y abuso

Envelope común: `{"error":{"code":"VALIDATION_ERROR","message":"...","fields":{},"requestId":"..."}}`.
400 token malformado/no válido; 401 sesión o credenciales inválidas; 403 cuenta/permiso/origen/CSRF;
404 recurso no visible; 409 conflicto de versión; 413 tamaño; 415 tipo; 422 validación de campos;
429 con Retry-After; 503 dependencia temporal. No incluir SQL, stack traces ni valores secretos.
Límites y parámetros criptográficos quedan fijados en research R03/R04.

RF cubiertos: RF-01 a RF-06 y RF-13. Pruebas trazadas: US2, US3, US4 y privacidad de US1.

## Ubicaciones operativas

Casos de uso: users/application/users-service.ts y puertos users/application/ports.ts.
Reglas puras en users/domain; SQL en users/infrastructure/d1-users-repository.ts;
Web Crypto/jose en users/infrastructure/web-crypto-security.ts; rutas Hono en users/presentation/routes.ts.
El flujo de perfil es PATCH parcial, como define la especificación; OpenAPI fue alineado
para no exigir reemplazo completo de los campos editables.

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
