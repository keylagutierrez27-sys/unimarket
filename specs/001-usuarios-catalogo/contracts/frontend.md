# Contrato frontend — Slice 1

React + TypeScript + Vite + Tailwind CSS; BrowserRouter de `react-router-dom` en modo SPA.
Comunicación de mismo origen mediante fetch `/api/v1`, `credentials: same-origin`.
Los DTO y errores se verifican contra openapi.json, sin importar entidades del backend.

## Rutas y acceso

| Ruta SPA                      | Vista                  | Acceso / comportamiento                                                       |
| ----------------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| /                             | Catálogo público       | búsqueda, filtros, paginación; no exige sesión                                |
| /publicaciones/:id            | Detalle de publicación | solo oferta pública disponible; 404 neutro si retirada                        |
| /oferentes/:id                | Perfil público         | nombre, escuela/facultad, foto, descripción, verificación y reputación        |
| /login                        | Login                  | correo/contraseña y paso TOTP si challenge ADMIN                              |
| /registro                     | Registro               | nombre visible, correo, contraseña; estado pendiente tras 202                 |
| /verificar                    | Verificación           | lee token del fragmento, lo retira y solicita confirmación explícita por POST |
| /recuperar                    | Solicitar recuperación | respuesta genérica tras solicitud, sin enumerar cuentas                       |
| /restablecer                  | Nueva contraseña       | token desde fragmento; muestra expirado/inválido o éxito                      |
| /perfil                       | Perfil propio          | sesión válida; nombre, escuela, descripción y foto 0–1                        |
| /mis-publicaciones            | Gestión propia         | todos sus estados, acciones según matriz de disponibilidad                    |
| /mis-publicaciones/nueva      | Crear oferta           | selector producto/servicio y campos de variante                               |
| /mis-publicaciones/:id/editar | Editar oferta          | propietario; conserva versión para detectar conflicto                         |
| *                             | No encontrado          | navegación accesible al catálogo                                              |

No hay rutas de checkout, chat, reservas, pagos o administración M08. Identificar ADMIN no
habilita un panel ni un enlace a operaciones aún inexistentes.

## Estado de sesión y seguridad

SessionProvider usa estado loading/anonymous/authenticated y rehidrata con GET auth/session.
El navegador conserva JWT en cookie HttpOnly; React no lo decodifica ni lo guarda en storage.
Contexto mantiene solo perfil privado, expiresAt y csrfToken en memoria. Logout espera
revocación confirmada, limpia contexto y caché privada y vuelve a una vista pública. Si falla
la red, informa que el cierre no se confirmó y permite reintentar; no afirma revocación.

Un 401 durante edición conserva borrador en memoria, informa expiración y dirige a login;
un 403 muestra restricción/permisos sin reintentar escrituras automáticamente. `returnTo`
solo admite rutas locales internas permitidas, nunca URL externa. No se persisten contraseñas,
tokens o borradores privados en localStorage. Cada petición privada insegura añade CSRF.

Tokens de correo se extraen del fragmento y retiran con replaceState antes de cualquier
petición o telemetría. Confirmación manual evita que una visita de previsualización los consuma.
No se renderiza HTML de publicaciones mediante dangerouslySetInnerHTML.

## Catálogo y filtros

Query string refleja q,type,categoryId,minPriceCents,maxPriceCents,modality,facultyId,
minRating,page; API recibe enteros de céntimos, UI presenta soles con dos decimales.
Parseo decimal exacto, sin usar floats para redondear entradas con más de dos decimales.
Se ofrecen borrar filtros y conteo de resultados. Cambiar filtro reinicia page a 1;
las solicitudes anteriores se cancelan o ignoran para evitar resultados fuera de orden.

Facultad se elige del directorio; no se infiere de texto. Precio por cotización muestra esa
leyenda, nunca S/0. Reputación vacía muestra “Sin valoraciones”, no estrellas cero. Un filtro
mínimo de reputación puede devolver vacío legítimamente en una plataforma nueva.
El detalle público no incorpora botones operativos de compra/reserva para este slice.

## Formularios e imágenes

Campos y enums según users.md/catalog.md. Producto exige conservación y 1–4 imágenes;
servicio modalidad y precio fijo/cotización, 0–4 imágenes. Vista previa permite ordenar
imágenes y usa uploads separados, con progreso y reintento por archivo. Validación cliente
JPG/PNG/WebP <=5 MB es informativa; backend revalida y autoriza. Una foto de perfil reemplaza
la anterior al guardar con versión vigente, nunca al mero seleccionar un archivo.

Primero subir objetos STAGED, luego guardar IDs y orden; un fallo no presenta publicación
como creada. 409 muestra conflicto con acción de recargar y conservar borrador en memoria,
sin sobrescribir automáticamente la versión vigente. No se ofrecen acciones de reactivación
para SOLD/UNAVAILABLE ni de vendido para servicios.

## Estados comunes y accesibilidad

Cada vista tiene carga, vacío, datos, error recuperable y acceso denegado según corresponda.
Inputs con label, instrucciones y errores asociados; foco en primer error, estados aria-live
para resultados, botones con texto comprensible y controles operables por teclado. Rejilla
adaptable y formularios utilizables a 360 px sin pérdida de acciones. Imágenes con texto
alternativo; ninguna condición se comunica solo mediante color.

Validación: seis historias en Playwright y evaluación SC-006/SC-007 con 10 participantes;
probar navegación directa y recarga SPA, lectura pública sin cookie, cierre efectivo,
reputación ausente y denegación de IDs ajenos. No se simula una función posterior como operativa.

## Estado de implementación

Vistas y recorridos US1–US6 implementados, consumiendo `/api/v1/catalog` y los contratos
users/catalog. Sesión y borradores privados en memoria; JWT solo en cookie HttpOnly.
Vitest valida estados, concurrencia de solicitudes, conflictos CAS y recuperación de
borradores tras 401. Playwright recorre API real D1/R2 en persistencia aislada.
La evaluación de SC-006/SC-007 con 10 participantes queda pendiente; ver validation.md.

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
