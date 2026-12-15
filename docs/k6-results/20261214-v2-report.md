# Criterio 13 — Repetición de carga en producción

**Resultado: NO ACREDITADO: no se completaron todos los escalones dentro de los umbrales.**

Origen: https://unimarket.unimarket-unsch.workers.dev. Las fechas exactas UTC están en cada evidencia; fecha local America/Lima. No se sustituyen ni ocultan los ensayos fallidos de la [campaña inicial](20261214-initial-report.md).

## Método y correcciones

Caché pública en memoria (20 s, LRU acotada), Edge Cache, claves canónicas, revisión D1 amortizada y reintentos de 50/100/150 ms solo ante bloqueo/sobrecarga explícita. No se comparten promesas de I/O entre invocaciones. Invalidación local inmediata; otros isolates pueden tardar hasta 20 s. [Diseño y límites](../k6-cache-hardening.md).

Perfil mixto: 45 % catálogo, 25 % búsqueda, 20 % tutorías y 10 % sesión autenticada, con dos cuentas técnicas reutilizadas. Preparación secuencial fuera de k6; setup verifica sesiones y calienta URLs sin registros/logins masivos. Calentamiento de 20 VUs / 10 s, rampa de 2 min, meseta de 2 min y bajada de 30 s; pausa aleatoria 1–3 s por acción. VUs no equivalen a req/s ni a solicitudes simultáneas.

Umbrales sin rebaja: p95 < 500 ms y fallos HTTP < 1 %, globales, por endpoint y durante meseta. Checks > 99 % y contratos válidos en el 100 % de HTTP 200; el perfil histórico exigía checks 100 %. Timeout 20 s. Aborto por 5xx desde 30 s y por fallos HTTP desde 160 s; todos los errores tempranos se conservan en las métricas finales.

La campaña principal utiliza DNS normal con `--dns-policy preferIPv6`, sin fijar IP ni cambiar el DNS del sistema. Los humos IPv4 fallidos también se conservan. Un HIT lógico puede provenir de memoria o Edge (`X-Cache-Layer` los distingue); no presentar esa tasa como accesos exclusivos a Cache API.

## Resultados globales (incluyen setup, calentamiento y rampa)

| Ensayo | Pico activo | vus_max | Duración s | p50 ms | p90 ms | p95 ms | p99 ms | req/s | Fallos % | Resultado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| [20261214-v2-10000](20261214-v2-10000.md) | 0 | 10000 | 0.63 | 195.65 | 195.65 | 195.65 | 195.65 | 1.59 | 100.00 | NO CUMPLE |
| [20261214-v2-2000](20261214-v2-2000.md) | 2000 | 2000 | 285.56 | 317.49 | 389.01 | 411.91 | 557.05 | 589.98 | 0.00 | CUMPLE |
| [20261214-v2-5000](20261214-v2-5000.md) | 3735 | 5000 | 102.69 | 835.18 | 3747.07 | 4404.63 | 6153.65 | 425.97 | 96.02 | NO CUMPLE |
| [20261214-v2-quota-guard](20261214-v2-quota-guard.md) | 0 |  | 0.60 | 197.28 | 197.28 | 197.28 | 197.28 | 1.66 | 100.00 | NO CUMPLE |
| [20261214-v2-smoke-fixedip](20261214-v2-smoke-fixedip.md) | 0 | 20 | 20.03 | 0.00 | 0.00 | 0.00 | 0.00 | 0.05 | 100.00 | NO CUMPLE |
| [20261214-v2-smoke-ip2](20261214-v2-smoke-ip2.md) | 20 | 20 | 25.14 | 0.00 | 218.58 | 299.18 | 472.72 | 0.99 | 80.00 | NO CUMPLE |
| [20261214-v2-smoke-ipv6](20261214-v2-smoke-ipv6.md) | 20 | 20 | 16.30 | 351.27 | 471.66 | 677.75 | 889.52 | 6.32 | 0.00 | NO CUMPLE |
| [20261214-v2-smoke](20261214-v2-smoke.md) | 0 | 20 | 20.03 | 0.00 | 0.00 | 0.00 | 0.00 | 0.05 | 100.00 | NO CUMPLE |

Los percentiles de `http_req_duration` no incluyen DNS, conexión TCP ni TLS; los tiempos de conexión y bloqueo siguen en los JSON. Un 0 ms en una petición sin respuesta no significa una respuesta instantánea. Las filas con cero VUs activos son solo setup, no mediciones de concurrencia.

## Meseta y errores

| VUs objetivo | Meseta completa | VUs meseta máx. | Meseta registrada hasta s | p95 meseta ms | Fallos meseta % | 5xx global % | Red status 0 % | Salida k6 |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10000 | No | N/D | N/D | N/D | N/D | 0.00 | N/D | 107 |
| 2000 | Sí | 2000 | 120.74 | 408.52 | 0.00 | 0.00 | 0.00 | 0 |
| 5000 | No | N/D | N/D | N/D | N/D | 0.00 | 0.08 | 103 |

## Endpoints por ensayo

| Ensayo | Endpoint | Peticiones de carga | p95 ms | Fallos % | HIT entre HTTP 200 % |
| --- | --- | ---: | ---: | ---: | ---: |
| 20261214-v2-10000 | catalog | 0 | N/D | N/D | N/D |
| 20261214-v2-10000 | catalog_search | 0 | N/D | N/D | N/D |
| 20261214-v2-10000 | tutoring_offers | 0 | N/D | N/D | N/D |
| 20261214-v2-10000 | auth_session | 0 | N/D | N/D | N/D |
| 20261214-v2-2000 | catalog | 75814 | 377.61 | 0.00 | 99.97 |
| 20261214-v2-2000 | catalog_search | 42115 | 367.76 | 0.00 | 99.96 |
| 20261214-v2-2000 | tutoring_offers | 33692 | 362.49 | 0.00 | 99.98 |
| 20261214-v2-2000 | auth_session | 16846 | 449.33 | 0.00 | N/D |
| 20261214-v2-5000 | catalog | 19682 | 4407.86 | 96.01 | 100.00 |
| 20261214-v2-5000 | catalog_search | 10951 | 4400.49 | 96.04 | 100.00 |
| 20261214-v2-5000 | tutoring_offers | 8738 | 4378.09 | 96.03 | 100.00 |
| 20261214-v2-5000 | auth_session | 4365 | 4436.27 | 96.06 | N/D |
| 20261214-v2-quota-guard | catalog | 0 | N/D | N/D | N/D |
| 20261214-v2-quota-guard | catalog_search | 0 | N/D | N/D | N/D |
| 20261214-v2-quota-guard | tutoring_offers | 0 | N/D | N/D | N/D |
| 20261214-v2-quota-guard | auth_session | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke-fixedip | catalog | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke-fixedip | catalog_search | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke-fixedip | tutoring_offers | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke-fixedip | auth_session | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke-ip2 | catalog | 9 | 0.00 | 100.00 | 0.00 |
| 20261214-v2-smoke-ip2 | catalog_search | 5 | 0.00 | 100.00 | 0.00 |
| 20261214-v2-smoke-ip2 | tutoring_offers | 4 | 0.00 | 100.00 | 0.00 |
| 20261214-v2-smoke-ip2 | auth_session | 2 | 0.00 | 100.00 | N/D |
| 20261214-v2-smoke-ipv6 | catalog | 45 | 625.86 | 0.00 | 100.00 |
| 20261214-v2-smoke-ipv6 | catalog_search | 25 | 526.46 | 0.00 | 100.00 |
| 20261214-v2-smoke-ipv6 | tutoring_offers | 20 | 543.33 | 0.00 | 95.00 |
| 20261214-v2-smoke-ipv6 | auth_session | 8 | 826.44 | 0.00 | N/D |
| 20261214-v2-smoke | catalog | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke | catalog_search | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke | tutoring_offers | 0 | N/D | N/D | N/D |
| 20261214-v2-smoke | auth_session | 0 | N/D | N/D | N/D |

## Códigos de error por endpoint

| Ensayo | Endpoint | status 0 | HTTP 429 | HTTP 503 |
| --- | --- | ---: | ---: | ---: |
| 20261214-v2-10000 | catalog | 0 | 0 | 0 |
| 20261214-v2-10000 | catalog_search | 0 | 0 | 0 |
| 20261214-v2-10000 | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-10000 | auth_session | 0 | 0 | 0 |
| 20261214-v2-2000 | catalog | 0 | 0 | 0 |
| 20261214-v2-2000 | catalog_search | 0 | 0 | 0 |
| 20261214-v2-2000 | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-2000 | auth_session | 0 | 0 | 0 |
| 20261214-v2-5000 | catalog | 18 | 18879 | 0 |
| 20261214-v2-5000 | catalog_search | 10 | 10507 | 0 |
| 20261214-v2-5000 | tutoring_offers | 7 | 8384 | 0 |
| 20261214-v2-5000 | auth_session | 2 | 4191 | 0 |
| 20261214-v2-quota-guard | catalog | 0 | 0 | 0 |
| 20261214-v2-quota-guard | catalog_search | 0 | 0 | 0 |
| 20261214-v2-quota-guard | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-quota-guard | auth_session | 0 | 0 | 0 |
| 20261214-v2-smoke-fixedip | catalog | 0 | 0 | 0 |
| 20261214-v2-smoke-fixedip | catalog_search | 0 | 0 | 0 |
| 20261214-v2-smoke-fixedip | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-smoke-fixedip | auth_session | 0 | 0 | 0 |
| 20261214-v2-smoke-ip2 | catalog | 9 | 0 | 0 |
| 20261214-v2-smoke-ip2 | catalog_search | 5 | 0 | 0 |
| 20261214-v2-smoke-ip2 | tutoring_offers | 4 | 0 | 0 |
| 20261214-v2-smoke-ip2 | auth_session | 2 | 0 | 0 |
| 20261214-v2-smoke-ipv6 | catalog | 0 | 0 | 0 |
| 20261214-v2-smoke-ipv6 | catalog_search | 0 | 0 | 0 |
| 20261214-v2-smoke-ipv6 | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-smoke-ipv6 | auth_session | 0 | 0 | 0 |
| 20261214-v2-smoke | catalog | 0 | 0 | 0 |
| 20261214-v2-smoke | catalog_search | 0 | 0 | 0 |
| 20261214-v2-smoke | tutoring_offers | 0 | 0 | 0 |
| 20261214-v2-smoke | auth_session | 0 | 0 | 0 |

## Bloqueo externo confirmado: Error 1027

La prueba de 2 000 VUs completó su meseta y todos los umbrales. Durante la rampa de 5 000, Cloudflare empezó a responder HTTP 429 en HTML: **Error 1027, cuota diaria del plan agotada**. Se detuvo manualmente mediante el API local de k6 (salida 103; [evento de control](20261214-v2-control-events.json)). No llegó a 5 000 VUs ni ejecutó meseta. El intento de 10 000 recibió 429 en la primera comprobación de sesión de setup (salida 107, cero VUs activos); no representa carga de 10 000.

La [sonda exacta](20261214-v2-edge-rejection.json) registra status, Content-Type, título y código 1027 sin guardar datos privados. La [documentación oficial de Cloudflare](https://developers.cloudflare.com/workers/platform/limits/#daily-requests) asocia ese error al límite diario de 100 000 peticiones de Workers Free, con reinicio a las 00:00 UTC. La caché dentro del Worker reduce lecturas D1, pero no evita que cada invocación pública cuente para esa cuota. No se diagnosticó este 429 como SQLITE_BUSY ni como rate-limit de login.

El script final aborta inmediatamente ante HTML 429 con Error 1027. Se comprobó con el ensayo `20261214-v2-quota-guard` (salida 108 en setup), sin continuar carga. Para terminar la acreditación se necesita cuota de Workers suficiente para los dos perfiles restantes y repetirlos completos con los mismos SLO; no se cambiaron facturación ni límites del plan. Esperar un reinicio diario puede restaurar servicio, pero no garantiza cuota para una prueba de 10 000 VUs sostenidos.

La [salud al cierre](20261214-v2-final-health.json) conserva la respuesta real posterior al bloqueo. La aplicación puede seguir rechazando peticiones mientras esa cuota permanezca agotada; no presentar el despliegue como disponible basándose solo en el ensayo aprobado anterior.

## Alcance y reproducibilidad

El JSON consolidado [mixed-campaign.json](mixed-campaign.json) conserva métricas, umbrales incumplidos y SHA-256 de cada evidencia. Cada ensayo incluye `.summary.json` original de k6, `.execution.json` (comando, versiones y recursos), `.console.txt` y Markdown. Un `vus_max` preasignado no acredita concurrencia activa. El criterio exige meseta completa y todos los umbrales, no solo un pico.

Generador único Windows / i7-1065G7 / 8 procesadores lógicos / 15,79 GiB RAM. Los archivos de ejecución registran consumo real y la IP fijada si se usó. No extrapolar a otras regiones, una población de 10 000 sesiones únicas, escrituras masivas ni un catálogo grande. El conjunto de datos observado y la salud posterior están en las evidencias de preflight/health. Dos cuentas técnicas permanecen para reproducir la prueba; sus credenciales están ignoradas por Git.

Comandos: [tests/load/README.md](../../tests/load/README.md#repetición-mixta-v2-caché-y-sesiones-reales). Regenerar este informe sin repetir carga: `node tests/load/build-mixed-report.mjs 20261214-v2-`.
