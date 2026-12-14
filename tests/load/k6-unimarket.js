import http from 'k6/http';
import { check, sleep } from 'k6';
const base = (__ENV.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const smoke = __ENV.SMOKE === '1';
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
        { duration: '1m', target: total / 2 },
        { duration: '2m', target: total / 2 },
        { duration: '30s', target: 0 },
      ],
  gracefulRampDown: '10s',
  gracefulStop: '10s',
});
export const options = {
  scenarios: { catalog_load: scenario('catalog'), tutoring_load: scenario('tutoring') },
  setupTimeout: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate==1'],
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
