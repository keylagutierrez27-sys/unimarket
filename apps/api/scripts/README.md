# Herramientas locales

Desde apps/api: `npm exec tsx scripts/setup-local.ts` crea `.dev.vars` con claves aleatorias,
sin imprimirlas ni sobrescribir un archivo existente. Después aplicar migraciones locales.

`npm exec tsx scripts/provision-admin.ts` lee un objeto JSON desde stdin con email,
displayName, password y totpSecret (32 caracteres Base32). Enviar esos datos por un medio
local controlado, nunca argumentos de consola, historial compartido ni un archivo versionado.
El administrador debe haber demostrado control del correo institucional antes de la provisión.
Solo toca la persistencia local de Wrangler; no existe opción remota ni endpoint público.
No imprime contraseñas, claves ni secretos TOTP. Usar autenticador compatible RFC 6238.
