import http from 'k6/http';
import execution from 'k6/execution';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Rate, Trend, Counter, Gauge } from 'k6/metrics';
import { exportLoadSummary } from './summary.js';
const base = (__ENV.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const budget = __ENV.PROFILE === 'budget-v3';
const smoke = __ENV.SMOKE === '1',
  total = smoke ? 20 : Number(__ENV.VUS || 2000);
if (!/^https?:\/\/[^/?#\s]+$/.test(base) || !Number.isInteger(total) || total < 20 || total > 10000)
  throw new Error('BASE_URL/VUS inválidos');
const seconds = (value) => {
  const m = /^(\d+)(s|m)$/.exec(value);
  if (!m) throw new Error('Usa duración en s o m');
  return Number(m[1]) * (m[2] === 'm' ? 60 : 1);
};
const ramp = __ENV.RAMP_UP || '2m',
  hold = __ENV.HOLD || '2m',
  down = __ENV.RAMP_DOWN || '30s';
const warmVus = budget ? 15 : 20;
if (budget && !smoke && (ramp !== '15s' || hold !== '15s' || down !== '5s'))
  throw new Error('budget-v3 requiere etapas 15s/15s/5s.');
const warmSeconds = budget ? 5 : 10,
  rampSeconds = smoke ? 0 : seconds(ramp),
  holdSeconds = smoke ? 0 : seconds(hold);
const targetIp = __ENV.TARGET_IP || '';
if (targetIp && !/^\d{1,3}(\.\d{1,3}){3}$/.test(targetIp)) throw new Error('TARGET_IP inválida');
if (!__ENV.AUTH_POOL_FILE)
  throw new Error('Prepara AUTH_POOL_FILE: no se crean cuentas dentro de k6.');
const pool = new SharedArray('technical-auth-pool', () => {
  const data = JSON.parse(open(__ENV.AUTH_POOL_FILE));
  if (data.baseUrl !== base || !data.accounts?.length)
    throw new Error('Pool no válido para BASE_URL');
  return data.accounts.map((a) => ({ cookie: a.cookie, userId: a.userId, expiresAt: a.expiresAt }));
});
const hit = new Rate('edge_cache_hit'),
  server = new Rate('server_errors'),
  network = new Rate('network_errors');
const validPayload = new Rate('successful_payload_valid');
const steadyDuration = new Trend('steady_req_duration', true),
  steadyFailed = new Rate('steady_req_failed');
const steadyReqs = new Counter('steady_reqs'),
  steadyOffset = new Gauge('steady_offset_seconds'),
  steadyVus = new Gauge('steady_active_vus');
const endpoints = ['catalog', 'catalog_search', 'tutoring_offers', 'auth_session'];
const scenario = {
  executor: 'ramping-vus',
  exec: 'mixedNavigation',
  startVUs: warmVus,
  stages: smoke
    ? [
        { duration: warmSeconds + 's', target: warmVus },
        { duration: '2s', target: 0 },
      ]
    : [
        { duration: warmSeconds + 's', target: warmVus },
        { duration: ramp, target: total },
        { duration: hold, target: total },
        { duration: down, target: 0 },
      ],
  gracefulRampDown: '20s',
  gracefulStop: '20s',
};
const endpointReqs = new Counter('endpoint_requests');
const statuses = new Counter('response_status');
const thresholds = {
  http_req_duration: ['p(95)<500'],
  http_req_failed: [
    {
      threshold: 'rate<0.01',
      abortOnFail: __ENV.ABORT_ON_ERRORS === '1',
      delayAbortEval: warmSeconds + rampSeconds + 30 + 's',
    },
  ],
  // Align HTTP tolerance with <1%; every successful response must still satisfy its schema.
  checks: ['rate>0.99'],
  successful_payload_valid: ['rate==1'],
  server_errors: [
    { threshold: 'rate<0.01', abortOnFail: __ENV.ABORT_ON_ERRORS === '1', delayAbortEval: '30s' },
  ],
};
for (const endpoint of endpoints) {
  thresholds['http_req_duration{endpoint:' + endpoint + '}'] = ['p(95)<500'];
  thresholds['http_req_failed{endpoint:' + endpoint + '}'] = ['rate<0.01'];
  thresholds['endpoint_requests{endpoint:' + endpoint + '}'] = ['count>0'];
  for (const status of ['0', '429', '503'])
    thresholds['response_status{endpoint:' + endpoint + ',status:' + status + '}'] = ['count>=0'];
}
for (const endpoint of endpoints.slice(0, 3))
  thresholds['edge_cache_hit{endpoint:' + endpoint + '}'] = [budget ? 'rate>0.95' : 'rate>=0'];
if (!smoke) {
  thresholds.steady_req_duration = ['p(95)<500'];
  thresholds.steady_req_failed = ['rate<0.01'];
  thresholds.steady_reqs = ['count>0'];
  for (const endpoint of endpoints) {
    thresholds['steady_req_duration{endpoint:' + endpoint + '}'] = ['p(95)<500'];
    thresholds['steady_req_failed{endpoint:' + endpoint + '}'] = ['rate<0.01'];
  }
}
export const options = {
  hosts: targetIp ? { [base.replace(/^https?:\/\//, '').split(':')[0]]: targetIp } : {},
  scenarios: { mixed_navigation: scenario },
  thresholds,
  setupTimeout: '90s',
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(50)', 'p(90)', 'p(95)', 'p(99)'],
};
http.setResponseCallback(http.expectedStatuses(200));
function request(path, endpoint, account, phase) {
  const response = http.get(base + '/api/v1' + path, {
    headers: { Accept: 'application/json', ...(account ? { Cookie: account.cookie } : {}) },
    tags: { endpoint, name: endpoint, phase },
    redirects: 0,
    timeout: '20s',
  });
  if (response.status === 429 && /Error\s*1027/i.test(response.body || ''))
    execution.test.abort(
      'Cloudflare Error 1027: cuota diaria del plan agotada. No continuar ni escalar carga.',
    );
  let data;
  try {
    data = response.json();
  } catch {
    data = null;
  }
  const valid = account
    ? !!data?.user &&
      data.user.id === account.userId &&
      response.headers['Cache-Control'] === 'no-store'
    : Array.isArray(data?.items) && !!data?.pagination;
  check(
    response,
    {
      [endpoint + ': HTTP 200']: (r) => r.status === 200,
      [endpoint + ': contrato válido en HTTP 200']: (r) => r.status !== 200 || valid,
    },
    { endpoint, phase },
  );
  if (response.status === 200) validPayload.add(valid, { endpoint, phase });
  if (phase !== 'setup') {
    endpointReqs.add(1, { endpoint });
    statuses.add(1, { endpoint, status: String(response.status) });
    server.add(response.status >= 500, { endpoint, phase });
    network.add(response.status === 0, { endpoint, phase });
    if (!account && response.status === 200)
      hit.add(response.headers['X-Edge-Cache'] === 'HIT', { endpoint });
    if (phase === 'steady') {
      steadyDuration.add(response.timings.duration, { endpoint });
      steadyFailed.add(response.status !== 200 || !valid, { endpoint });
      steadyReqs.add(1, { endpoint });
      steadyOffset.add(
        (Date.now() - execution.scenario.startTime) / 1000 - warmSeconds - rampSeconds,
      );
      steadyVus.add(execution.instance.vusActive);
    }
  }
  return response.status === 200 && valid;
}
export function setup() {
  for (const account of pool) {
    if (
      !account.cookie ||
      Date.parse(account.expiresAt) <
        Date.now() + (warmSeconds + rampSeconds + holdSeconds + seconds(down) + 90) * 1000
    )
      throw new Error('Pool expirado: preparar fuera de k6.');
    if (!request('/auth/session', 'setup_auth', account, 'setup'))
      throw new Error(
        'Sesión técnica no disponible en setup; revisar métricas HTTP. No se inició carga.',
      );
    sleep(0.2);
  }
  for (const [path, endpoint] of [
    ['/catalog?page=1&pageSize=20', 'setup_catalog'],
    ['/catalog?q=libro&type=PRODUCT&page=1&pageSize=20', 'setup_search'],
    ['/tutoring/offers?page=1&pageSize=20', 'setup_tutoring'],
  ]) {
    let ready = false;
    for (let attempt = 0; attempt < 3 && !ready; attempt++) {
      ready = request(path, endpoint, null, 'setup');
      if (!ready) sleep(0.2 * (attempt + 1));
    }
    if (!ready) throw new Error('Preparación pública no disponible: ' + endpoint);
  }
}
function run(path, endpoint, account) {
  const elapsed = (Date.now() - execution.scenario.startTime) / 1000;
  const phase =
    elapsed < warmSeconds
      ? 'warmup'
      : elapsed < warmSeconds + rampSeconds
        ? 'ramp'
        : elapsed < warmSeconds + rampSeconds + holdSeconds
          ? 'steady'
          : 'down';
  request(path, endpoint, account, phase);
  sleep(budget ? 10 + Math.random() * 2 : 1 + Math.random() * 2);
}
export function catalog() {
  run('/catalog?page=1&pageSize=20', 'catalog');
}
export function search() {
  run('/catalog?q=libro&type=PRODUCT&page=1&pageSize=20', 'catalog_search');
}
export function tutoring() {
  run('/tutoring/offers?page=1&pageSize=20', 'tutoring_offers');
}
export function authenticated() {
  run('/auth/session', 'auth_session', pool[(execution.vu.idInTest - 1) % pool.length]);
}
export function mixedNavigation() {
  // Deterministic hard cap, local to each VU: first half <=4 GETs, second half <=3.
  // Sum <= 3.5 * target, independent of timing, connection retries or graceful stop.
  if (budget && __ITER >= (execution.vu.idInTest <= total / 2 ? 4 : 3)) {
    const end = warmSeconds + rampSeconds + holdSeconds + seconds(down);
    sleep(Math.max(1, end - (Date.now() - execution.scenario.startTime) / 1000 + 1));
    return;
  }
  const slot = execution.scenario.iterationInInstance % 20;
  if (slot < 9) catalog();
  else if (slot < 14) search();
  else if (slot < (budget ? 19 : 18)) tutoring();
  else authenticated();
}
export function handleSummary(data) {
  return exportLoadSummary(data, {
    baseUrl: base,
    targetIp: targetIp || null,
    smoke,
    requestedVus: total,
    rampUp: smoke ? '0s' : ramp,
    hold: smoke ? '0s' : hold,
    rampDown: smoke ? '2s' : down,
    pacingSeconds: budget ? '10–12' : '1–3',
    model: budget ? 'budget-v3' : 'mixed-v2',
    maxLoadRequests: budget ? total * 3.5 : null,
    warmupSeconds: warmSeconds,
    warmupVus: warmVus,
    requestMixPercent: {
      catalog: 45,
      catalog_search: 25,
      tutoring_offers: budget ? 25 : 20,
      auth_session: budget ? 5 : 10,
    },
    authPoolSize: pool.length,
    holdSeconds,
  });
}
