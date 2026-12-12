# Ejecución y validación — Slice 3

Las rutas S3, la migración 0007 y SheetJS están implementadas; 0007 se aplicó en D1 local. La SPA cubre US1–US8. Los resultados efectivos están en [validation.md](validation.md). Contratos: [HTTP](contracts/api.md), [modelo](data-model.md), [migración](contracts/migration-0007.md), [UI](contracts/frontend.md), [eventos](contracts/events.md).

## Prerrequisitos y ejecución local

Node24/npm y monorepo existente. Mantener .dev.vars ignorado, sin imprimir secretos. Preparación desde raíz durante implementación:

```powershell
npm ci
npm exec --workspace apps/api -- tsx scripts/setup-local.ts
npm run build
npm run db:migrate --workspace apps/api
```

El script no reemplaza claves existentes. db:migrate aplica las migraciones faltantes, incluida 0007; nunca ejecutar este contrato Markdown como SQL ni editar 0001–0006. Migración exclusivamente local; preflight ambiguo detiene el proceso sin borrar historia.

Abrir terminales separadas con npm run dev:api y npm run dev:web, http://localhost:5173. E2E usa5189/8789 y .wrangler/e2e, no detener servidores del usuario. MAIL_MODE=test/APP_ENV=development simula despacho en memoria y persiste resultado TEST en D1, sin cuenta Resend ni entrega real. Staging/production mantienen configuración real obligatoria. SheetJS CE 0.20.3 está fijado al tarball oficial con integridad en el lockfile y se instala con npm ci.

## Recorrido de aceptación funcional

Usar perfiles de navegador separados para tutor/estudiante y ADMIN con MFA; dos pestañas del mismo perfil comparten cookie.

1. Tutor crea publicación de servicio TUTORING, especializa curso/escuela/tema/duración/modalidades y publica dos bloques adyacentes. Intentar overlap de bloques del mismo tutor devuelve409. Visitante consulta oferta/intervalos libres sin nombres de reservantes.
2. Estudiante solicita horario/modalidad; tutor acepta continuar. Ambos revisan la misma versión con tutoringTerms y aceptan explícitamente. Antes no existe reserva confirmada ni datos de acceso.
3. Crear reserva del acuerdo ACCEPTED: PENDING_PAYMENT. Tutor puede guardar acceso pero GET no lo revela. Estudiante reporta pago privado mediante S2, tutor confirma dinero. Reserva se confirma solo si sigue disponible; entonces las partes consultan acceso, nunca ADMIN por rol.
4. Repetir con otro estudiante/otra oferta del mismo tutor y confirmaciones concurrentes superpuestas: máximo una CONFIRMED, ambos pagos RECEIVED/CONFIRMED preservados; conflicto visible y sin segundo cobro.
5. Proponer reprogramación exactamente12h antes del inicio vigente: elegible; a11h59m59s: rechazo. La contraparte decide, horario original permanece hasta aceptación válida. Completar dos cambios aceptados, tercero rechazado; propuestas rechazadas/reintentos no consumen cupo. No se aceptan cambios económicos por esta vía.
6. Informar cumplimiento, confirmar recepción y completar acuerdo por S2. Cada parte valora una vez (1..5+comentario); tercero/duplicado/acuerdo no completado rechaza. Perfil/catálogo reflejan cantidad/promedio y filtro coherentes.
7. Abrir incidencia de acuerdo ACCEPTED/CANCELLED/COMPLETED, adjuntar hasta cinco archivos permitidos de5MB. Partes del mismo acuerdo ven evidencia nueva; tercero/otrocaso/ADMIN sin asignación no. Caso legado REPORTER_ONLY no se expone retroactivamente.
8. ADMIN toma revisión con motivo/MFA, obtiene grant y resuelve motivadamente. Revocar grant impide siguiente descarga. Ninguna resolución cambia pago, aceptación, recepción ni refund. Enlace de sesión no se entrega al ADMIN por revisar evidencia.
9. Ver campana/centro, filtrar, marcar leído y todo hasta cutoff; otro usuario no puede hacerlo. Detener proveedor real/simular fallo mantiene negocio/aviso y tarea pendiente/fallida. TEST completa simulación sin red; dos dispatchers no terminan lease ajeno.
10. ADMIN modera oferta/cuenta con motivo y mantiene historia; categoría usada se desactiva, no borra. Sesión previa de suspendido no actúa; rehabilitado necesita login nuevo.
11. Dashboard y Excel: filtros/corte, cantidades y montos separados coinciden; cambio de datos antes de descargar devuelve REPORT_CHANGED. Abrir XLSX con lector independiente, texto que empieza con = se conserva string y no fórmula. Sin destinos, pruebas o enlaces privados.

## Matriz de pruebas obligatorias

| Área | Casos / evidencia exigida |
| --- | --- |
| Dominio puro | Intervalos/adyacencia, snapshot aceptado, gates pago/reserva, count2/43200, contraparte, review única, límites5/5MB, roles y transiciones |
| Integración D1/R2 | Carreras interoferta, pago preservado, reschedule vs cancel/otroreschedule, metadata/contextos, quinta/sexta evidencia concurrentes, lease competitivo, middleware/CSRF/admin revocado |
| Atomicidad | Fallo intermedio revierte negocio/audit/evento/aviso/tarea/key; conflicto normal de reserva NO revierte pago; R2 fallido no link, D1 fallido no archivo público |
| Privacidad | Evidencia ajena/legada/ADMIN sin grant404, permisos retirados, sesión no pagada/horario conflictivo sin acceso, sin datos privados en correo/cache/export |
| Outbox | TEST con y sin sink explícito, auth expirado vs negocio sin expiresAt, modos legado, claim due/lease_token, retry dentro/fuera ventana sin duplicación prometida |
| OpenAPI | Todas las parejas método/ruta, esquemas estrictos/errores/headers, extensiones tutoringSelection/Terms en S2 actualizadas, sin actor libre |
| XLSX | Fixture runtime Workers, ZIP/OOXML+relaciones/hojas, openpyxl independiente, celdas/tipos/totales/filtros, no fórmulas/macros/links, topes y no truncado |
| UI/E2E | Dos cuentas +ADMIN/MFA,360px/teclado, drafts409/401, blobs revocados, bellread-all, descarga privada, carrera inicial session/login preservada |
| Legado/migración | Limpio y0001–0006 con historia; preflight invalido aborta ALTER, IDs/conteos/FK/quick_check y RECEIVED/triggers previos intactos |

## Comandos de cierre al implementar

```powershell
npm run typecheck
npm run test:unit
npm run test:integration
npm run test:contracts
npm test
npm run build
npm run test:e2e
npm exec --workspace apps/api -- wrangler d1 execute DB --local --command 'PRAGMA foreign_key_check; PRAGMA quick_check;'
```

Los tests nuevos se incorporaron a scripts existentes sin passWithNoTests, sin omitir regresión S1/S2. tsc --noEmit cubre API,web app/config/tests,contratos/tooling; Vitebuild no lo sustituye. build API es dry-run, no despliegue.

Validación XLSX independiente se ejecuta sobre fixture exportado por Worker local, con openpyxl como herramienta de prueba fuera del runtime; verificar contenido y ausencia de fórmulas, no solo prefijo PK. E2E descarga el archivo en test-results y ejecuta `python scripts/verify-xlsx.py <archivo.xlsx>`. Instalar antes `python -m pip install openpyxl==3.1.5` y Chromium con `npm exec playwright -- install chromium`.

## Validación documental de este plan

Se inspeccionaron spec/constitución, migraciones0001–0006, guardas/UoW, caché y despachador reales. [research.md](research.md) documenta decisiones, fuentes y alternativas. Verificación documental ejecutada: OpenAPI 3.1 formalmente válido con openapi-spec-validator, 48 operationId únicos, 64 esquemas y 585 referencias internas resueltas. Rutas/parametros, Origin/CSRF/idempotencia de mutaciones, cabeceras no-store, enlaces locales y ausencia de marcadores: correctos. git diff --check sin errores. Ese resultado describe la fase del plan. La implementación y sus verificaciones posteriores se registran en validation.md.

T103 humano de Slice1, T120 humano de Slice2 y SC-009/010 de este Slice requieren participantes reales. No se sustituyen por E2E. Metas de capacidad/costo/disponibilidad del PDF siguen sin medición de producción; no se despliega ni contrata nada en este comando.


## Estado implementado

La base API, migración 0007 local y las 48 operaciones US1–US8 están implementadas. Los contratos TS/Zod se exportan por `@unimarket/contracts/slice3` y por módulo. La UI cubre US1–US8 con sesiones reales y CSRF/Idempotency-Key. Playwright usa D1/R2 y API reales en persistencia aislada.

`npm run typecheck`, `npm test` y `npm run build` verifican el monorepo. `npm run db:migrate --workspace apps/api` actúa solo en D1 local; no editar migraciones ya aplicadas ni usar --remote para reproducir esta validación. Véase [evidencia y respaldo](validation.md).

Exportación: consultar `/api/v1/admin/dashboard?from=...&to=...`, tomar fingerprint del tipo y descargar `/api/v1/admin/reports/{kind}/export.xlsx` con los mismos filtros y fingerprint. Un cambio relevante requiere refrescar el preview (409 REPORT_CHANGED); no se entrega un archivo recortado ante exceso de presupuesto. La UI permite estos pasos en `/administracion?tab=reports`, con descarga autenticada y refresh explícito ante 409. El centro está en `/notificaciones`; las consultas privadas no se precargan para roles sin permiso.

## Rutas de la SPA

- `/tutorias` y `/tutorias/ofertas/:listingId`: catálogo académico y disponibilidad libre.
- `/mis-tutorias`: crear publicación de servicio y especializarla, gestionar bloques (America/Lima).
- `/acuerdos/:id`: condiciones y reserva del acuerdo aceptado; reseña tras completarlo.
- `/tutorias/reservas` y `/tutorias/reservas/:id`: agenda, decisiones de reprogramación y acceso condicionado.
- `/incidentes/nuevo`, `/incidentes` y `/incidentes/:id`: reportes y evidencias autenticadas.
- `/notificaciones`: bandeja propia, filtro y marcado individual/masivo hasta corte visible.
- `/administracion`: pestañas listings/users/incidents/categories/audit/reports/mail mediante `?tab=`; requiere ADMIN/MFA.

Los borradores viven en memoria y se limpian al cambiar de cuenta; un conflicto no reenvía automáticamente una decisión. Las fechas de tutoría usan America/Lima; los filtros de reportes identifican UTC. En E2E, cada caso limpia solo users_rate_limits en su D1 aislado para no heredar bloqueos de otros casos; el límite funciona dentro de cada recorrido. No se envía correo real.
