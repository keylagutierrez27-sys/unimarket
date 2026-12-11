# Reportes operativos y archivo Excel

Contrato del XLSX de exportOperationalXlsx; no generación ejecutada en planificación. Solo ADMIN+MFA, filtros y fingerprint de [api.md](api.md), proyecciones propietarias y corte de [data-model.md](../data-model.md). Fecha/instante se representa ISO UTC, moneda PEN/céntimos en columnas numéricas con etiqueta; no texto convertido a fórmula.

## Estructura

Cada archivo contiene Datos, Resumen y Criterios. kind=payments agrega Reembolsos. Sin macros, hipervínculos, objetos incrustados o hojas ocultas. Fila1 son cabeceras estables en español; filas restantes DTO allowlist. Criterios contiene kind, from inclusivo, to exclusivo, asOf, categoría/facultad o TODOS, atribución de facultad ACTUAL, fingerprint y definiciones de las medidas. Resumen muestra conteos por estado y montos separados; reportado y confirmado son medidas **no aditivas**, no se suman para un supuesto total bancario.

Topes: 5000 filas no vacías en total entre todas las hojas, incluyendo encabezados/resumen/criterios, y 100000 celdas no vacías. ReportPreview.rowCount indica ese total previsto, no solamente filas de Datos. Exceso devuelve422 sin truncar ni generar archivo parcial. Estas cotas son operativas conservadoras; fixtures límite deben medir memoria/CPU reales de Workers antes de subirlas.

## Columnas permitidas por kind

| Tipo / hoja | Columnas allowlist, sin datos de cobro ni pruebas |
| --- | --- |
| agreements / Datos | Acuerdo ID, Publicación ID, Categoría ID/nombre, Facultad actual ID/nombre, Estado de acuerdo, Versión de condiciones, Monto acordado en céntimos, Estado de pago, Estado de entrega, Creación UTC, Actualización UTC |
| payments / Datos | Pago ID, Acuerdo ID, Categoría ID/nombre, Facultad actual ID/nombre, Estado de pago, Revisión reportada, Monto reportado en céntimos, Fecha de reporte UTC, Reportado en período (sí/no), Revisión confirmada, Monto confirmado en céntimos, Recepción del dinero UTC, Confirmado en período (sí/no), Estado de reembolso, Origen/snapshot legado no disponible |
| payments / Reembolsos | Reembolso ID, Pago ID, Estado separado, Monto en céntimos, Estado fuente de pago, Revisión fuente, Registro UTC, Recepción confirmada UTC; sin motivo libre ni evidencia |
| tutoring / Datos | Reserva ID, Acuerdo ID, Publicación ID, Tutor ID, Estudiante ID, Curso, Escuela ID, Categoría ID/nombre, Facultad actual ID/nombre, Inicio UTC, Fin UTC, Modalidad, Estado de reserva, Cantidad reprogramaciones aceptadas, Último resultado de confirmación; sin lugar/enlace |
| incidents / Datos | Incidencia ID, Tipo/ID de objetivo, Estado, Scope de acceso, Creación UTC, Resolución UTC, Cantidad evidencias, Cantidad resoluciones; sin motivo, narrativa, nombres, contenido o objectKeys |
| audit / Datos | Entrada ID, Actor ID nullable, Acción, Entidad tipo/ID, Fecha UTC, Resultado, Motivo administrativo sanitizado permitido; no metadata_json crudo ni payload financiero |

Un reporte no permite ampliar su proyección por query fields=... o columnas libres. Incidentes exporta metadatos aunque ADMIN no esté asignado al contenido del caso; no equivale a descargar evidencia. Ningún tipo exporta emails, tokens, contraseñas, destinos/QR, enlaces privados, texto de denuncia ni condiciones completas de acuerdo. La resolución se consulta por expediente autorizado, no se filtra masivamente en Excel.

## Período y agrupaciones

- Acuerdos: cohorte created_at en [from,to), estado actual al corte; no afirmar estado histórico a una fecha sin historial.
- Pagos: medida reportada usa fecha del reporte vigente, confirmada usa received_at; incluir fila si al menos una medida entra en período y etiquetar qué medida entra. Una revisión previa nunca suma como otra transferencia. Reembolsos se filtran por su registro/recepción y se muestran separados, sin restar o renombrar pago original.
- Tutorías: starts_at en período. Incidentes: created_at. Auditoría: created_at y rowid<=auditCutoff del preview.
- category/faculty aplica por oferta/propietario actual donde existe relación. USER/LISTING incidentes sin relación aplicable se etiquetan Sin categoría/facultad, no se atribuyen con heurística. Auditoría no admite esos filtros:422.
- Facultad se etiqueta actual; Sin facultad no es una facultad histórica fabricada. Filtrar por valor desconocido es explícito, no confundirlo con TODOS.

## Snapshot y permiso

Preview lee proyecciones en un batch consistente, devuelve fingerprint firmado ligado a actor/rol/criterios/corte/marcador. Export verifica firma y coincidencia; cambio relevante produce409 REPORT_CHANGED y requiere refrescar. No reconstruye datos históricos con una fecha de corte inventada. Marcador de negocio excluye lecturas/export para evitar invalidación por la propia descarga; audit usa prefijo inmutable al cutoff.

Generar bytes desde snapshot DTO fuera del núcleo/D1. Antes de entregar, validar sesión/auth_version/MFA y registrar exportación auditable; revocación o fallo impide descarga. Lectura de XLSX y auditoría propia no abren un acceso a reunión o evidencia.

## Validación binaria requerida

En Worker local generar fixture con tildes, importes, null legado y textos =1+1, +SUM(...), @texto y tabulaciones. Strings se fuerzan t=s, sin propiedades f/F; no se convierten en links. Abrir ZIP y comprobar [Content_Types].xml, _rels/.rels, xl/workbook.xml, relaciones y hojas declaradas. Abrir con openpyxl en tooling independiente: mismos nombres/cabeceras/tipos/totales/filtros, ninguna fórmula, macro o link. Medir fixture límite y rechazo5001 filas/100001 celdas. MIME+extensión+PK no acreditan .xlsx válido por sí solos.

## Claves de métricas del dashboard

| name | count / amountCents / state | Alcance |
| --- | --- | --- |
| users.active | Cuentas habilitadas y verificadas / null / null | Stock actual, facultad actual si se filtra; período y categoría no aplican y se indica en notas |
| listings.active | Ofertas AVAILABLE no restringidas con dueño elegible / null / null | Stock actual; categoría/facultad actuales, no cohorte por período |
| agreements.count | Cantidad / null / estado de acuerdo | created_at en período, categoría/facultad de oferta |
| payments.reported | Pagos con reporte vigente en período / suma de ese reporte / estado de pago | Una vez por pago; no sumar revisiones antiguas |
| payments.confirmed | Pagos RECEIVED con received_at en período / suma de confirmed_report_version / CONFIRMED | Medida separada y no aditiva a reported |
| payments.refunded | Devoluciones por registro o recepción del período / importe / REPORTED o REFUNDED | Separado del pago, incluye indicador del hecho/fecha usado |
| reservations.count | Cantidad / null / estado de reserva | starts_at en período |
| incidents.count | Cantidad / null / OPEN,IN_REVIEW,RESOLVED | created_at en período; atribución explícita del objetivo |
| audit.count | Cantidad / null / null | created_at en período, sin filtros de categoría/facultad |

Con categoryId/facultyId, el dashboard omite métricas/preview de auditoría incompatibles
y lo explica en notes; export audit con esos filtros devuelve422. No representa una
medida no aplicable como cero. Los stocks actuales se distinguen de cohortes del período.
Para incidentes, facultad procede del vendedor si target AGREEMENT, propietario si
LISTING y usuario objetivo si USER; categoría solo existe para listing/acuerdo, el resto
es UNKNOWN. Se usa afiliación actual, no histórica.
