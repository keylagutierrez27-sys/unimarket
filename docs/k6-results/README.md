# Criterio 13 — Escenarios de carga en producción

**Estado: PENDIENTE: solo 2.000 VUs acreditados; faltan ensayos válidos de 5.000 y 10.000.**

Origen: https://unimarket.unimarket-unsch.workers.dev. [Campaña y precomprobación](20261215-budget-v3-budget.json).

| VUs objetivo | Pico real | Meseta prevista | p50 ms | p90 ms | p95 ms | p99 ms | req/s global | Fallos % | Estado |
| ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 2000 | 2000 | 120 s | 317.49 | 389.01 | 411.91 | 557.05 | 589.98 | 0.00 | APROBADO |
| 5000 | N/D | 15 s | N/D | N/D | N/D | N/D | N/D | N/D | NO EJECUTADO |
| 10000 | N/D | 15 s | N/D | N/D | N/D | N/D | N/D | N/D | NO EJECUTADO |

## Presupuesto y alcance

Nuevos perfiles: 15 VUs / 5 s de calentamiento, 15 s de subida, 15 s de meseta y 5 s de bajada; pausa aleatoria 10–12 s por petición. El 95 % del tráfico corresponde a catálogo, búsqueda y tutorías públicas; el 5 % a GET de sesión con dos tokens reutilizables, sin cachear datos privados. No hay registros/logins paralelos.

Tope independiente del tiempo: primera mitad de VUs hasta cuatro GETs, segunda mitad hasta tres. Máximo 17.500 + 35.000 = 52.500 GETs de carga; setup hasta 11 GETs por ensayo y reserva de 100 peticiones de control: **52.622 < 55.000**. Los VUs que consumen su asignación permanecen pensando hasta finalizar su etapa; no emiten más HTTP. El presupuesto limita esta campaña, no el tráfico ajeno de la cuenta.

La meseta de 2.000 duró 120 s y usó mezcla 90/10. Las pruebas nuevas tienen 15 s y 95/5 por solicitud expresa del usuario: no son comparaciones idénticas ni certifican 10.000 VUs durante dos minutos. VUs activos incluyen tiempo de espera; no equivalen a peticiones simultáneas ni a req/s. Se conservan p95 < 500 ms y errores HTTP < 1 % globales, por endpoint y por meseta; HIT público > 95 % en el perfil nuevo.

## Estado observado

Campaña: `BLOCKED_OR_FAILED`; precomprobación: HTTP 429, Error 1027: sí, UTC `2026-12-15T05:17:07.585Z`.

Motivo: Catálogo no disponible: no iniciar carga.

Con HTTP 429 / Error 1027 no se lanzan VUs, renovaciones de sesión ni el segundo escenario. Cloudflare reinicia la cuota a las **00:00 UTC (19:00 en America/Lima)**, no a medianoche local. [Límites oficiales](https://developers.cloudflare.com/workers/platform/limits/#daily-requests). El paso de fecha local no garantiza cuota disponible. No se atribuye un resultado de setup a una carga de 5.000/10.000.

Peticiones de carga/setup medidas en los ensayos nuevos: **0** (la precomprobación no es un ensayo). Las evidencias históricas, incluidos los fallos anteriores, permanecen en el [informe v2](20261214-v2-report.md) y la [campaña inicial](20261214-initial-report.md).

## Reproducción e integridad

Ejecutar una sola campaña con identificador nuevo: `BASE_URL` explícito y `node tests/load/run-budget-campaign.mjs <identificador>`. El ejecutor comprueba catálogo, reutiliza el pool local, corre 5.000, espera 10 s y corre 10.000 solo si el primer ensayo pasa. No sobrescribir identificadores ni repetir carga para consumir el saldo restante. [Instrucciones](../../tests/load/README.md#perfil-acotado-budget-v3).

Regenerar informe sin HTTP: `node tests/load/build-budget-report.mjs 20261215-budget-v3`. [Consolidado JSON y SHA-256](20261215-budget-v3-consolidated.json). La acreditación se calcula desde métricas y salidas reales; no se fija manualmente.
