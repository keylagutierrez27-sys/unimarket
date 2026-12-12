# Validación de implementación — Slice 1

Fecha: 2026-12-06 (America/Lima). Backend y frontend de US1–US6 implementados.
**106/107 tareas completas**; T103 conserva pendiente únicamente la evaluación real
con 10 participantes para SC-006/SC-007, por indicación expresa del usuario.

## Resultado ejecutado

| Comando                                   | Resultado final                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `npm run typecheck`                       | PASS: tsc --noEmit en API, web app/config/tests, contratos y tooling/E2E                         |
| `npm test`                                | PASS: 72 API (16 archivos) + 20 web (7 archivos), total 92                                       |
| `npm run test:unit`                       | PASS: 14 dominio/arquitectura API + 20 interfaz web                                              |
| `npm run test:integration`                | PASS: 58 pruebas Workers de integración/contratos (13 archivos)                                  |
| `npm run test:contracts`                  | PASS: 5 pruebas (2 archivos), subconjunto incluido en las 58 anteriores                          |
| `npm run build`                           | PASS: Vite (49 módulos) y Wrangler deploy --dry-run; sin publicación                             |
| `npm run test:e2e`                        | PASS: 14 recorridos Chromium (7 escritorio + 7 móvil), 1.6 min                                   |
| `npm run db:migrate --workspace apps/api` | PASS previo: cinco migraciones D1 locales; E2E también aplica las cinco en persistencia separada |
| `git diff --check`                        | PASS                                                                                             |

TypeScript se ejecuta con strict y sin emitir código. No se usa passWithNoTests ni se
excluyen suites fallidas. Integración utiliza Miniflare/Workers con D1/R2/Cache API reales
locales; UI utiliza Vitest/JSDOM. Playwright usa la SPA Vite y API real, sin interceptar ni
simular sus respuestas. `globalSetup` aplica migraciones en `apps/api/.wrangler/e2e`,
puertos 8789/5189, sin reutilizar servidores ni tocar `.wrangler/state` del desarrollador.
Los fixtures generan cuentas/ofertas sintéticas y descifran correo únicamente en el proceso
de prueba; no se agregan endpoints públicos para tokens ni se envían correos reales.

Entorno: Node 24.19.0, TypeScript 7.0.2, Vitest 4.1.12, Playwright 1.65.2,
@cloudflare/vitest-plugin 1.10.3, Wrangler 4.171.0. Versiones exactas en package-lock.json.
`.dev.vars` está ignorado; no se imprimieron claves. Las semillas SQL no incluyen cuentas.

También se arrancaron los servidores con sus valores por defecto y se comprobó
`http://localhost:5173`: HTML UniMarket, proxy al Worker 8787, siete categorías y
sesión anónima. Ambos procesos de comprobación se cerraron al terminar; el proyecto
queda preparado para iniciar con `npm run dev:api` y `npm run dev:web`.

## Fallos encontrados y corregidos

- Primer ciclo de UI: nombres de labels con instrucciones y opciones de consultas de
  Testing Library incorrectas en tests. Se corrigieron las consultas y tipos.
- Primer E2E: registro/verificación funcionaban pero login devolvía 503. La generación
  de `.dev.vars` escapaba las comillas JSON de JWK dentro de valores dotenv dobles.
  `setup-local.ts` ahora escribe esos valores entre comillas simples. Se reparó el archivo
  local conservando las claves existentes y se comprobó login/firma real en navegador.
- Se corrigieron selectores E2E para selects mediante rol accesible y el estado Vendido
  dentro de su tarjeta, evitando ambigüedad con la opción del filtro. La ejecución final
  completa pasó en ambos tamaños de pantalla, sin retries ni pruebas omitidas.

## Recorridos de frontend comprobados

| Historia | Evidencia Vitest / navegador                                                                                                                                                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| US1      | Búsqueda/filtros, conversión exacta, errores/reintento/vacío, respuestas fuera de orden; invitado sin cookie consulta catálogo, detalle y oferente y recarga ruta SPA                                     |
| US2      | Registro STUDENT sin selector de rol; fragmento retirado antes de requests; abrir enlace no verifica hasta POST explícito; verificación real desde outbox cifrado                                         |
| US3      | Login/rehidratación, cookie HttpOnly, sin JWT en storage, challenge OTP ADMIN, logout fallido reintentable, recuperación y nueva contraseña reales; 401 conserva borrador al reingresar a la misma cuenta |
| US4      | Edición nombre/bio/escuela/foto; carga R2 real y recarga persistente; conflicto CAS conserva borrador y requiere conciliación explícita; formato/cupo/reintento de imagen                                 |
| US5      | Producto con imagen R2, edición exacta de precio, pausa/reactivación, confirmación de vendido y terminal sin reactivar; catálogo invalidado tras cada mutación                                            |
| US6      | Servicio con modalidad/cotización y priceCents null, sin convertirlo en cero; filtro de precio lo excluye; ninguna acción de reserva/pago futuro                                                          |

Los seis recorridos anteriores pasaron en escritorio (1280×900) y móvil (360×800).
Adicionalmente se comprobó catálogo a 390×844 sin desborde horizontal y enlace
«Saltar al contenido» mediante Tab/Enter. Se inspeccionaron capturas generadas localmente
por Playwright (`test-results/catalog-desktop.png`, `catalog-mobile.png`, ignoradas por Git).
Esto acredita comprobaciones automáticas, no la evaluación de participantes ni un barrido
manual exhaustivo de teclado/tecnologías de asistencia.

## Evidencia por requisitos

| RF / historia               | Implementación y pruebas verificadas                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| RF-01, RF-02 / US2          | Dominio institucional exacto, excepción limitada a pruebas, normalización/unicidad concurrente, verificación/reenvío, token único y límite exclusivo de 24 h                   |
| RF-03, RF-04 / US3          | JWT ES256 validado, cookie HttpOnly, revocación real, recuperación con respuesta genérica y consumo concurrente único; segundo factor ADMIN y rechazo de reuso                 |
| RF-05, RF-06 / US4 y acceso | Perfil propio, escuela/facultad, foto en R2, control de propiedad/rol/estado, CSRF/Origin y guardas CAS; no modificar correo/rol desde perfil                                  |
| RF-07, RF-09 / US5          | Producto completo con precio/conservación/imágenes, estados propios, versión e historial; publicación ajena, terminales y conflictos rechazados                                |
| RF-08, RF-09 / US6          | Cuatro clases de servicio, modalidad y precio fijo/cotización exclusivos; no crea reservas, acuerdos ni pagos                                                                  |
| RF-10 a RF-13 / US1         | Catálogo y detalle/oferente sin sesión, búsqueda literal normalizada, intersección de filtros, precios NULL excluidos de rangos y reputación ausente sin inventar puntuaciones |

Las pruebas del servidor se complementan con las pruebas de UI y recorridos reales
descritos arriba; no sustituyen la evaluación humana pendiente.

## Casos críticos demostrados

- Tokens vencidos, consumidos o de otro propósito se rechazan; reenvío invalida el anterior.
  Dos recuperaciones simultáneas del mismo token no aplican dos contraseñas.
- Cierre de sesión y recuperación invalidan realmente las credenciales de sesión anteriores.
  Restricción de cuenta impide usar un JWT previo. ADMIN exige OTP y limita intentos.
- PBKDF2-SHA256 con prehash HMAC coincide con vector independiente; TOTP coincide con
  RFC 6238 truncado a seis dígitos. Pepper puede rotarse sin revelar cuentas inexistentes.
- JPG, PNG y WebP válidos se aceptan. Se rechazan firmas falsas, truncamiento y CRC/RIFF
  incorrectos. Carga JPEG válida de exactamente 5000000 bytes aceptada; exceso rechazado.
- Hasta cuatro imágenes por publicación; quinta, imágenes ajenas o reutilizadas en otra
  entidad se rechazan. STAGED/ABANDONED y evidencias privadas no son accesibles públicamente.
- Fallo R2 no crea metadatos. Fallo D1 tras put conserva el objeto privado sin vínculo
  público ni filtración de clave; no se inventa una transacción distribuida o borrado de retención.
- Fallo de correo deja tarea cifrada reintentable sin borrar ni duplicar la cuenta.
- Las escrituras de perfil/publicación usan guardas persistentes y batch: un conflicto
  no deja cambios parciales de imagen, historial o revisión. UPDATE cero-filas no se usa
  como señal de rollback.

## Caché pública ADR-10

Solo GET `/api/v1/catalog` exitoso usa Cache API. Clave con filtros/página normalizados
y revisión leída de D1 primario. Respuesta al navegador public,max-age=0,must-revalidate;
copia interna con TTL de 60 segundos. Ningún Set-Cookie o contenido personalizado se almacena.

Se verificaron HIT/MISS, cambios de publicación/perfil/habilitación, rollback que no cambia
revisión, dos cachés simulando centros distintos y un put antiguo que termina después
de una mutación. Las entradas previas dejan de ser seleccionables por revisión, sin
afirmar una purga física global. Se probó también Cache API real dentro del runtime local.

Fallos de caché leen D1; fallo al leer revisión no sirve contenido anterior. Alias /listings,
detalle, identidad, gestión propia, medios y errores conservan no-store.

## Arquitectura y persistencia

Ocho módulos con domain/application/infrastructure/presentation. Las pruebas de imports
rechazan dependencias externas y SDK/SQL en el núcleo, referencias hacia capas externas
y acceso a repositorios privados de otro módulo. Actor es contrato compartido puro.
Errores de dominio se traducen a HTTP en presentación. Auditoría se inyecta desde su módulo.

La migración 0001 es copia byte a byte del contrato y contiene semillas de siete categorías,
nueve facultades y 28 escuelas. Migraciones 0002–0005 añaden revisión de caché, guardas
MFA/sesión, vista pública propiedad de users y elegibilidad transaccional al publicar.
En D1 se comprobaron foreign_key_check y quick_check. El esquema de reservas se probó
directamente: impide solapamiento entre ofertas de un tutor, admite intervalos adyacentes
y conserva el pago recibido si falla la reserva. Eso no habilita endpoints de tutorías/pagos.

## Seguimiento y evaluación humana pendiente

`tasks.md`: 106 completas; T103 parcial. La comprobación automática móvil/teclado descrita
arriba está realizada. **No hay resultados de participantes**: el usuario indicó
«Todavía no; dejar evaluación humana pendiente». SC-006 y el componente humano SC-007
no se consideran cumplidos ni se reemplazan por las pruebas automáticas.

Para cerrar T103 registrar una evaluación real de 10 participantes representativos:
identificador anonimizado, dispositivo, resultado por tarea (registro/verificación,
publicación y búsqueda con filtros), asistencia, tiempo, dificultades y reconocimiento de
disponibilidad/precio fijo/cotización/Sin valoraciones. Evaluar los umbrales de al menos
9 de 10 del spec; no completar este apartado hasta disponer de observaciones reales.

SC-001–SC-005 tienen la evidencia automatizada de servidor y SPA descrita por historia;
el alcance de los resultados es el conjunto de prueba local. No se afirma capacidad,
disponibilidad, costos o recuperación de producción sin medirlos.

No hubo despliegue, contratación de servicios ni envío de correos reales. MAIL_MODE=test
retiene outbox cifrado; el uso manual con correo real requiere configurar Resend y remitente.
Staging/producción requieren recursos, origen, dominio/remitente y secretos propios.
No se modificaron los checklists de requisitos ni la constitución.
`.specify/extensions.yml` no existe: sin hooks de implementación registrados.

## Verificación de ajustes posteriores — 2026-12-06

JFIF JPEG/pjpeg con normalización de MIME y atajos de cuenta en MAIL_MODE=test implementados.
Resultado nuevo: `npm test` PASS, 75 pruebas API (17 archivos) y 23 web (7 archivos), total 98;
`npm run test:e2e` PASS, 16 recorridos Chromium en escritorio/móvil (1.9 min);
`npm run build` PASS sin publicar; `npm run typecheck` PASS en API/web/contratos/tooling.
Se prueba contenido real JFIF, preview R2 como image/jpeg, falsificación, exceso de 5 MB,
tokens utilizables una sola vez, ausencia de tokens con Resend y rechazo de modo test en
staging/producción. Navegador prueba registro/verificación, foto JFIF y recuperación sin correo.

Se actualizó la aserción antigua de respuesta idéntica durante MAIL_MODE=test: esa excepción
ahora está autorizada explícitamente; modo real mantiene mensaje genérico sin token.
Un test de edición esperaba antes de cargar categorías: ahora espera la opción disponible.
E2E detectó otro Vite del usuario en 5173; configuración de pruebas usa --bypass-lock solo
para lanzar su servidor separado en 5189, sin detener el servidor del usuario.
T103 sigue pendiente de evaluación humana; no se modifica el checklist del Slice 1.

## Ajuste de verificación directa en modo prueba — 11 de diciembre de 2026

Tras el registro, la misma pantalla muestra **Verificar correo ahora (Modo Prueba)** cuando
la respuesta incluye verificationToken. El botón consume el token por POST /auth/verify-email,
lo elimina de memoria al confirmar y muestra que la cuenta puede ingresar. La pantalla de
verificación mantiene el mismo nombre de botón. No consume tokens por montar la vista.

Un login con contraseña válida distingue EMAIL_NOT_VERIFIED de ACCOUNT_DISABLED. En
MAIL_MODE=test y APP_ENV development/test emite un token nuevo mediante el caso de uso normal
de reenvío (D1, hash, caducidad 24 h, un uso, límites de abuso e invalidación del anterior), y lo
incluye en error.verificationToken. La UI ofrece el mismo botón sin buscar tokens manualmente
en D1 ni guardarlos en URL/localStorage/sessionStorage. Luego se ingresa con el formulario de
login. Cambiar el correo o enviar otro login retira el atajo anterior. La respuesta pendiente
es 403 no-store y no crea cookie de sesión. Credenciales inválidas y cuentas suspendidas no
reciben tokens. Resend conserva el enlace de reenvío y nunca devuelve tokens en JSON; las
configuraciones staging/producción siguen rechazando MAIL_MODE=test.

Verificación efectiva:
- `npm run typecheck`: todos los proyectos pasan tsc --noEmit.
- `npm test`: 144 pruebas API y 67 web, **211 aprobadas**.
- `npm run test:e2e -- e2e/dev-shortcuts.spec.ts`: **4 aprobados**, dos recorridos en
  escritorio/móvil: registro-verificación-recuperación/JFIF y login pendiente tras perder
  la memoria del registro. No se atribuye esta ejecución focalizada a toda la suite E2E.
- OpenAPI de Slice 1 validado con openapi-spec-validator; git diff --check sin errores.

No se editó ninguna migración ni se alteraron los checkboxes de evaluación humana pendiente.
