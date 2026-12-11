# Contrato frontend — Slice 3

React/TypeScript/Vite/Tailwind v4/react-router-dom existentes, español y mismo origen. Reusar SessionProvider, guardas de hidratación/rol, safeReturnTo, useOperation, usePrivateQuery, useDraft, EvidenceUploader/PrivateEvidence y descarga Blob; generalizar por propósito sin importar infraestructura de API. La carrera de respuesta de sesión anterior al login corregida en S2 conserva su regresión.

## Rutas y navegación

| Ruta | Vista / permiso |
| --- | --- |
| /tutorias | Ofertas académicas públicas con curso/escuela, modalidades y disponibilidad libre |
| /tutorias/ofertas/:listingId | Detalle público especializado; solicitar exige estudiante distinto y sesión elegible |
| /mis-tutorias | Tutor: completar especialización de publicaciones propias y gestionar bloques |
| /tutorias/reservas | Bandeja privada como tutor/estudiante, estado/fecha/página en query string |
| /tutorias/reservas/:id | Horario, acuerdo/pago/reserva separados, confirmación/reintento, reprogramaciones y acceso privado |
| /oferentes/:id | Reputación/cantidad/historial público, sin datos del acuerdo |
| /incidentes | Casos propios y nuevos casos de acuerdos de los que es parte, filtros/estado |
| /incidentes/nuevo | Reportar target permitido, motivo y hasta cinco pruebas |
| /incidentes/:id | Seguimiento/resoluciones y adjuntos solo autorizados |
| /notificaciones | Leídas/no leídas, contador, leído individual/masivo y detalle interno |
| /administracion | ADMIN/MFA: tabs moderación publicaciones/cuentas, categorías, incidentes, auditoría, reportes y correo operativo |
| /administracion/incidentes/:id | Toma de revisión/asignación motivada y resolución; evidencia solo con grant activo |

Ampliar allowlist returnTo solo con estas familias internas. No usar links externos suministrados en avisos. Menú oculta ADMIN al estudiante pero el backend sigue siendo autoridad; ADMIN sin MFA no ve datos privilegiados por hidratación previa.

## US1–US3: tutorías

- TutoringOfferEditor especializa listing existente, sin publicar otro listing. Selecciona escuela/curso/tema/duración y modalidades compatibles; indica si falta completar legado. Publicación genérica TUTORING sin snapshot no se convierte en reserva implícita.
- AvailabilityEditor lista bloques en America/Lima (zona identificada), permite agregar/editar/desactivar, y conserva borrador ante overlap/CAS409. Indica reservas que impiden retirar cobertura sin revelar datos de otros estudiantes. No calendarios recurrentes ni bloqueo temporal exclusivo inventados.
- RequestSlotDialog elige intervalo/modalidad/curso; informa que solicitar no reserva. Extiende RequestDialog con tutoringSelection y VersionEditor/Comparison con tutoringTerms completos. Versión aceptada incluye intervalo/duración; consentimiento por texto incompleto no habilita una reserva nueva.
- AgreementPage de tutoría aceptada ofrece crear reserva una vez; cuerpo solo agreementId+expectedAgreementVersion. El backend deriva horario. Mostrar CTA «Crear reserva del acuerdo» y estado posterior, no «Pagar para bloquear».
- ReservationPage muestra acuerdo, pago, reserva y cumplimiento separados, resultado de confirmación y explicación si pago recibido no obtuvo horario. «Reintentar confirmación» no hace nuevo reporte/transferencia. Para cancelación dirige al flujo del acuerdo existente, no inventa una cancelación unilateral con dinero confirmado.
- ReschedulePanel muestra contador aceptados N/2 y fecha límite derivada del servidor. Siempre requiere contraparte; propuesta con menos12h no se envía como si bastara aviso. Mientras pendiente se muestra horario vigente y propuesto, aceptación/rechazo explícitos, sin actualizar horario optimistamente. Rechazos/conflictos no consumen cuota. Fecha nueva futura y sin cambio económico.
- SessionAccessEditor tutor puede guardar sin revelar contenido en respuesta. «Ver acceso de la sesión» solo aparece por allowedActions y consulta el endpoint cuando los gates se cumplen, nunca precarga datos ocultos ni usa pago confirmado aislado. ADMIN no ve este contenido. URL HTTPS se abre como referencia externa con protección de nueva ventana; no iframe, reunión propia ni correo con enlace.

## US4–US5: confianza

- ReviewPanel en AgreementPage solo tras COMPLETED y elegibilidad: selector entero1..5 y comentario, envío idempotente y único por autor/acuerdo. Una resolución de incidencia, pago confirmado o reembolso no habilita el panel. Al guardar refresca reputación pública/catálogo; no cambia null/sin valoraciones a cero.
- IncidentForm soporta USER/LISTING/AGREEMENT. Agreement solo ACCEPTED/CANCELLED/COMPLETED; determina contexto/partes en servidor. Primero crea caso con motivo, después sube cada archivo a POST evidence y refleja vínculos realmente confirmados. Error parcial mantiene caso y archivos aceptados, sin afirmar que se guardaron todos.
- IncidentEvidenceUploader máximo cinco y 5MB por archivo, JPG/JFIF/PNG/WebP/PDF; usa accept correcto y validación frontend orientativa más inspección backend. Preview/descarga usa endpoint privado con Blob; revoca URLs al cerrar/logout/cambio de cuenta. No reutilizar financial-media de payments para adjuntar a trust.
- IncidentPage informa scope: nuevas incidencias de acuerdo visibles a ambas partes; casos user/listing y legados conservan confidencialidad. Rol/relación ajena404 neutral. Solo reporter añade antes de resolución. Resolución se muestra aparte de acuerdo/pago/reserva, sin botones administrativos para confirmar por participantes.
- AdminIncidentPage primero metadatos; «Tomar revisión» exige motivo y genera asignación auditada. Solo después carga pruebas. Asignar/revocar reviewer requiere motivo; revocación limpia Blob y la siguiente lectura deniega. Resolver exige motivo y muestra que no mueve dinero ni sustituye consentimientos.

## US6: campana y centro

NotificationBell en AppLayout para sesión elegible muestra unread-count y link a /notificaciones, con texto/aria-label (no solo color). Consultar al entrar, volver a foco y después de mutaciones relevantes; intervalo operativo 60s solo mientras pestaña visible, cancelar al logout. No WebSocket ni push/PWA obligatorio.

NotificationCenter conserva filtro/page, lista fecha/título/ruta allowlist, marca individual o todas hasta readBefore del conjunto visible. Reintento no marca avisos de otro usuario ni los que llegan después. Abrir vuelve a autorizar detalle. El usuario no necesita correo real para seguir eventos.

AdminMailPanel muestra modo TEST/RESEND/LEGACY_UNKNOWN, estado/intentos/código sanitizado sin payload ni tokens/destino completo. Retry motivado de FAILED; no reenvío de SENT ni simulación que aparezca como entrega real. No endpoint público que exponga sink de memoria.

## US7–US8: administración

Tabs acceden solo con ADMIN+MFA y refrescan al revocar sesión; no crear/elevar roles, cambiar contraseñas o sustituir actores desde panel de moderación.

- ModerationPanel lista publicaciones/cuentas, motivo obligatorio, confirmación del impacto y versión esperada; preservar borrador ante409 y nunca reintentar suspensión contra otra versión silenciosamente.
- CategoriesPanel create/edit/activate/deactivate; «Eliminar» explica desactivación lógica, preserva historia. No permitir cambio de tipo con publicaciones existentes.
- AuditPanel filtros actor/acción/período, orden estable y sin editar/borrar. Renderiza solo campos allowlist, no metadata_json crudo.
- ReportsPanel filtros período/categoría/facultad aplicable, definiciones y asOf, montos reportados/confirmados/reembolsados separados; preview retorna fingerprint por kind. Botón «Descargar Excel (.xlsx)» hace fetch autenticado, valida respuesta/MIME y descarga Blob con nombre seguro; revoca URL. 409REPORT_CHANGED solicita actualizar preview;422EXPORT_TOO_LARGE pide acotar filtros, sin CSV renombrado ni descarga parcial.

## Estados y accesibilidad

Todos los formularios mantienen carga/vacío/error/401/403/404/409/413/415/429, foco en error y retorno de diálogo. No JWT/CSRF, enlaces, evidencias, correos o borradores privados en localStorage/serviceworker. Reutilizar Idempotency-Key para mismo envío tras fallo de red; nueva clave al cambiar contenido/condiciones. Sin confirmaciones financieras o cambios de horario optimistas.

Etiquetas asociadas, estados aria-live, teclado completo, texto junto a color y layout360px. Las pruebas automáticas validan acciones y ancho, no sustituyen evaluación humana de SC-009/010 ni T103/T120 previos.
