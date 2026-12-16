# Herramientas locales

Desde apps/api: `npm exec tsx scripts/setup-local.ts` crea `.dev.vars` con claves aleatorias,
sin imprimirlas ni sobrescribir un archivo existente. Después aplicar migraciones locales.

`npm exec tsx scripts/provision-admin.ts` lee un objeto JSON desde stdin con email,
displayName, password y totpSecret (32 caracteres Base32). Enviar esos datos por un medio
local controlado, nunca argumentos de consola, historial compartido ni un archivo versionado.
El administrador debe haber demostrado control del correo institucional antes de la provisión.
Solo toca la persistencia local de Wrangler; no existe opción remota ni endpoint público.
No imprime contraseñas, claves ni secretos TOTP. Usar autenticador compatible RFC 6238.

## Recuperación de secretos del Worker remoto

Desde la raíz, `npx tsx apps/api/scripts/provision-worker-secrets.ts` lista los nombres
remotos del Worker predeterminado (`--env=""`) y genera únicamente los seis secretos
requeridos que falten: PASSWORD_PEPPER, CSRF_SECRET, ABUSE_KEY_SECRET, AUTH_DATA_KEY,
JWT_PRIVATE_JWK y JWT_PUBLIC_JWKS. Usa ES256 con el `JWT_ACTIVE_KID` de Wrangler.
`JWT_SECRET` por sí solo no sustituye la pareja ES256 de esta aplicación.
Los valores se generan en memoria, se pasan por stdin a `wrangler secret put` y no
se imprimen ni se guardan en archivos. Los secretos existentes se conservan; una
pareja ES256 parcialmente presente exige recuperar su otra mitad de forma controlada.

Este script **modifica producción** y debe usarse solo durante una provisión autorizada.
Antes de generar nuevas claves sobre datos existentes, verifica las versiones de pepper
y cifrado: cambiarlas sin conservar las anteriores puede impedir login o descifrado.
`.dev.vars` es solo local y no se carga automáticamente como secretos al desplegar.
Los fallos de arranque registran nombres de bindings ausentes con un requestId en logs
privados; la API conserva una respuesta genérica sin valores secretos.


## Promoción de una cuenta existente en producción

`promote-admin-remote.ts` es una herramienta de operador para el Worker predeterminado
`unimarket` y D1 `DB` (`--env=""`). Recibe por stdin únicamente `{ "email": "...@unsch.edu.pe" }`.
No crea cuentas ni cambia contraseñas: conserva todas las columnas de credenciales,
activa ADMIN y MFA, incrementa auth_version y revoca sesiones/desafíos previos.

Primero validar tipos/tests, aplicar migraciones remotas y ejecutar `npm run deploy`
desde la raíz. Después, desde apps/api, pasar el JSON por stdin a
`npm exec tsx scripts/promote-admin-remote.ts` mediante un canal local controlado.
Requiere acceso de despliegue y D1 a la cuenta Cloudflare.

La clave AUTH_DATA_KEY remota no se puede leer con Wrangler. La herramienta cifra
TOTP dentro del runtime productivo mediante una entrada temporal de despliegue,
sin añadir endpoints públicos ni aceptar destinatarios desde HTTP. El trabajo fija
cuenta, ID y clave pública RSA de entrega; su clave privada permanece solo en memoria.
El batch verifica que la contraseña siga intacta, cifra TOTP con la clave del runtime
y conserva un recibo de auditoría sellado. El rol no concede operaciones sobre terceros.
ADMIN mantiene operaciones personales con MFA; moderación sigue requiriendo ADMIN/MFA.

Al terminar restaura la entrada normal del Worker y elimina el archivo temporal
(que contiene solo configuración pública). Stdout muestra únicamente correo y clave
Base32 para un autenticador TOTP de 6 dígitos/30 segundos. No usar loggers, tee ni
redirección a archivo sobre esa salida. No versionar la clave. Si falla la restauración,
revisar el despliegue y restaurarlo antes de reintentar; una nueva provisión reemplaza
el TOTP anterior. `provision-admin.ts` conserva su comportamiento exclusivamente local.
