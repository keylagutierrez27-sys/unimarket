# Registro de cambios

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
