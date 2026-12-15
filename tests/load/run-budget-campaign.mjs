import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
const base = process.env.BASE_URL;
if (!base || !/^https:\/\/[^/?#\s]+$/.test(base))
  throw new Error('BASE_URL HTTPS explícito requerido.');
const id = process.argv[2];
if (!/^[a-zA-Z0-9_-]+$/.test(id || '')) throw new Error('Identificador nuevo requerido.');
const dir = 'docs/k6-results';
mkdirSync(dir, { recursive: true });
const path = dir + '/' + id + '-budget.json';
if (existsSync(path))
  throw new Error('Ese identificador ya existe: no sobrescribir ni duplicar carga.');
const campaign = {
  baseUrl: base,
  startedAtUtc: new Date().toISOString(),
  maxCombinedRequests: 55000,
  warmup: { seconds: 5, vus: 15 },
  rampSeconds: 15,
  holdSeconds: 15,
  downSeconds: 5,
  sleepSeconds: [10, 12],
  publicPercent: 95,
  authenticatedPercent: 5,
  // Integer caps: 4 requests for first half of VUs, 3 for remaining half.
  loadRequestCaps: { 5000: 17500, 10000: 35000 },
  setupMaxPerRun: 11,
  reservedControlRequests: 100,
  maxCampaignRequests: 52622,
  runs: [],
  status: 'PREFLIGHT',
};
const save = () => writeFileSync(path, JSON.stringify(campaign, null, 2) + '\n');
save();
const run = (args) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { windowsHide: true, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => resolve(code));
  });
try {
  // Single GET after the explicitly requested curl HEAD. No auth, warmup or VU starts if blocked.
  const response = await fetch(base + '/api/v1/catalog', { signal: AbortSignal.timeout(12000) });
  const body = await response.text();
  campaign.preflight = {
    atUtc: new Date().toISOString(),
    status: response.status,
    cfRay: response.headers.get('cf-ray'),
    contentType: response.headers.get('content-type'),
    error1027: /Error\s*1027/i.test(body),
    cacheLayer: response.headers.get('x-cache-layer'),
  };
  save();
  if (!response.ok || !Array.isArray(JSON.parse(body).items))
    throw new Error('Catálogo no disponible: no iniciar carga.');
  const poolPath = '.wrangler/k6-auth-pool.json';
  if (!existsSync(poolPath))
    throw new Error('Falta pool existente; no crear cuentas en esta campaña.');
  const pool = JSON.parse(readFileSync(poolPath, 'utf8'));
  if (
    pool.baseUrl !== base ||
    pool.accounts?.length !== 2 ||
    pool.accounts.some((a) => !a.registered)
  )
    throw new Error('Se requieren las dos cuentas técnicas existentes del mismo origen.');
  if (pool.accounts.some((a) => !a.cookie || Date.parse(a.expiresAt) < Date.now() + 600000)) {
    if ((await run(['tests/load/prepare-auth-pool.mjs'])) !== 0)
      throw new Error('No se pudo renovar el pool secuencialmente.');
  }
  for (const target of [5000, 10000]) {
    const runId = id + '-' + target;
    const item = {
      target,
      runId,
      reservedRequests: target * 3.5 + 11,
      startedAtUtc: new Date().toISOString(),
    };
    campaign.runs.push(item);
    campaign.status = 'RUNNING';
    save();
    item.exitCode = await run([
      'tests/load/run-load.mjs',
      '--budget',
      '--vus',
      String(target),
      '--dns-policy',
      'preferIPv6',
      '--run-id',
      runId,
    ]);
    item.finishedAtUtc = new Date().toISOString();
    const summary = JSON.parse(readFileSync(dir + '/' + runId + '.summary.json', 'utf8'));
    const metric = (name) => summary.metrics[name]?.values || {};
    item.httpRequests = metric('http_reqs').count || 0;
    item.activePeak = metric('vus').max || 0;
    item.passed =
      item.exitCode === 0 &&
      item.activePeak >= target &&
      metric('steady_offset_seconds').max >= 14 &&
      metric('steady_active_vus').max >= target &&
      summary.state.testRunDurationMs >= 40000 &&
      Object.values(summary.metrics).every((m) =>
        Object.values(m.thresholds || {}).every((t) => t.ok),
      );
    save();
    if (item.httpRequests > item.reservedRequests || !item.passed)
      throw new Error('Ensayo incompleto/fallido: detener escalada y revisar evidencia.');
    if (target === 5000) await new Promise((resolve) => setTimeout(resolve, 10000));
  }
  campaign.actualLoadAndSetupRequests = campaign.runs.reduce((sum, r) => sum + r.httpRequests, 0);
  campaign.status = 'PASSED';
} catch (error) {
  campaign.status = 'BLOCKED_OR_FAILED';
  campaign.reason = String(error.message);
  process.exitCode = 1;
} finally {
  campaign.finishedAtUtc = new Date().toISOString();
  save();
  console.log(JSON.stringify({ evidence: path, status: campaign.status, reason: campaign.reason }));
  const reportCode = await run(['tests/load/build-budget-report.mjs', id]);
  if (reportCode !== 0) process.exitCode = reportCode;
}
