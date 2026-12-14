import http from 'k6/http';
import { check, sleep } from 'k6';

// Public browsing only: no registrations, login attempts, mail or private data.
const baseUrl = (__ENV.BASE_URL || 'http://localhost:8787').replace(/\/+$/, '');
const search = __ENV.SEARCH || 'libro';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const endpoints = ['catalog', 'catalog_search', 'listing_detail', 'tutoring_offers'];

if (!/^https?:\/\/[^/?#\s]+$/.test(baseUrl)) {
  throw new Error('BASE_URL debe ser el origen sin /api/v1, query ni fragmento.');
}

export const options = {
  scenarios: {
    public_browsing: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages:
        __ENV.SMOKE === '1'
          ? [
              { duration: '2s', target: 1 },
              { duration: '3s', target: 0 },
            ]
          : [
              { duration: '10s', target: 50 },
              { duration: '40s', target: 50 },
              { duration: '10s', target: 0 },
            ],
      gracefulRampDown: '10s',
      gracefulStop: '10s',
    },
  },
  setupTimeout: '30s',
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate==1'],
    // A fast cached catalog must not hide slow/failing detail or tutoring reads.
    ...Object.fromEntries(
      endpoints.flatMap((endpoint) => [
        [`http_req_duration{endpoint:${endpoint}}`, ['p(95)<500']],
        [`http_req_failed{endpoint:${endpoint}}`, ['rate<0.01']],
      ]),
    ),
  },
};

http.setResponseCallback(http.expectedStatuses(200));

function get(path, endpoint) {
  return http.get(baseUrl + '/api/v1' + path, {
    headers: { Accept: 'application/json' },
    redirects: 0,
    timeout: '10s',
    tags: { endpoint, name: endpoint },
  });
}

function json(response) {
  try {
    return response.json();
  } catch {
    return null;
  }
}

function isPage(body) {
  return (
    body !== null &&
    typeof body === 'object' &&
    Array.isArray(body.items) &&
    body.pagination !== null &&
    typeof body.pagination === 'object'
  );
}

function checkPage(response, endpoint) {
  const body = json(response);
  check(
    response,
    {
      [`${endpoint}: HTTP 200`]: (r) => r.status === 200,
      [`${endpoint}: JSON paginado`]: () => isPage(body),
    },
    { endpoint },
  );
}

export function setup() {
  let listingId = __ENV.LISTING_ID;
  if (!listingId) {
    const response = get('/catalog?page=1&pageSize=10', 'setup_catalog');
    const body = json(response);
    if (response.status !== 200 || !isPage(body)) {
      throw new Error(
        'No se puede leer el catálogo. Revisa BASE_URL y la configuración de la API.',
      );
    }
    listingId = body.items.find((listing) => listing.status === 'AVAILABLE')?.id;
  }
  if (!uuid.test(listingId || '')) {
    throw new Error(
      'Se necesita una publicación pública AVAILABLE. Créala previamente o indica LISTING_ID con su UUID.',
    );
  }
  const response = get('/listings/' + listingId, 'setup_detail');
  const listing = json(response);
  if (response.status !== 200 || listing?.id !== listingId || listing.status !== 'AVAILABLE') {
    throw new Error('LISTING_ID debe identificar una publicación disponible y visible sin sesión.');
  }
  return { listingId };
}

export default function ({ listingId }) {
  checkPage(get('/catalog?page=1&pageSize=20', 'catalog'), 'catalog');
  checkPage(
    get(
      '/catalog?q=' +
        encodeURIComponent(search) +
        '&type=PRODUCT&minPriceCents=1&maxPriceCents=100000&page=1&pageSize=20',
      'catalog_search',
    ),
    'catalog_search',
  );

  const detail = get('/listings/' + listingId, 'listing_detail');
  const listing = json(detail);
  check(
    detail,
    {
      'listing_detail: HTTP 200': (r) => r.status === 200,
      'listing_detail: publicación disponible': () =>
        listing?.id === listingId && listing.status === 'AVAILABLE',
    },
    { endpoint: 'listing_detail' },
  );

  checkPage(get('/tutoring/offers?page=1&pageSize=20', 'tutoring_offers'), 'tutoring_offers');
  sleep(1);
}
