# Endurecimiento de lecturas públicas y repetición k6

Los resultados históricos de `docs/k6-results/README.md` incluyen status 0 (transporte),
503 durante el pico de 10 000 y un setup público 503 en el ensayo de 5 000. El setup
histórico no registraba usuarios; no hay evidencia de una tormenta de autenticación.
Los 503 exactos no permiten atribuir por sí solos todos los errores a SQLite.

## Cambios implementados

- Catálogo, búsquedas, alias `/listings` y lista de tutorías: clave canónica ordenada,
  omisión de vacíos y cabecera `public, max-age=30, s-maxage=120, stale-while-revalidate=300`.
- Memoria por isolate: JSON completado durante hasta 20 s, máximo 256 entradas / 8 MiB,
  máximo 512 KiB por entrada. Los lectores concurrentes esperan brevemente una carga
  mediante leases de datos con vencimiento; no comparten promesas de I/O, Responses,
  streams ni sesiones D1 entre invocaciones.
- Revisión D1 consultada como máximo cada 20 s por isolate en el camino caliente;
  generación local invalidada tras mutaciones exitosas. La revisión persistente ya
  cambia transaccionalmente con las mutaciones del catálogo. Otros isolates pueden
  observar una publicación antigua durante **hasta 20 s**; el navegador puede conservarla
  según max-age. No se promete invalidación global instantánea.
- Edge Cache guarda solo HTTP 200 públicos, sin cookies, con TTL estricto de 120 s.
  Cache API no ejecuta stale-while-revalidate automáticamente: se declara al cliente,
  pero internamente un miss se recarga. No se almacenan errores ni sesiones privadas.
- Reintentos D1 acotados: 50/100/150 ms solo para SQLITE_BUSY, database is locked o
  sobrecarga/admisión 7429 explícita. No se reintentan errores ambiguos de red/commit,
  validaciones ni conflictos de negocio. Las lecturas de sesión independientes se
  ejecutan concurrentemente, manteniendo revocación y `no-store`.
- Diagnóstico 5xx registra ruta, método, request ID y categoría permitida; no vuelca
  mensajes internos, secretos ni datos personales.

Cloudflare prohíbe reutilizar objetos de I/O entre contextos de petición:
[errores de Workers](https://developers.cloudflare.com/workers/observability/errors/).
Los reintentos siguen la clasificación explícita de
[errores D1](https://developers.cloudflare.com/d1/observability/debug-d1/).
La eliminación de promesas compartidas corrige ese riesgo de diseño, sin afirmar que
el diagnóstico histórico haya capturado una excepción de contexto específica.

## Validación

Las pruebas cubren ráfagas concurrentes (una lectura de revisión y una carga),
fallos recuperables sin envenenar claves, TTL, invalidación local y entre isolates,
normalización y exclusión de sesiones. Consultar los reportes de campaña para las
mediciones reales; estos cambios por sí solos no acreditan 2 000–10 000 VUs.
