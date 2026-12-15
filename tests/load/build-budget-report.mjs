import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = 'docs/k6-results';
const id = process.argv[2];
if (!/^[a-zA-Z0-9_-]+$/.test(id || '')) throw new Error('Identificador requerido.');
const campaign = JSON.parse(readFileSync(dir + '/' + id + '-budget.json', 'utf8'));
const baselineFile = '20261214-v2-2000.summary.json';
const baseline = JSON.parse(readFileSync(dir + '/' + baselineFile, 'utf8'));
const summarize = (data, exitCode, label) => {
  const m = (name) => data.metrics[name]?.values || {};
  const peak = m('vus').max || 0;
  const passed =
    exitCode === 0 &&
    peak >= data.run.requestedVus &&
    m('steady_active_vus').max >= data.run.requestedVus &&
    m('steady_offset_seconds').max >= data.run.holdSeconds - 1 &&
    data.state.testRunDurationMs >=
      (data.run.warmupSeconds +
        parseInt(data.run.rampUp) * (data.run.rampUp.endsWith('m') ? 60 : 1) +
        data.run.holdSeconds) *
        1000 &&
    Object.values(data.metrics).every((metric) =>
      Object.values(metric.thresholds || {}).every((t) => t.ok),
    );
  return {
    runId: data.run.runId,
    target: data.run.requestedVus,
    profile: label,
    peak,
    holdSeconds: data.run.holdSeconds,
    latency: m('http_req_duration'),
    requests: m('http_reqs'),
    failed: m('http_req_failed'),
    steadyLatency: m('steady_req_duration'),
    steadyFailed: m('steady_req_failed'),
    passed,
    exitCode,
  };
};
const baselineExecution = JSON.parse(
  readFileSync(dir + '/20261214-v2-2000.execution.json', 'utf8'),
);
const results = [summarize(baseline, baselineExecution.exitCode, '90/10; pausa 1–3 s')];
for (const run of campaign.runs) {
  const file = dir + '/' + run.runId + '.summary.json';
  if (existsSync(file))
    results.push(
      summarize(JSON.parse(readFileSync(file, 'utf8')), run.exitCode, '95/5; pausa 10–12 s'),
    );
}
const actualRequests = campaign.runs.reduce((sum, r) => sum + (r.httpRequests || 0), 0);
const accredited =
  campaign.status === 'PASSED' &&
  actualRequests < 55000 &&
  [2000, 5000, 10000].every((t) => results.some((r) => r.target === t && r.passed));
const evidence = [
  id + '-budget.json',
  baselineFile,
  ...campaign.runs
    .flatMap((r) => [
      r.runId + '.summary.json',
      r.runId + '.execution.json',
      r.runId + '.console.txt',
    ])
    .filter((f) => existsSync(dir + '/' + f)),
];
const report = {
  generatedAtUtc: new Date().toISOString(),
  accredited,
  actualNewTestRequests: actualRequests,
  maxCampaignRequests: campaign.maxCampaignRequests,
  campaign,
  results,
  sha256: Object.fromEntries(
    evidence.map((f) => [
      f,
      createHash('sha256')
        .update(readFileSync(dir + '/' + f))
        .digest('hex'),
    ]),
  ),
};
writeFileSync(dir + '/' + id + '-consolidated.json', JSON.stringify(report, null, 2) + '\n');
const n = (value) => (Number.isFinite(value) ? value.toFixed(2) : 'N/D');
const lines = [
  '# Criterio 13 — Escenarios de carga en producción',
  '',
  '**Estado: ' +
    (accredited
      ? 'ACREDITADO para los perfiles y ventanas medidos.'
      : 'PENDIENTE: solo 2.000 VUs acreditados; faltan ensayos válidos de 5.000 y 10.000.') +
    '**',
  '',
  'Origen: https://unimarket.unimarket-unsch.workers.dev. [Campaña y precomprobación](' +
    id +
    '-budget.json).',
  '',
  '| VUs objetivo | Pico real | Meseta prevista | p50 ms | p90 ms | p95 ms | p99 ms | req/s global | Fallos % | Estado |',
  '| ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ...[2000, 5000, 10000].map((target) => {
    const r = results.find((row) => row.target === target);
    return r
      ? '| ' +
          [
            target,
            r.peak,
            r.holdSeconds + ' s',
            n(r.latency['p(50)'] ?? r.latency.med),
            n(r.latency['p(90)']),
            n(r.latency['p(95)']),
            n(r.latency['p(99)']),
            n(r.requests.rate),
            n(r.failed.rate * 100),
            r.passed ? 'APROBADO' : 'NO APROBADO',
          ].join(' | ') +
          ' |'
      : '| ' + target + ' | N/D | 15 s | N/D | N/D | N/D | N/D | N/D | N/D | NO EJECUTADO |';
  }),
  '',
  '## Presupuesto y alcance',
  '',
  'Nuevos perfiles: 15 VUs / 5 s de calentamiento, 15 s de subida, 15 s de meseta y 5 s de bajada; pausa aleatoria 10–12 s por petición. El 95 % del tráfico corresponde a catálogo, búsqueda y tutorías públicas; el 5 % a GET de sesión con dos tokens reutilizables, sin cachear datos privados. No hay registros/logins paralelos.',
  '',
  'Tope independiente del tiempo: primera mitad de VUs hasta cuatro GETs, segunda mitad hasta tres. Máximo 17.500 + 35.000 = 52.500 GETs de carga; setup hasta 11 GETs por ensayo y reserva de 100 peticiones de control: **52.622 < 55.000**. Los VUs que consumen su asignación permanecen pensando hasta finalizar su etapa; no emiten más HTTP. El presupuesto limita esta campaña, no el tráfico ajeno de la cuenta.',
  '',
  'La meseta de 2.000 duró 120 s y usó mezcla 90/10. Las pruebas nuevas tienen 15 s y 95/5 por solicitud expresa del usuario: no son comparaciones idénticas ni certifican 10.000 VUs durante dos minutos. VUs activos incluyen tiempo de espera; no equivalen a peticiones simultáneas ni a req/s. Se conservan p95 < 500 ms y errores HTTP < 1 % globales, por endpoint y por meseta; HIT público > 95 % en el perfil nuevo.',
  '',
  '## Estado observado',
  '',
  'Campaña: `' +
    campaign.status +
    '`; precomprobación: HTTP ' +
    (campaign.preflight?.status ?? 'N/D') +
    ', Error 1027: ' +
    (campaign.preflight?.error1027 ? 'sí' : 'no registrado') +
    ', UTC `' +
    (campaign.preflight?.atUtc ?? campaign.startedAtUtc) +
    '`.',
  '',
  ...(campaign.reason ? ['Motivo: ' + campaign.reason, ''] : []),
  'Con HTTP 429 / Error 1027 no se lanzan VUs, renovaciones de sesión ni el segundo escenario. Cloudflare reinicia la cuota a las **00:00 UTC (19:00 en America/Lima)**, no a medianoche local. [Límites oficiales](https://developers.cloudflare.com/workers/platform/limits/#daily-requests). El paso de fecha local no garantiza cuota disponible. No se atribuye un resultado de setup a una carga de 5.000/10.000.',
  '',
  'Peticiones de carga/setup medidas en los ensayos nuevos: **' +
    actualRequests +
    '** (la precomprobación no es un ensayo). Las evidencias históricas, incluidos los fallos anteriores, permanecen en el [informe v2](20261214-v2-report.md) y la [campaña inicial](20261214-initial-report.md).',
  '',
  '## Reproducción e integridad',
  '',
  'Ejecutar una sola campaña con identificador nuevo: `BASE_URL` explícito y `node tests/load/run-budget-campaign.mjs <identificador>`. El ejecutor comprueba catálogo, reutiliza el pool local, corre 5.000, espera 10 s y corre 10.000 solo si el primer ensayo pasa. No sobrescribir identificadores ni repetir carga para consumir el saldo restante. [Instrucciones](../../tests/load/README.md#perfil-acotado-budget-v3).',
  '',
  'Regenerar informe sin HTTP: `node tests/load/build-budget-report.mjs ' +
    id +
    '`. [Consolidado JSON y SHA-256](' +
    id +
    '-consolidated.json). La acreditación se calcula desde métricas y salidas reales; no se fija manualmente.',
  '',
];
if (!existsSync(dir + '/20261214-v2-report.md'))
  writeFileSync(dir + '/20261214-v2-report.md', readFileSync(dir + '/README.md'));
writeFileSync(dir + '/README.md', lines.join('\n'));
console.log(JSON.stringify({ accredited, measuredNewRequests: actualRequests }));
