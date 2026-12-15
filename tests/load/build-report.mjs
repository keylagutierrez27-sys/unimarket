import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { exportLoadSummary } from './summary.js';

const directory = 'docs/k6-results';
const files = readdirSync(directory)
  .filter((f) => f.startsWith('20261214-') && !f.startsWith('20261214-v2-') && f.endsWith('.summary.json'))
  .sort();
const parse = (file) => JSON.parse(readFileSync(directory + '/' + file, 'utf8'));
const format = (n) => (Number.isFinite(n) ? n.toFixed(2) : 'N/D');
const durationSeconds = (text) => {
  const m = /^(\d+)(s|m)$/.exec(text);
  if (!m) throw new Error('Duración no admitida: ' + text);
  return Number(m[1]) * (m[2] === 'm' ? 60 : 1);
};
const runs = files
  .map((file) => {
    const data = parse(file),
      run = data.run,
      metric = (name) => data.metrics[name]?.values || {};
    const executionFile = file.replace('.summary.json', '.execution.json');
    const execution = readdirSync(directory).includes(executionFile) ? parse(executionFile) : null;
    const plannedSeconds =
      durationSeconds(run.rampUp) + durationSeconds(run.hold) + durationSeconds(run.rampDown);
    const count = metric('iterations').count || 0;
    const incomplete =
      count === 0 ||
      metric('vus').max < run.requestedVus ||
      data.state.testRunDurationMs / 1000 < plannedSeconds ||
      !!execution?.stopReason;
    const thresholds = Object.entries(data.metrics).flatMap(([name, m]) =>
      Object.entries(m.thresholds || {}).map(([condition, result]) => ({
        metric: name,
        condition,
        passed: result.ok,
      })),
    );
    const stats = (name) => {
      const m = metric(name);
      return { p50: m['p(50)'] ?? m.med, p90: m['p(90)'], p95: m['p(95)'], p99: m['p(99)'] };
    };
    const samples = execution?.samples || [];
    const max = (name) => {
      const values = samples.map((r) => r[name]).filter(Number.isFinite);
      return values.length ? Math.max(...values) : null;
    };
    const minFree = samples.length ? Math.min(...samples.map((r) => r.freeMemoryBytes)) : null;
    const slo =
      count > 0 &&
      ['', '{endpoint:catalog}', '{endpoint:tutoring_offers}'].every(
        (tag) =>
          metric('http_req_duration' + tag)['p(95)'] < 500 &&
          metric('http_req_failed' + tag).rate < 0.01,
      );
    const output = exportLoadSummary(data, run, { RUN_ID: run.runId, RESULTS_DIR: directory });
    // Reformat Markdown from the original JSON; never rewrite raw JSON or console evidence.
    writeFileSync(directory + '/' + run.runId + '.md', output[directory + '/' + run.runId + '.md']);
    return {
      runId: run.runId,
      requestedVus: run.requestedVus,
      activeVusPeak: metric('vus').max ?? null,
      vusMax: metric('vus_max').max ?? null,
      durationSeconds: data.state.testRunDurationMs / 1000,
      plannedSeconds,
      profileCompleted: !incomplete,
      phase:
        count === 0
          ? 'Preparación bloqueada'
          : incomplete
            ? 'Rampa interrumpida'
            : 'Perfil completado',
      iterations: count,
      httpRequests: metric('http_reqs').count,
      requestsPerSecond: metric('http_reqs').rate,
      httpFailureRate: metric('http_req_failed').rate,
      latencyMs: stats('http_req_duration'),
      catalogueLatencyMs: stats('http_req_duration{endpoint:catalog}'),
      tutoringLatencyMs: stats('http_req_duration{endpoint:tutoring_offers}'),
      cacheHitRateCatalogue: count
        ? (metric('edge_cache_hit{endpoint:catalog}').rate ?? null)
        : null,
      cacheHitRateTutoring: count
        ? (metric('edge_cache_hit{endpoint:tutoring_offers}').rate ?? null)
        : null,
      networkErrorRate: metric('network_errors').rate ?? null,
      serverErrorRate: metric('server_errors').rate ?? null,
      mainSlosPassed: slo,
      allK6ThresholdsPassed: thresholds.every((t) => t.passed),
      thresholds,
      exitCode: execution?.exitCode ?? null,
      targetIp: run.targetIp ?? null,
      finishedAtUtc: run.finishedAtUtc,
      finishedAtLima: new Date(run.finishedAtUtc).toLocaleString('es-PE', {
        timeZone: 'America/Lima',
        hour12: false,
      }),
      generatorPeakRssMiB: max('memoryBytes') === null ? null : max('memoryBytes') / 1024 / 1024,
      generatorMinFreeGiB: minFree === null ? null : minFree / 1024 / 1024 / 1024,
      generatorPeakCpuPercent: max('cpuPercentAllCores'),
      generator: execution?.generator ?? null,
    };
  })
  .sort((a, b) => Date.parse(a.finishedAtUtc) - Date.parse(b.finishedAtUtc));
const evidence = readdirSync(directory).filter(
  (f) =>
    /\.(summary\.json|execution\.json|console\.txt)$/.test(f) ||
    /^(20261214-.*(health|diagnostic)|20261214-preflight)\.json$/.test(f),
);
let applicationSourceCommit;
try {
  applicationSourceCommit = parse('campaign.json').applicationSourceCommit;
} catch {
  /* First report. */
}
applicationSourceCommit ??= execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const finalHealth = parse('20261214-final-health.json');
const campaign = {
  generatedAtUtc: new Date().toISOString(),
  timezone: 'America/Lima',
  baseUrl: 'https://unimarket.unimarket-unsch.workers.dev',
  applicationSourceCommit,
  verdict: 'NO ACREDITADO: no se sostuvieron 2000 a 10000 VUs dentro de los umbrales.',
  mainGoals: { httpRequestP95MsLessThan: 500, httpRequestFailureRateLessThan: 0.01 },
  runs,
  finalHealth: {
    probes: finalHealth.length,
    healthy: finalHealth.every((r) => r.status === 200 && r.valid),
    checkedAtUtc: finalHealth.at(-1)?.atUtc,
  },
  sha256: Object.fromEntries(
    evidence.map((f) => [
      f,
      createHash('sha256')
        .update(readFileSync(directory + '/' + f))
        .digest('hex'),
    ]),
  ),
};
writeFileSync(directory + '/campaign.json', JSON.stringify(campaign, null, 2) + '\n');
const table = runs.map(
  (r) =>
    '| ' +
    [
      '[' + r.runId + '](' + r.runId + '.md)',
      r.requestedVus,
      r.activeVusPeak ?? 'N/D',
      r.vusMax ?? 'N/D',
      format(r.durationSeconds),
      format(r.latencyMs.p50),
      format(r.latencyMs.p90),
      format(r.latencyMs.p95),
      format(r.latencyMs.p99),
      format(r.requestsPerSecond),
      format(r.httpFailureRate * 100),
      r.phase,
    ].join(' | ') +
    ' |',
);
const resources = runs
  .filter((r) => r.generator)
  .map(
    (r) =>
      '| ' +
      [
        r.runId,
        format(r.generatorPeakRssMiB),
        format(r.generatorMinFreeGiB),
        format(r.generatorPeakCpuPercent),
        r.exitCode,
        r.mainSlosPassed ? 'Sí' : 'No',
        r.allK6ThresholdsPassed ? 'Sí' : 'No',
      ].join(' | ') +
      ' |',
  );
const text = `# Criterio 13 — Pruebas de carga en producción

Fecha de ejecución: **14 de diciembre de 2026, America/Lima** (los JSON conservan UTC del 15 de diciembre). Origen real: https://unimarket.unimarket-unsch.workers.dev.

**Resultado: NO ACREDITADO.** Se configuraron e intentaron escenarios de 2.000, 5.000 y 10.000 VUs. Ninguno completó su meseta de dos minutos dentro de los umbrales. El máximo activo observado en la campaña fue ${Math.max(...runs.map((r) => r.activeVusPeak || 0))} VUs; configurar 10.000 no demuestra que 10.000 hayan estado activos ni que se sostuvieran. Estos datos se presentan como evidencia de ejecución y de fallos encontrados, sin certificar capacidad.

## Entorno y método

- Se encontraron \`tests/load/k6-catalog-and-auth.js\` y \`tests/load/k6-unimarket.js\`. Se utilizó el segundo, con \`BASE_URL\` explícito; no se cambió su destino local por defecto para evitar carga de producción accidental.
- k6 ya estaba instalado: **v2.4.0**, commit \`dd9395906d\`, Go 1.26.11, Windows/amd64. No fue necesaria instalación con winget.
- Generador: Windows 10 Pro 10.0.19045, Intel Core i7-1065G7, 8 procesadores lógicos, 15,79 GiB de RAM. Ubicación física/red no verificada; los CF-Ray observados terminan en **EZE**. No se supone que representen otras regiones o centros de datos.
- App de referencia: commit \`${campaign.applicationSourceCommit.slice(0, 7)}\`. Esta campaña no modificó código de \`apps/api\` ni \`apps/web\`, datos de negocio ni configuración DNS del equipo. No hubo redespliegue para alterar el resultado.
- Datos observados: **1 publicación** en catálogo y **0 ofertas** de tutoría, respuestas aproximadas de 1.238 y 75 bytes. Es un conjunto pequeño: no representa un catálogo grande ni tutorías con resultados.
- Solo GET públicos: \`/api/v1/catalog?page=1&pageSize=20\` y \`/api/v1/tutoring/offers?page=1&pageSize=20\`. Sin registro, login, correos, pagos, archivos privados ni modificaciones de usuarios.
- Dos escenarios simultáneos, 50 % de VUs en cada endpoint. Cada VU hace un GET y espera un segundo. Los VUs no equivalen a peticiones simultáneas ni a req/s. No hay un límite artificial de RPS añadido para aparentar más concurrencia.
- Perfil principal planificado: rampa de 1 minuto, meseta de 2 minutos y bajada de 30 segundos; los controles de 50 VUs usan 15/30/10 segundos y el humo 1/3/1 segundos. Las métricas incluyen preparación y el tramo realmente ejecutado.
- Objetivos intactos, globales y por endpoint: \`http_req_duration p(95)<500 ms\` y \`http_req_failed<0.01\`. Se conservó el check adicional, más estricto, \`checks: rate==1\`. La ejecución supervisada aborta por tasa de fallos HTTP tras 30 segundos y vigila memoria disponible; no se desactivaron thresholds para forzar llegar a 10.000.

## Resultados medidos

Latencias en milisegundos; errores en porcentaje. \`vus.max\` es el pico activo observado y \`vus_max.max\` es la capacidad/preasignación informada por k6, **no actividad real**. En los primeros transcripts la palabra «inicializados» etiqueta esta última métrica y no acredita concurrencia.

| Ejecución | VUs objetivo | Pico activo | vus_max | Duración real s | p50 ms | p90 ms | p95 ms | p99 ms | http_reqs req/s | http_req_failed % | Tramo ejecutado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
${table.join('\n')}

El escenario de 5.000 quedó bloqueado en \`setup\` (código 107): **una sola petición de preparación HTTP 503 y cero VUs activos**. Sus percentiles y req/s globales corresponden a esa petición, no a carga de 5.000 VUs; sus métricas por endpoint de carga se muestran como N/D. Los objetivos de 2.000 y 10.000 abortaron por fallos HTTP (código 99) durante la rampa, antes de completar la meseta. El humo tiene solo ocho peticiones: su p95 no es una estimación estable de capacidad.

## Umbrales y generador

CPU medida del proceso k6, normalizada sobre los 8 procesadores lógicos; no es la CPU total del equipo. Memoria es RSS y memoria libre del sistema, muestreadas aproximadamente cada tres segundos. La red no fue instrumentada a nivel de paquetes; no se afirma una causa raíz solo a partir de CPU/RAM.

| Ejecución | Pico RSS MiB | Mín. RAM libre GiB | Pico CPU k6 % | Salida k6 | Cumple SLO latencia/error | Todos los thresholds k6 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
${resources.join('\n')}

La repetición de 50 VUs con IP fijada completó el perfil y cumplió los dos SLO principales, pero falló el check de 100 % por una petición perdida. No se oculta su código 99. La campaña no se detuvo por el guardián de memoria; los abortos de carga fueron por thresholds HTTP.

## Caché, red y disponibilidad

- [Preparación y diagnóstico de conectividad](20261214-preflight.json): confirma HTTP 200, JSON paginado, \`Cache-Control: public, max-age=15, s-maxage=30, stale-while-revalidate=60\` y **HIT en ambos endpoints**. Las pruebas TCP mostraron conexiones lentas o fallidas hacia las dos IPv4 publicadas. No basta para atribuirlo exclusivamente a DNS, Windows o Cloudflare.
- La primera ejecución de 50 VUs, con DNS normal, tuvo 7,03 % de fallos; los recibidos eran status 0/timeouts, sin 5xx durante esa etapa. Como diagnóstico comparativo se fijó **104.21.20.114**, devuelta por el DNS público y comprobada mediante HTTPS. Se conservaron hostname, SNI y validación TLS; no se modificó DNS del sistema ni se usó TLS inseguro. Las ejecuciones con esa ruta no prueban por sí solas la experiencia de todos los clientes/DNS/regiones.
- Bajo carga, entre las respuestas HTTP 200 de los objetivos 2.000 y 10.000, ambos endpoints registraron HIT del 100 %. Eso **no** significa 100 % de disponibilidad: los fallos permanecen incluidos en \`http_req_failed\`. El cache HIT no basta para garantizar el SLO. Las tasas personalizadas de red y 5xx solo incluyen las iteraciones; la tasa HTTP global también incluye preparación, por lo que los denominadores difieren ligeramente.
- En el objetivo 2.000: 8,16 % de fallos de red y 0 % de 5xx entre las lecturas del escenario. Después, el catálogo respondió 503 mientras tutorías respondió 200; [sondas posteriores](20261214-after2000-health.json).
- [Diagnóstico de clave/ruta](20261214-cache-diagnostic.json): el catálogo original devolvió 503, pero una búsqueda con otra clave y \`/api/v1/listings\` sin caché devolvieron 200. Es evidencia para investigar el camino de caché/in-flight y su manejo de errores; **no demuestra una causa raíz** sin trazas del Worker y D1.
- En el objetivo 10.000: 22,84 % de fallos de red y 1,99 % de 5xx entre las lecturas del escenario. Su p95 global inferior a 500 ms no compensa 24,83 % de fallos ni acredita 10.000 VUs sostenidos. \`http_req_duration\` tampoco incluye conexión TCP/DNS; se conservan \`http_req_blocked\`, \`http_req_connecting\` y TLS en los JSON.
- [Comprobación posterior sin carga](20261214-after-load-health.json): catálogo y tutorías recuperaron HTTP 200, primero MISS y luego HIT, sin cambiar código, datos ni desplegar de nuevo. La recuperación puntual no resuelve ni descarta el fallo bajo concurrencia. [La última comprobación al cierre](20261214-final-health.json) registró ${campaign.finalHealth.probes} sondas: ${campaign.finalHealth.healthy ? 'todas HTTP 200 con JSON válido y HIT tras calentamiento' : 'se mantienen errores; revisar el JSON'}.

## Conclusión para el Informe Final

Se implementó y ejecutó la campaña k6 contra producción con exportación verificable. **Criterio 13 pendiente/no aprobado en rendimiento**: no se demostró una meseta sostenida entre 2.000 y 10.000 VUs con p95 < 500 ms y fallos < 1 %. Se identificaron timeouts de conexión, fallos 5xx y una anomalía posterior en la ruta de caché. No se atribuye una capacidad máxima absoluta al sistema a partir de esta campaña ni se extrapolan listas vacías a un catálogo universitario completo.

Para repetir: investigar las trazas del Worker/D1 y la deduplicación de cargas en caché, comprobar la conectividad desde otro generador con recursos/red monitorizados y un catálogo representativo, y volver a ejecutar los mismos thresholds y una meseta completa. La preparación y dimensionamiento de generadores se describe en la [guía oficial de pruebas grandes](https://grafana.com/docs/k6/latest/testing-guides/running-large-tests/); no se cambian límites del sistema operativo ni planes de Cloudflare automáticamente.

## Evidencias y reproducción

- [Datos consolidados e integridad SHA-256](campaign.json). Los \`*.summary.json\`, \`*.execution.json\` y \`*.console.txt\` se conservan como evidencia original; los Markdown se generan desde esos JSON sin modificar las métricas.
- Cada resumen enlazado en la tabla tiene su JSON y transcript con el mismo prefijo. El humo inicial se lanzó directamente con k6 (PowerShell devolvió 1); el resto registra el código real del proceso en \`*.execution.json\`.
- [Instrucciones y comandos reproducibles](../../tests/load/README.md#campaña-real-del-criterio-13). \`node tests/load/build-report.mjs\` regenera este documento y el consolidado sin repetir carga.
- Definiciones: [métricas de k6](https://grafana.com/docs/k6/latest/using-k6/metrics/reference/), [exportación de resúmenes](https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/).
`;
writeFileSync(directory + '/20261214-initial-report.md', text);
console.log(
  JSON.stringify(
    {
      runs: runs.length,
      requests: runs.reduce((n, r) => n + r.httpRequests, 0),
      peakActiveVus: Math.max(...runs.map((r) => r.activeVusPeak || 0)),
      verdict: campaign.verdict,
    },
    null,
    2,
  ),
);
