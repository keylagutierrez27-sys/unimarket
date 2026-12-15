import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { exportLoadSummary } from './summary.js';
const directory = 'docs/k6-results';
const prefix = process.argv[2] || '20261214-v2-';
const files = readdirSync(directory)
  .filter((f) => f.startsWith(prefix) && f.endsWith('.summary.json'))
  .sort();
const parse = (file) => JSON.parse(readFileSync(directory + '/' + file, 'utf8'));
const format = (n) => (Number.isFinite(n) ? n.toFixed(2) : 'N/D');
const runs = files.map((file) => {
  const data = parse(file),
    run = data.run;
  const regenerated = exportLoadSummary(data, run, { RUN_ID: run.runId, RESULTS_DIR: directory });
  writeFileSync(
    directory + '/' + run.runId + '.md',
    regenerated[directory + '/' + run.runId + '.md'],
  );
  const execution = parse(file.replace('.summary.json', '.execution.json'));
  const metric = (name) => data.metrics[name]?.values || {};
  const thresholdsFailed = Object.entries(data.metrics).flatMap(([name, m]) =>
    Object.entries(m.thresholds || {})
      .filter(([, t]) => !t.ok)
      .map(([condition]) => ({ name, condition })),
  );
  const peak = Math.max(metric('vus').max || 0, ...execution.samples.map((s) => s.activeVus || 0));
  const fullHold =
    !run.smoke &&
    metric('steady_offset_seconds').max >= run.holdSeconds - 3 &&
    metric('steady_active_vus').max >= run.requestedVus;
  const completed =
    [0, 99].includes(execution.exitCode) &&
    !execution.stopReason &&
    peak >= run.requestedVus &&
    (run.smoke || fullHold);
  const endpoints = Object.fromEntries(
    ['catalog', 'catalog_search', 'tutoring_offers', 'auth_session'].map((e) => [
      e,
      {
        latency:
          metric('endpoint_requests{endpoint:' + e + '}').count > 0
            ? metric('http_req_duration{endpoint:' + e + '}')
            : {},
        failed:
          metric('endpoint_requests{endpoint:' + e + '}').count > 0
            ? metric('http_req_failed{endpoint:' + e + '}')
            : {},
        statuses: Object.fromEntries(
          ['0', '429', '503'].map((s) => [
            s,
            metric('response_status{endpoint:' + e + ',status:' + s + '}').count || 0,
          ]),
        ),
        requests: metric('endpoint_requests{endpoint:' + e + '}'),
        hit:
          metric('endpoint_requests{endpoint:' + e + '}').count > 0
            ? metric('edge_cache_hit{endpoint:' + e + '}')
            : {},
        steadyLatency: metric('steady_req_duration{endpoint:' + e + '}'),
        steadyFailed: metric('steady_req_failed{endpoint:' + e + '}'),
      },
    ]),
  );
  return {
    runId: run.runId,
    requestedVus: run.requestedVus,
    smoke: run.smoke,
    peak,
    fullHold,
    completed,
    passed: completed && execution.exitCode === 0 && thresholdsFailed.length === 0,
    exitCode: execution.exitCode,
    elapsedSeconds: data.state.testRunDurationMs / 1000,
    latency: metric('http_req_duration'),
    failed: metric('http_req_failed'),
    requests: metric('http_reqs'),
    vusMax: metric('vus_max').max,
    serverErrors: metric('server_errors'),
    networkErrors: metric('network_errors'),
    steadyLatency: metric('steady_reqs').count > 0 ? metric('steady_req_duration') : {},
    steadyFailed: metric('steady_reqs').count > 0 ? metric('steady_req_failed') : {},
    steadyRequests: metric('steady_reqs'),
    steadyOffset: metric('steady_reqs').count > 0 ? metric('steady_offset_seconds') : {},
    steadyVus: metric('steady_reqs').count > 0 ? metric('steady_active_vus') : {},
    endpoints,
    thresholdsFailed,
    resources: {
      peakRssBytes: Math.max(0, ...execution.samples.map((s) => s.memoryBytes || 0)),
      minFreeBytes: Math.min(...execution.samples.map((s) => s.freeMemoryBytes)),
      stopReason: execution.stopReason,
    },
  };
});
const accredited = [2000, 5000, 10000].every((target) =>
  runs.some((r) => r.requestedVus === target && r.passed),
);
const evidenceFiles = readdirSync(directory).filter(
  (f) => f.startsWith(prefix) && /\.(json|console\.txt)$/.test(f),
);
const manifest = Object.fromEntries(
  evidenceFiles.map((f) => [
    f,
    createHash('sha256')
      .update(readFileSync(directory + '/' + f))
      .digest('hex'),
  ]),
);
const campaign = {
  baseUrl: 'https://unimarket.unimarket-unsch.workers.dev',
  generatedAtUtc: new Date().toISOString(),
  accredited,
  runs,
  sha256: manifest,
};
writeFileSync(directory + '/mixed-campaign.json', JSON.stringify(campaign, null, 2) + '\n');
const lines = [
  '# Criterio 13 — Repetición de carga en producción',
  '',
  '**Resultado: ' +
    (accredited
      ? 'ACREDITADO para el perfil y entorno medidos.'
      : 'NO ACREDITADO: no se completaron todos los escalones dentro de los umbrales.') +
    '**',
  '',
  'Origen: https://unimarket.unimarket-unsch.workers.dev. Las fechas exactas UTC están en cada evidencia; fecha local America/Lima. No se sustituyen ni ocultan los ensayos fallidos de la [campaña inicial](20261214-initial-report.md).',
  '',
  '## Método y correcciones',
  '',
  'Caché pública en memoria (20 s, LRU acotada), Edge Cache, claves canónicas, revisión D1 amortizada y reintentos de 50/100/150 ms solo ante bloqueo/sobrecarga explícita. No se comparten promesas de I/O entre invocaciones. Invalidación local inmediata; otros isolates pueden tardar hasta 20 s. [Diseño y límites](../k6-cache-hardening.md).',
  '',
  'Perfil mixto: 45 % catálogo, 25 % búsqueda, 20 % tutorías y 10 % sesión autenticada, con dos cuentas técnicas reutilizadas. Preparación secuencial fuera de k6; setup verifica sesiones y calienta URLs sin registros/logins masivos. Calentamiento de 20 VUs / 10 s, rampa de 2 min, meseta de 2 min y bajada de 30 s; pausa aleatoria 1–3 s por acción. VUs no equivalen a req/s ni a solicitudes simultáneas.',
  '',
  'Umbrales sin rebaja: p95 < 500 ms y fallos HTTP < 1 %, globales, por endpoint y durante meseta. Checks > 99 % y contratos válidos en el 100 % de HTTP 200; el perfil histórico exigía checks 100 %. Timeout 20 s. Aborto por 5xx desde 30 s y por fallos HTTP desde 160 s; todos los errores tempranos se conservan en las métricas finales.',
  '',
  'La campaña principal utiliza DNS normal con `--dns-policy preferIPv6`, sin fijar IP ni cambiar el DNS del sistema. Los humos IPv4 fallidos también se conservan. Un HIT lógico puede provenir de memoria o Edge (`X-Cache-Layer` los distingue); no presentar esa tasa como accesos exclusivos a Cache API.',
  '',
  '## Resultados globales (incluyen setup, calentamiento y rampa)',
  '',
  '| Ensayo | Pico activo | vus_max | Duración s | p50 ms | p90 ms | p95 ms | p99 ms | req/s | Fallos % | Resultado |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ...runs.map(
    (r) =>
      '| [' +
      r.runId +
      '](' +
      r.runId +
      '.md) | ' +
      [
        r.peak,
        r.vusMax,
        format(r.elapsedSeconds),
        format(r.latency['p(50)'] ?? r.latency.med),
        format(r.latency['p(90)']),
        format(r.latency['p(95)']),
        format(r.latency['p(99)']),
        format(r.requests.rate),
        format(r.failed.rate * 100),
        r.passed ? 'CUMPLE' : 'NO CUMPLE',
      ].join(' | ') +
      ' |',
  ),
  '',
  'Los percentiles de `http_req_duration` no incluyen DNS, conexión TCP ni TLS; los tiempos de conexión y bloqueo siguen en los JSON. Un 0 ms en una petición sin respuesta no significa una respuesta instantánea. Las filas con cero VUs activos son solo setup, no mediciones de concurrencia.',
  '',
  '## Meseta y errores',
  '',
  '| VUs objetivo | Meseta completa | VUs meseta máx. | Meseta registrada hasta s | p95 meseta ms | Fallos meseta % | 5xx global % | Red status 0 % | Salida k6 |',
  '| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...runs
    .filter((r) => !r.smoke)
    .map(
      (r) =>
        '| ' +
        [
          r.requestedVus,
          r.fullHold ? 'Sí' : 'No',
          r.steadyVus.max ?? 'N/D',
          format(r.steadyOffset.max),
          format(r.steadyLatency['p(95)']),
          format(r.steadyFailed.rate * 100),
          format(r.serverErrors.rate * 100),
          format(r.networkErrors.rate * 100),
          r.exitCode,
        ].join(' | ') +
        ' |',
    ),
  '',
  '## Endpoints por ensayo',
  '',
  '| Ensayo | Endpoint | Peticiones de carga | p95 ms | Fallos % | HIT entre HTTP 200 % |',
  '| --- | --- | ---: | ---: | ---: | ---: |',
  ...runs.flatMap((r) =>
    Object.entries(r.endpoints).map(
      ([e, m]) =>
        '| ' +
        [
          r.runId,
          e,
          m.requests.count ?? 0,
          format(m.latency['p(95)']),
          format(m.failed.rate * 100),
          format(m.hit.rate * 100),
        ].join(' | ') +
        ' |',
    ),
  ),
  '',
  '## Códigos de error por endpoint',
  '',
  '| Ensayo | Endpoint | status 0 | HTTP 429 | HTTP 503 |',
  '| --- | --- | ---: | ---: | ---: |',
  ...runs.flatMap((r) =>
    Object.entries(r.endpoints).map(
      ([e, m]) =>
        '| ' +
        [r.runId, e, m.statuses['0'], m.statuses['429'], m.statuses['503']].join(' | ') +
        ' |',
    ),
  ),
  '',
  '## Bloqueo externo confirmado: Error 1027',
  '',
  'La prueba de 2 000 VUs completó su meseta y todos los umbrales. Durante la rampa de 5 000, Cloudflare empezó a responder HTTP 429 en HTML: **Error 1027, cuota diaria del plan agotada**. Se detuvo manualmente mediante el API local de k6 (salida 103; [evento de control](20261214-v2-control-events.json)). No llegó a 5 000 VUs ni ejecutó meseta. El intento de 10 000 recibió 429 en la primera comprobación de sesión de setup (salida 107, cero VUs activos); no representa carga de 10 000.',
  '',
  'La [sonda exacta](20261214-v2-edge-rejection.json) registra status, Content-Type, título y código 1027 sin guardar datos privados. La [documentación oficial de Cloudflare](https://developers.cloudflare.com/workers/platform/limits/#daily-requests) asocia ese error al límite diario de 100 000 peticiones de Workers Free, con reinicio a las 00:00 UTC. La caché dentro del Worker reduce lecturas D1, pero no evita que cada invocación pública cuente para esa cuota. No se diagnosticó este 429 como SQLITE_BUSY ni como rate-limit de login.',
  '',
  'El script final aborta inmediatamente ante HTML 429 con Error 1027. Se comprobó con el ensayo `20261214-v2-quota-guard` (salida 108 en setup), sin continuar carga. Para terminar la acreditación se necesita cuota de Workers suficiente para los dos perfiles restantes y repetirlos completos con los mismos SLO; no se cambiaron facturación ni límites del plan. Esperar un reinicio diario puede restaurar servicio, pero no garantiza cuota para una prueba de 10 000 VUs sostenidos.',
  '',
  'La [salud al cierre](20261214-v2-final-health.json) conserva la respuesta real posterior al bloqueo. La aplicación puede seguir rechazando peticiones mientras esa cuota permanezca agotada; no presentar el despliegue como disponible basándose solo en el ensayo aprobado anterior.',
  '',
  '## Alcance y reproducibilidad',
  '',
  'El JSON consolidado [mixed-campaign.json](mixed-campaign.json) conserva métricas, umbrales incumplidos y SHA-256 de cada evidencia. Cada ensayo incluye `.summary.json` original de k6, `.execution.json` (comando, versiones y recursos), `.console.txt` y Markdown. Un `vus_max` preasignado no acredita concurrencia activa. El criterio exige meseta completa y todos los umbrales, no solo un pico.',
  '',
  'Generador único Windows / i7-1065G7 / 8 procesadores lógicos / 15,79 GiB RAM. Los archivos de ejecución registran consumo real y la IP fijada si se usó. No extrapolar a otras regiones, una población de 10 000 sesiones únicas, escrituras masivas ni un catálogo grande. El conjunto de datos observado y la salud posterior están en las evidencias de preflight/health. Dos cuentas técnicas permanecen para reproducir la prueba; sus credenciales están ignoradas por Git.',
  '',
  'Comandos: [tests/load/README.md](../../tests/load/README.md#repetición-mixta-v2-caché-y-sesiones-reales). Regenerar este informe sin repetir carga: `node tests/load/build-mixed-report.mjs ' +
    prefix +
    '`.',
  '',
];
writeFileSync(directory + '/README.md', lines.join('\n'));
console.log(
  JSON.stringify({
    accredited,
    runs: runs.map((r) => ({ id: r.runId, passed: r.passed, peak: r.peak })),
  }),
);
