# Registro de cambios

## 2026-12-14 — Caché pública y repetición de carga

- Caché pública acotada por isolate (20 s), claves canónicas y Edge TTL 120 s; no se comparten promesas de I/O entre peticiones. Invalidación local y revisión D1 amortizada con propagación de hasta 20 s.
- Backoff D1 50/100/150 ms solo para bloqueo/sobrecarga explícita, diagnóstico 5xx sin datos sensibles y lecturas independientes de sesión en paralelo, manteniendo `no-store`.
- Perfil k6 90/10 con sesiones técnicas reutilizadas, calentamiento y medición separada de meseta. Diagnóstico de IPv4/IPv6 y parada inmediata ante Error 1027.
- Producción: 2000 VUs sostenidos durante dos minutos, p95 411,91 ms y 0 % fallos; 5000/10000 pendientes por cuota diaria de Workers Free (HTTP 429 / Error 1027). Se conservan todos los reportes, sin declarar acreditación completa.
- Validación: TypeScript, build y 266 pruebas Vitest en verde; despliegue `db2bf968-c44f-47c0-92f3-3e9f44c1a79b` (fuente `cc26808`). [Resultados verificables](docs/k6-results/README.md).

## 2026-12-14 — Compra directa y seguimiento de operaciones

- Revisión previa: productos y servicios compartían solicitud → primera versión → dos aceptaciones, y los formularios de versiones, pago, entrega y cancelación se mostraban juntos. Se separan los recorridos sin alterar el pago P2P externo ni la privacidad de comprobantes.
- **Productos con precio fijo:** el comprador confirma la solicitud con el precio publicado y las condiciones fijas visibles. El servidor conserva una instantánea inmutable. «Aceptar solicitud» del vendedor crea en una sola transacción D1 el acuerdo aceptado, su versión de registro, ambos consentimientos, entrega pendiente, pago sin reportar, auditoría y notificación. No hay editor de monto/condiciones/plazo ni clics adicionales para aceptar versiones.
- **Condiciones de compra directa:** entrega coordinada en un lugar seguro del campus UNSCH dentro de siete días desde la solicitud, pago externo P2P y confirmación manual del vendedor. Se muestran antes de confirmar y en el detalle de solicitud/acuerdo. Una solicitud vencida debe reenviarse. Si cambió el precio desde que se mostró al comprador, el servidor devuelve conflicto para que revise la publicación; el vendedor acepta el precio guardado en la solicitud.
- **Tutorías y servicios:** conservan propuestas versionadas y aceptación bilateral de la versión vigente. Una edición no hereda consentimientos anteriores. La API y un trigger D1 impiden nuevas versiones para productos, incluso si un cliente omite el control visual.
- **Seguimiento:** pestañas «Mis compras / Tutorías solicitadas» y «Mis ventas / Tutorías impartidas», tres etapas (Acuerdo o Propuesta/Acuerdo → Pago → Entrega), una acción principal por tarjeta y mensajes de espera según participante. Comprobantes, historial y resolución de problemas se consultan mediante desplegables; el reembolso se destaca únicamente cuando corresponde. La entrega de productos requiere pago confirmado tanto en aplicación como en D1. El cierre explícito conserva la actualización SOLD y la invalidación del catálogo.
- **Detalle y tarjetas:** insignias con iconos para categoría, tipo y conservación; precio y solicitud destacados; avatar real o iniciales del oferente, verificación institucional basada en el perfil público, reputación y consejos de entrega segura. No se publican cuentas bancarias, correos completos ni comprobantes.
- **Compatibilidad:** los acuerdos existentes conservan historial, estados y consentimientos pendientes; los productos anteriores tampoco admiten nuevas versiones. Las solicitudes de producto anteriores a la migración no tienen consentimiento sobre condiciones fijas y deben reenviarse desde la publicación; no se inventan ni rellenan retrospectivamente esos datos.
- **Persistencia y pruebas:** migración incremental `0014_direct_product_agreements.sql`, contratos con tipo de publicación y condiciones de compra, pruebas de instantáneas, idempotencia, rollback, flujo directo, tutorías negociables y cierre/caché, más recorridos de navegador para compradores y vendedores. Los fixtures de negociación ahora representan servicios; los productos se prueban en recorridos directos específicos.

Aplicar desde `apps/api`: `wrangler d1 migrations apply unimarket-prod --local --env=""` y `wrangler d1 migrations apply unimarket-prod --remote --env=""` antes de publicar el Worker. No se modifican las migraciones anteriores ni se eliminan versiones históricas.

## 2026-12-14 — Perfil y navegación institucional

- La foto de perfil admite JPG/JPEG, JFIF, PNG y WebP de hasta 5 MB. Los alias MIME `image/jpg`, `image/pjpeg` e `image/jfif` se normalizan a `image/jpeg`, conservando la inspección del contenido real. `/api/v1/me/media` admite tanto FormData como bytes con cabecera de imagen y `?purpose=PROFILE` (predeterminado) o `LISTING`.
- Guardar solo texto conserva el avatar y no sube archivos vacíos. «Quitar foto» actualiza la vista previa, señala que falta guardar y envía `avatarMediaId: null` al confirmar. El guardado retira el vínculo en D1, abandona el registro de medios y elimina los bytes del almacenamiento R2 o del fallback D1. La imagen retirada deja de estar accesible en endpoints públicos y privados.
- Las peticiones DELETE sin cuerpo no requieren Content-Type; los cuerpos no vacíos siguen sujetos a validación de tipo, sesión, origen y CSRF.
- Nueva tarjeta de foto con iniciales, vista previa circular, zona accesible de selección/arrastre, cambio directo y acción de papelera con confirmación visual.
- Navbar con iconos, estados activos institucionales y menú de cuenta con avatar/nombre. Mantiene las rutas existentes: Explorar, Tutorías, Notificaciones y + Publicar permanecen visibles; el menú reúne publicaciones, tutorías propias, operaciones, medios de cobro, incidentes, perfil, administración según rol y cierre de sesión. Admite teclado, Escape, cierre al navegar y clic fuera.
- Cobertura de regresión para retirada y conservación de avatar, archivos MIME alternativos por ambas formas de carga, DELETE vacío, arrastre de foto y navegación de cuenta. Los recorridos E2E usan el nuevo menú y comprueban persistencia del avatar y su eliminación tras guardar.

- Vitest limita la suite de API a dos procesos para evitar saturación al iniciar los Workers de integración en equipos locales y CI, conservando los tiempos de espera y las aserciones existentes.

### Actualización de base de datos

Antes de publicar el Worker, aplicar `apps/api/migrations/0013_profile_avatar_cleanup.sql` mediante `wrangler d1 migrations apply unimarket-prod --remote --env=""` desde `apps/api`. La excepción del trigger permite abandonar únicamente imágenes PROFILE después de que ningún perfil las referencie; no modifica los estados inmutables de comprobantes, evidencias ni imágenes de publicaciones.
