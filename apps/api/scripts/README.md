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
