import { Rate } from 'k6/metrics';
import { exportLoadSummary } from './summary.js';
import http from 'k6/http';
import { check, sleep } from 'k6';
const base = (__ENV.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const smoke = __ENV.SMOKE === '1';
const targetIp = __ENV.TARGET_IP || '';
if (
  targetIp &&
  (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(targetIp) || targetIp.split('.').some((n) => Number(n) > 255))
)
  throw new Error('TARGET_IP debe ser IPv4 válida.');
const rampUp = __ENV.RAMP_UP || '1m';
const hold = __ENV.HOLD || '2m';
const rampDown = __ENV.RAMP_DOWN || '30s';
const cacheHit = new Rate('edge_cache_hit');
const serverErrors = new Rate('server_errors');
const networkErrors = new Rate('network_errors');
const total = smoke ? 2 : Number(__ENV.VUS || 2000);
if (!/^https?:\/\/[^/?#\s]+$/.test(base))
  throw new Error('BASE_URL debe ser un origen HTTP(S), sin /api/v1.');
if (!Number.isInteger(total) || total < 2 || total > 10000 || total % 2)
  throw new Error('VUS debe ser un entero par entre 2 y 10000.');
const scenario = (exec) => ({
  executor: 'ramping-vus',
  exec,
  startVUs: 0,
  stages: smoke
    ? [
        { duration: '1s', target: 1 },
        { duration: '3s', target: 1 },
        { duration: '1s', target: 0 },
      ]
    : [
        { duration: rampUp, target: total / 2 },
        { duration: hold, target: total / 2 },
        { duration: rampDown, target: 0 },
      ],
  gracefulRampDown: '10s',
  gracefulStop: '10s',
});
export const options = {
  hosts: targetIp ? { [base.replace(/^https?:\/\//, '').split(':')[0]]: targetIp } : {},
  scenarios: { catalog_load: scenario('catalog'), tutoring_load: scenario('tutoring') },
  setupTimeout: '30s',
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(50)', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: [
      { threshold: 'rate<0.01', abortOnFail: __ENV.ABORT_ON_ERRORS === '1', delayAbortEval: '30s' },
    ],
    checks: ['rate==1'],
    'edge_cache_hit{endpoint:catalog}': ['rate>=0'],
    'edge_cache_hit{endpoint:tutoring_offers}': ['rate>=0'],
    'http_req_duration{endpoint:catalog}': ['p(95)<500'],
    'http_req_duration{endpoint:tutoring_offers}': ['p(95)<500'],
    'http_req_failed{endpoint:catalog}': ['rate<0.01'],
    'http_req_failed{endpoint:tutoring_offers}': ['rate<0.01'],
  },
};
http.setResponseCallback(http.expectedStatuses(200));
function read(path, endpoint) {
  const response = http.get(base + '/api/v1' + path, {
    headers: { Accept: 'application/json' },
    redirects: 0,
    timeout: '10s',
    tags: { endpoint, name: endpoint },
  });
  if (!endpoint.startsWith('setup_')) {
    serverErrors.add(response.status >= 500, { endpoint });
    networkErrors.add(response.status === 0, { endpoint });
    if (response.status === 200)
      cacheHit.add(response.headers['X-Edge-Cache'] === 'HIT', { endpoint });
  }
  let body;
  try {
    body = response.json();
  } catch {
    body = null;
  }
  const valid =
    response.status === 200 &&
    body !== null &&
    typeof body === 'object' &&
    Array.isArray(body.items) &&
    typeof body.pagination === 'object' &&
    body.pagination !== null;
  check(
    response,
    {
      [endpoint + ': HTTP 200']: (r) => r.status === 200,
      [endpoint + ': JSON paginado']: () => valid,
    },
    { endpoint },
  );
  return valid;
}
export function setup() {
  if (
    !read('/catalog?page=1&pageSize=20', 'setup_catalog') ||
    !read('/tutoring/offers?page=1&pageSize=20', 'setup_tutoring')
  )
    throw new Error(
      'API no disponible o respuesta no pública. Revisa configuración y migraciones.',
    );
}
export function catalog() {
  read('/catalog?page=1&pageSize=20', 'catalog');
  sleep(1);
}
export function tutoring() {
  read('/tutoring/offers?page=1&pageSize=20', 'tutoring_offers');
  sleep(1);
}

export function handleSummary(data) {
  return exportLoadSummary(data, {
    baseUrl: base,
    targetIp: targetIp || null,
    smoke,
    requestedVus: total,
    rampUp: smoke ? '1s' : rampUp,
    hold: smoke ? '3s' : hold,
    rampDown: smoke ? '1s' : rampDown,
    pacingSeconds: 1,
  });
}
