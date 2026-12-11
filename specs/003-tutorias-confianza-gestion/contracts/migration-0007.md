# Contrato de migración 0007_slice3_tutoring_trust_admin.sql

Diseño normativo para implementación, no migración ejecutable ni aplicada. Destino futuro apps/api/migrations/0007_slice3_tutoring_trust_admin.sql. Las columnas exactas están en [data-model.md](../data-model.md#campos-canónicos-de-0007); no crear tablas de negocio ni reconstruir historia.

## Preflight y compatibilidad

- Aplicar 0001–0006 antes; comprobar hash/contenido intacto. Backup de desarrollo antes de modificar datos reales, sin automatizar borrado.
- Detectar bloques activos solapados por tutor (incluye publicaciones distintas); más de dos reprogramaciones ACCEPTED o autor/intervalo/resolución incoherentes; más de cinco evidencias por incidencia o un media_id en varios casos; links de dueño/contexto inválidos; casos resueltos sin resolución; versiones de tutoría ya incoherentes.
- Ante ambigüedad, abortar lote mediante constraint verificable y reportar IDs administrativamente sin archivos/secretos. No fusionar horarios, borrar reportes, repartir evidencia ni falsificar escuela/modo de correo para que pase.
- Columnas snapshot nullable identifican legado. Derivar reschedule_count solo de ACCEPTED existentes si inequívocos; no inventar agreement_version o availability_id a partir de prosa. Nuevas operaciones exigen datos completos; legados conservan consulta/historial y gates existentes.
- media_objects ya admite INCIDENT y PRIVATE. No cambiar SQL RECEIVED a CONFIRMED, refund SQL CONFIRMED a REFUNDED ni ampliar CHECK de estados existentes por renombrado.

## Orden de operaciones previsto

1. Preflight y comprobaciones iniciales en el mismo lote atómico que el cambio, sin BEGIN manual.
2. ALTER con columnas de modelo, FK y CHECK de valores. Índices de columnas e índices únicos parciales.
3. Backfill determinista: updated_at desde created_at donde exista, count de reprogramaciones válidas; campos sin origen verificable quedan NULL/REPORTER_ONLY/LEGACY_UNKNOWN como se especifica. No UPDATE de versiones inmutables.
4. Nuevos triggers de autor/identidad/CAS, intervalos, límites, evidencia/privacidad, resolución, guards S3 y outbox.
5. Verificar FK/quick_check/conteos/identidades; rollback si hay fallo. Las migraciones previas no se editan.

## Índices adicionales

| Tabla | Índice / propósito |
| --- | --- |
| tutoring_offers | school_id,course,listing_id para consulta; tutor_id existente se conserva |
| tutoring_availability | tutor_id,starts_at,ends_at WHERE active=1; apoyo a triggers de overlap |
| tutoring_reservations | availability_id,status; agreement_id UNIQUE existente; índices tutor/estudiante existentes |
| tutoring_reschedules | UNIQUE reservation_id WHERE status=PROPOSED; reservation_id,created_at,id para historia |
| trust_incident_evidence | UNIQUE media_id y orden incident_id,created_at,media_id |
| trust_incidents | target_agreement_id,status,created_at,id; cola status,created_at,id |
| trust_incident_resolutions | UNIQUE operation_id WHERE no NULL; incident_id,created_at,id existente |
| notifications_notifications | user_id,created_at DESC,id DESC; unread parcial user_id,created_at,id WHERE read_at IS NULL |
| notifications_email_tasks | due existente status,next_attempt_at,lease_until; lease_token cuando no NULL |
| administration_idempotency_keys | operation,created_at para seguimiento, sin duplicar PK existente |
| administration_moderation_actions | UNIQUE operation_id WHERE no NULL |
| administration_audit_entries | action,created_at,id para búsqueda; actor/entity existentes |

No duplicar triggers de invalidación de catalog_cache_state de 0002 para categories/accounts/reviews. Solo añadir especialización tutoría cuando sus datos públicos cambien.

## Triggers/guardas por responsabilidad

- **tutoring**: disponibilidad activa no superpuesta INSERT/UPDATE; nuevas reservas ligadas a ACCEPTED/snapshot/partes; conservación de identidad y duración; límites2 y timestamp de propuesta; decisión solo contraparte; no destruir horario al proponer. El trigger de overlap confirmado y gate de pago de 0001 permanecen como defensa final.
- **acceso**: updated_by tutor, modalidad coherente; lectura es permiso de aplicación/backend, no un CHECK que publique contenido. Cifrado antes de persistir; no devolverlo en PUT.
- **trust**: nuevas reviews válidas e inmutables; estado de acuerdo elegible para incidencia; scope aceptado solo caso nuevo de acuerdo; evidencia owner/reporter/contexto/private/tamaño/tipo + conteo<5 dentro del lote; no borrar o mover links/resoluciones. Resolución nueva requiere MFA/assignación guard y estado IN_REVIEW; se cambia RESOLVED en el mismo batch.
- **notifications**: avisos deduplicados, read_at monotónico; tareas nuevas con delivery_mode, lease_token al adquirir, resultado solo por token actual. JSON cifrado se valida por adaptador, no se descifra en trigger.
- **administration/S3**: claves S3.* requieren actor_session_id/auth_version/guard_json; trigger de inserción consulta cuenta verificada/habilitada, sesión no revocada, rol exacto y MFA según acción, locks/contexto de negocio. Operación S3 reservada por servidor, no campo libre del body. Acción denegada aborta lote; auditoría de denegación se escribe separadamente sin fingir mutación exitosa.
- **catalog/users**: cambios por fragmentos de propietario; motivos y audit en batch. No borrar categorías usadas; suspensión enabled=0 + auth_version+1 + revocación. No permitir editor de audit ni de credenciales desde moderación.

## Coordinación que NO puede hacerse con un trigger ciego

CONFIRM_PAYMENT del Slice2 escribe pago RECEIVED+eventos y luego el participante tutoring intenta confirmar mediante UPDATE...WHERE elegible AND NOT EXISTS overlap. Si el predicado falla por un conflicto normal, deja reserva sin confirmar y escribe resultado/aviso, sin RAISE que revierta dinero. Un trigger no debe convertir este resultado previsto en excepción. La serialización de batch protege el predicado y el UPDATE; las guardas de las otras operaciones sí deben abortar al fallar CAS/autor. No confiar en rowCount=0 para deshacer otros cambios.

## Evidencia de implementación futura

Pruebas D1 desde limpio y desde 0001–0006 con historia: conservar IDs/conteos originales, versiones/aceptaciones, pagos recibidos, refunds y audit; preflight inválido revierte incluso ALTER. foreign_key_check sin filas y quick_check=ok. Ensayos concurrentes contra D1 Workers, no solo mocks SQLite Node. Ejecutar db:migrate --local, nunca --remote sin un trabajo autorizado aparte.
