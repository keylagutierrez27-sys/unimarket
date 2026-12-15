# k6 — 20261214-v2-smoke-fixedip

- Origen: https://unimarket.unimarket-unsch.workers.dev
- IP fijada solo para este proceso (TLS/Host conservados): 104.21.20.114
- Finalizado UTC: 2026-12-15T02:03:15.101Z
- VUs solicitados (un escenario mixto): 20
- VUs activos máximos observados (`vus.max`): 0
- Máximo disponible/preasignado (`vus_max.max`, no VUs activos): 20
- Rampa / sostenido / bajada: 0s / 0s / 2s
- Calentamiento: 10 s / 20 VUs
- Perfil mixto: 90 % GET públicos y 10 % GET autenticados; pool reutilizable de 2 cuentas técnicas.
- Pausa por iteración: 1–3 s; VUs no equivalen a solicitudes simultáneas ni a req/s.
- Duración medida por k6: 20034.64 ms
- Umbrales: p95 < 500 ms y fallos HTTP < 1 %, globales y por endpoint; checks > 99 % y contratos válidos en 100 % de respuestas exitosas.
- Resultado de umbrales: **NO CUMPLE**

| Alcance | p50 ms | p90 ms | p95 ms | p99 ms | req/s | Fallos HTTP % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Global | 0.00 | 0.00 | 0.00 | 0.00 | 0.05 | 100.00 |
| Catálogo | N/D | N/D | N/D | N/D | N/D | N/D |
| Tutorías | N/D | N/D | N/D | N/D | N/D | N/D |
| Búsqueda | N/D | N/D | N/D | N/D | N/D | N/D |
| Sesión autenticada | N/D | N/D | N/D | N/D | N/D | N/D |
| Meseta | N/D | N/D | N/D | N/D | N/D | N/D |

La tasa de meseta se calcula como peticiones steady / duración planificada de meseta; interpretar solo si se completó. Las tasas Counter originales de k6 usan la duración global y permanecen en el JSON.

- Iteraciones VU completadas: 0
- Peticiones totales: 1
- Sin iteraciones: las métricas globales corresponden únicamente a preparación, no a carga concurrente.
- HIT catálogo (respuestas HTTP 200): N/D
- HIT tutorías (respuestas HTTP 200): N/D
- Respuestas 5xx: 0.00 %
- Fallos de red (status 0): N/D

## Umbrales incumplidos

- http_req_failed: rate<0.01
- endpoint_requests{endpoint:auth_session}: count>0
- checks: rate>0.99
- endpoint_requests{endpoint:catalog}: count>0
- endpoint_requests{endpoint:tutoring_offers}: count>0
- endpoint_requests{endpoint:catalog_search}: count>0

El resumen conserva preparación, rampa, meseta y bajada. Para certificar capacidad, comprobar también duración, VUs activos alcanzados y recursos del generador en el informe de campaña; un resumen de umbrales no demuestra por sí solo que se sostuvo la concurrencia solicitada.
