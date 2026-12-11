# Contrato frontend — Slice 2

React+TypeScript+Vite+Tailwind v4 existentes. Español, react-router-dom y cliente `/api/v1`
de mismo origen. Reutilizar SessionProvider/CSRF/borradores; JWT solo cookie HttpOnly.
Las vistas de US1–US7 están implementadas en apps/web. Evidencia de pruebas y alcance
en [validation.md](../validation.md).

## Navegación y acceso

| Ruta                    | Vista / comportamiento                                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| /publicaciones/:id      | Detalle público existente + “Solicitar acuerdo”. Invitado va a login con returnTo seguro; al volver se abre solicitud explícita, nunca envía por sí solo |
| /operaciones            | Bandeja tabs Solicitudes/Acuerdos y Comprador/Vendedor; estados/paginación en query string                                                               |
| /solicitudes/:id        | Oferta/participantes/fechas y resolución del propietario; primera versión tras CONTINUE, sin chat                                                        |
| /acuerdos/:id           | Seguimiento, versión vigente, consentimientos, pago, entrega, cancelación/devolución e historia                                                          |
| /acuerdos/:id/versiones | Historial y comparador de dos versiones, solo lectura de versiones previas                                                                               |
| /medios-de-cobro        | Gestión privada de Yape/Plin/Transferencia, titular/destino y un QR opcional por medio                                                                   |

Rutas privadas esperan rehidratación y se protegen igual que /perfil; ampliar safeReturnTo
con allowlist /operaciones,/solicitudes,/acuerdos,/medios-de-cobro sin abrir redirecciones
externas. Un 401 conserva borrador en memoria, solicita login y reautoriza al volver.

## Flujos y componentes

1. **RequestDialog** confirma oferta ajena disponible y envía solicitud una vez. Deshabilitar
   propia/restringida/retirada y mostrar motivo. Revalidar en servidor; no operación optimista.
2. **OperationsInbox** muestra solicitudes recibidas/enviadas y acuerdos como buyer/seller,
   sin datos bancarios. Rechazo/continuar visibles solo al propietario pendiente.
3. **VersionEditor** recibe monto en soles convertido exactamente a céntimos, condiciones
   y fecha/plazo explícito. v1 crea acuerdo completo; propuestas siguientes solo mientras
   PENDING_ACCEPTANCE. **VersionComparison** compara monto, texto y fecha en columnas que
   se apilan en360px, sin HTML del usuario. “Aceptar versión N” identifica condiciones y
   requiere acción explícita; proponer no implica aceptar. Mostrar quién aceptó y cuándo.
4. **PaymentMethodsPage** edita medio/titular/número o cuenta y QR propio privado. Una
   eliminación desactiva; no altera los snapshots históricos. No pide PIN/claves.
5. **PaymentReportForm** solo buyer de ACCEPTED: carga instrucciones y QR autorizado,
   monto/fecha/referencia opcional y comprobante obligatorio; estado REPORTED, no “pagado”.
   Antes de ACCEPTED no solicita/renderiza instrucciones ni QR ocultos en DOM.
6. **PaymentReviewPanel** solo receptor puede “Confirmar dinero recibido” o “Observar”
   con motivo. Buyer aclara únicamente OBSERVED con revisión nueva y archivo, conservando
   anteriores. Monto reportado, acordado y confirmado se distinguen; discrepancia visible.
7. **DeliveryPanel** seller informa cumplimiento; buyer confirma recepción después.
   Botón “Completar operación” aparece cuando las tres condiciones se cumplen; backend
   vuelve a comprobar. No se muestra valoración operativa aún inexistente.
8. **CancellationPanel** ofrece cancelación unilateral motivada cuando pago≠CONFIRMED y
   entregaPENDING. Si bloqueada, explica y ofrece propuesta de anulación mutua en estados
   permitidos; “Aceptar anulación” solo contraparte sobre misma propuesta y snapshot vigente.
9. **RefundPanel** solo tras CANCELLED y pago REPORTED/CONFIRMED. Seller informa devolución
   total con comprobante; buyer pulsa “Confirmar recepción del reembolso”. Mostrar REFUNDED
   en badge propio sin cambiar el badge de pago. No hay botón bancario o devolución automática.

## Estados, archivos y conflictos

- Tres indicadores independientes: acuerdo, pago y entrega. Cancelación y reembolso son
  secciones/badges separados. `allowedActions` del servidor guía controles y razones, nunca
  sustituye guards. ADMIN asignado no ve acciones de participante ni QR/destino.
- **EvidenceUploader** separado de ImageUploader: accept `.jpg,.jpeg,.jfif,.png,.webp,.pdf,
image/jpeg,image/pjpeg,image/png,image/webp,application/pdf`; muestra imágenes y archivo
  PDF como nombre generado/tamaño, progreso y reintento. No intenta renderizar PDF como img.
  QR reutiliza uploader de imágenes con límite1 y accept sin PDF, endpoint privado nuevo.
- **PrivateEvidence** usa fetch autenticado que retorna Blob (ampliar cliente JSON), sin
  URL R2 pública. Crear URL local, revocarla al cerrar vista/cambiar cuenta/logout; no
  guardar PDFs, destinos, tokens ni borradores privados en localStorage/service worker.
- Carga, lista vacía,403/404 neutral, error corregible,413/415,429 y409 con acciones claras.
  Ante409 conservar borrador, recargar explícitamente y revisar. Nunca actualizar versión
  y reenviar aceptación/confirmación de otra revisión automáticamente.
- Reutilizar Idempotency-Key por el mismo envío después de fallo de red. Al cambiar datos
  o consentir otra versión generar nueva clave. Bloquear doble clic mientras pendiente.
- Etiquetas asociadas, foco en error, estados aria-live, diálogo con foco controlado y
  retorno al disparador. Orden de lectura lógico, controles alcanzables por teclado,
  palabras además de color para estados y layout completo a360px.

## Validación prevista

Vitest: CTA público/propio/invitado, bandeja por participación, cambios de versión sin
consentimiento heredado, bloqueo de QR, representación PDF/JFIF, conflictos/doble envío y
refunded separado. Playwright con dos contextos reales: solicitud→condiciones→aceptación
bilateral→reporte→observación→aclaración→confirmación→cumplimiento→recepción→completar;
otra operación para cancelar/anular→devolución→recepción financiera y pruebas ADMIN.
No inventar resultados de participantes; SC006/007 requieren observación humana posterior.
