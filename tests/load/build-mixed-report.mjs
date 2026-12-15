import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
    execution.exitCode === 0 &&
    !execution.stopReason &&
    peak >= run.requestedVus &&
    (run.smoke || fullHold);
  const endpoints = Object.fromEntries(
    ['catalog', 'catalog_search', 'tutoring_offers', 'auth_session'].map((e) => [
      e,
      {
        latency: metric('http_req_duration{endpoint:' + e + '}'),
        failed: metric('http_req_failed{endpoint:' + e + '}'),
        statuses: Object.fromEntries(
          ['0', '429', '503'].map((s) => [
            s,
            metric('response_status{endpoint:' + e + ',status:' + s + '}').count || 0,
          ]),
        ),
        requests: metric('endpoint_requests{endpoint:' + e + '}'),
        hit: metric('edge_cache_hit{endpoint:' + e + '}'),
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
    passed: completed && thresholdsFailed.length === 0,
    exitCode: execution.exitCode,
    elapsedSeconds: data.state.testRunDurationMs / 1000,
    latency: metric('http_req_duration'),
    failed: metric('http_req_failed'),
    requests: metric('http_reqs'),
    vusMax: metric('vus_max').max,
    serverErrors: metric('server_errors'),
    networkErrors: metric('network_errors'),
    steadyLatency: metric('steady_req_duration'),
    steadyFailed: metric('steady_req_failed'),
    steadyRequests: metric('steady_reqs'),
    steadyOffset: metric('steady_offset_seconds'),
    steadyVus: metric('steady_active_vus'),
    endpoints,
    thresholdsFailed,
    resources: {
      peakRssBytes: Math.max(0, ...execution.samples.map((s) => s.rssBytes || 0)),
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
