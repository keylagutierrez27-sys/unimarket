# Guía de implementación y validación — Slice 2

El backend M04/M05 está implementado: 31 operaciones HTTP y migración 0006 aplicada
en D1 local. Las vistas React de US1–US7 están implementadas y los recorridos E2E
usan dos sesiones independientes y D1/R2 locales aislados. Los resultados se registran
en [validation.md](validation.md). Modelo y contratos: [datos](data-model.md), [HTTP](contracts/api.md),
[OpenAPI](contracts/openapi.json), [UI](contracts/frontend.md), [migración](contracts/migration-0006.md).

## Preparación

Node24 y npm, sin cuenta Cloudflare para pruebas locales. Desde raíz:

```powershell
npm ci
npm exec --workspace apps/api -- tsx scripts/setup-local.ts
npm run build
npm run db:migrate --workspace apps/api
```

Generar claves solo si `.dev.vars` no existe; el script no reemplaza claves existentes.
`db:migrate` aplica 0006 después de 0001–0005; en este workspace ya está aplicada.
El preflight rechaza historia financiera ambigua y conserva datos e identificadores. Nunca editar0002
para incorporar cambios M04/M05. No ejecutar el contrato documental como si fuera SQL.

Abrir terminales independientes con `npm run dev:api` y `npm run dev:web`;
`http://localhost:5173`. DB/MEDIA locales, sin bindings remotos ni producción. Reutilizar
MAIL_MODE=test del Slice1 para activar cuentas sintéticas con el botón de prueba; no se
añade bypass a aceptaciones, permisos financieros o MFA. No se imprimen claves/tokens.

Crear dos cuentas STUDENT verificadas/habilitadas y una oferta disponible del vendedor.
Para negativas, tercera cuenta y ADMIN con MFA. Para lectura ADMIN preparar desde fixture
un incidente del acuerdo y asignación justificada activa; el rol solo debe fallar. No
implementar una ruta que permita al usuario autovincularse.

## Escenarios reproducibles y evidencia

| Caso                  | Actor, datos y acción                                                        | Resultado verificable                                                                                 |
| --------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Solicitud             | Buyer solicita oferta disponible ajena, seller resuelve CONTINUE             | Una solicitud, resolución/aviso; ni aceptación ni pago ni reserva automáticos                         |
| Rechazos              | Propia/pausada/restringida, tercero resuelve o same key/payload distinto     | Denegación/conflicto sin otra solicitud/evento                                                        |
| Condiciones           | Buyer o seller crea v1; ambos aceptan por separado                           | Primera aceptación pendiente; segunda misma vigente ACCEPTED; historia inmutable                      |
| Versionado            | Crear v2 con una aceptación de v1; intentar aceptar v1                       | No combinar consentimientos;409 para antigua; pago/QR bloqueados                                      |
| Pago privado          | Buyer de ACCEPTED consulta medio/QR y sube JPEG/JFIF/PNG/WebP/PDF válido     | Instrucciones propias de ese seller, uploadPRIVATE, reporteREPORTED; sin transferencia                |
| Observar/aclarar      | Seller observa motivo; buyer aporta revisión N+1                             | OBSERVED→REPORTED; conserva reportes/archivos previos; revisión vieja no se confirma                  |
| Confirmar dinero      | Seller revisa su cuenta y confirma la revisión vigente                       | Pago CONFIRMED, entrega sigue PENDING; buyer/ADMIN no confirman por seller                            |
| Entrega/cierre        | Seller informa cumplimiento, buyer confirma recepción, participante completa | Solo COMPLETED con acuerdo aceptado+pago confirmado+recepción; cada condición ausente bloquea         |
| Unilateral            | Buyer o seller cancela motivado sin CONFIRMED ni entrega informada           | CANCELLED con historia; REPORTED/OBSERVED no se borran, no implica devolución                         |
| Bloqueo unilateral    | PagoCONFIRMED o entregaFULFILLMENT_REPORTED                                  | 409 y ningún cambio parcial; ofrecer propuesta MUTUAL                                                 |
| Mutua                 | Participante propone, otro acepta mismo snapshot                             | CANCELLED incluso con pago confirmado; no borrar pago/entrega; proponente no consiente por ambos      |
| Reembolso             | Seller reporta total con evidencia tras CANCELLED, buyer confirma            | Refund REFUNDED, acuerdoCANCELLED y pago original intacto                                             |
| Reembolso de REPORTED | Cancelar con reporte vigente, seller devuelve y buyer confirma               | Refund REFUNDED manteniendo pagoREPORTED; no exige confirmar dinero original                          |
| Snapshot              | Medio cambia mientras buyer prepara reporte o tras registrar                 | 409 ante detailsVersion vieja; historia posterior conserva instrucciones usadas, sin copiarlas a logs |
| Comprobante           | Tercero, ADMIN sinMFA/sin vínculo/revocado y conocedor de id/url             | 401/404 según contexto, sin bytes. ADMIN vinculado+MFA lee proof; QR permanece denegado               |
| Archivo               | 0 bytes, 5000000 válido,5000001, firma falsa, PDF truncado/cifrado oQRpdf    | Solo contenido/tamaño autorizado; R2 nunca público, PDF attachment/no-store                           |
| Fallos                | R2 put, D1 trasput, sentencia intermedia, notificación/correo                | Sin éxito ficticio o fichero público; rollback de mutaciones/avisos; hecho confirmado no se pierde    |

Guardar evidencia por caso: ids sintéticos de actores/recursos, estado/versiones iniciales,
acción, estadoHTTP, resultado y número de eventos/avisos. No guardar destino completo,
token, cookie, objectKey o bytes de comprobante en informe compartido.

## Pruebas de concurrencia obligatorias

1. Nueva versión vs última aceptación: nunca ACCEPTED con versiones distintas.
2. Dos primeras versiones desde la misma solicitud: como máximo un acuerdo completo.
3. Cancelación unilateral vs confirmación dinero o cumplimiento: nunca cancelación inválida
   junto al hecho incompatible; ganador legítimo,409 al otro y sin cambios parciales.
4. Anulación MUTUAL aceptada con snapshot obsoleto:409 y acuerdo intacto.
5. Confirmar vs observar/clarificar reporte: una transición vigente; no sobrescribir confirmación.
6. Doble completar y doble confirmar reembolso con claves iguales/distintas: un hecho y un aviso.
7. Mismo idempotencyKey/content tras pérdida de respuesta: recurso original reautorizado;
   contenido distinto409; no repetir ni devolver instrucción privada obsoleta.
8. Revocar acceso ADMIN antes de siguiente descarga: esta se deniega sin cache previo.

Ejecutar con Vitest en Workers/D1, no solo mocks/SQLite de Node. Verificar dentro del
batch las guardas que abortan: un UPDATE cero-filas no demuestra rollback.

## Comandos de cierre durante implementación

```powershell
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:contracts
npm test
npm run build
npm exec playwright -- install chromium
npm run test:e2e
```

typecheck incluye `tsc --noEmit` API/web app/config/tests/contratos/tooling; build no lo
sustituye. Build de API usa Wrangler dry-run, no desplegar por este comando.
Los tests nuevos están incorporados a los scripts existentes, sin passWithNoTests ni
omitir regresiones Slice1. E2E usa Workers/R2/D1 locales aislados y dos contextos de sesión;
conservar servidor Vite del usuario en5173 y usar configuración de pruebas separada.

Para0006: base limpia y base con historia previa, foreign_key_check sin filas, quick_check=ok,
PK/FK/ids/conteos anteriores conservados y todas las restricciones anteriores de tutorías
vigentes. No se habilitan M03 ni reservas por pagar desde este slice.

## Validación humana y producción

SC006/007 requieren 10 participantes reales, tareas/tiempos/dificultades y reconocimiento
de estados, móvil360px/teclado. No se sustituyen por tests automáticos ni se inventan
resultados. T103 del Slice1 sigue pendiente. Las nuevas políticas operativas de este
usuario sí están aprobadas para el diseño; retención/borrado, selección de correos,
capacidad/costos y despliegue no se automatizan sin su definición/medición.

## Evidencia de la planificación

- Inspección de migraciones0001–0005, puertos/código de sesión/medios y dependencias actuales.
- Políticas nuevas reconciliadas en spec;36FR y19RF, sin bloqueos antiguos de cancelación/reembolso.
- Diseño de31 operacionesHTTP/37 esquemas y estrategia de migración aditiva0006.
- Verificación ejecutada el 2026-12-06: OpenAPI3.1 formalmente válido (openapi-spec-validator),
  31 operationId únicos,37 esquemas y341 referencias internas resueltas; rutas/params,
  autenticación, CSRF y cabeceras mutantes comprobados. Enlaces locales y bloques de
  documentación válidos;36FR,19RF y checklist16/16. git diff --check sin errores.
- No se modifica TypeScript ni SQL operativo: no se ejecutaron tsc, suites M04/M05 o D1
  inexistentes por este diseño. Las cinco migraciones actuales permanecen intactas.
  No existe .specify/extensions.yml: sin hooks de planificación registrados.

## Recorrido local de Slice 2

1. Entra con el vendedor, publica una oferta y configura `/medios-de-cobro`.
2. En otro perfil de navegador entra como comprador; desde el detalle pulsa
   **Solicitar acuerdo** y confirma el envío. No uses dos pestañas del mismo perfil
   para representar cuentas distintas, pues comparten la cookie de sesión.
3. El vendedor abre `/operaciones?role=seller`, acepta continuar y define la primera
   versión. Ambos abren el acuerdo y aceptan la misma versión explícitamente.
4. El comprador consulta instrucciones/QR, paga externamente y reporta comprobante.
   El vendedor puede observar; el comprador aclara con una nueva prueba privada.
5. El vendedor confirma dinero recibido e informa cumplimiento; el comprador confirma
   recepción y cualquiera completa la operación cuando es elegible.
6. Para cancelaciones usa motivo; si corresponde, propone anulación mutua. Tras cancelar
   con pago reportado/confirmado, el vendedor registra devolución externa total y el
   comprador confirma recepción. Pago y reembolso conservan sus indicadores separados.

En `/acuerdos/:id/versiones` se comparan condiciones; `/operaciones` filtra solicitudes
y acuerdos por comprador/vendedor, estado y página. Un conflicto conserva borradores:
recarga explícitamente, revisa las condiciones y vuelve a enviar solo si procede.
Los archivos privados se obtienen con sesión y URL Blob temporal; cerrar o salir libera
la URL. PDF se ofrece para descargar, nunca se trata como imagen.
