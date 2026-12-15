import { it, expect } from 'vitest';
import {
  CatalogCache,
  PUBLIC_MEMORY_TTL_MS,
} from '../../src/modules/catalog/infrastructure/cloudflare-catalog-cache';
import { fixture, MemoryCache } from '../support/fixture';
import type { Database } from '../../src/platform/d1';

it('la ráfaga comparte solo JSON resuelto: una lectura de revisión y una carga, luego cero D1/Cache API', async () => {
  const f = await fixture();
  let reads = 0,
    loads = 0,
    edgeReads = 0;
  const db: Database = {
    prepare: (sql) => {
      reads++;
      return f.bindings.DB.prepare(sql);
    },
    batch: (s) => f.bindings.DB.batch(s),
  };
  class Edge extends MemoryCache {
    override async match(req: Request) {
      edgeReads++;
      return super.match(req);
    }
  }
  const cache = new CatalogCache(db, new Edge());
  const get = () =>
    cache.respondPublic(
      'https://cache.test',
      '/api/v1/catalog',
      { page: 1, pageSize: 20 },
      async () => {
        loads++;
        await new Promise((r) => setTimeout(r, 30));
        return { items: [], pagination: { page: 1 } };
      },
    );
  const results = await Promise.all(Array.from({ length: 40 }, () => get()));
  expect(results.every((r) => r.status === 200)).toBe(true);
  expect(reads).toBe(1);
  expect(loads).toBe(1);
  expect(edgeReads).toBe(1);
  for (let i = 0; i < 10; i++) expect((await get()).headers.get('X-Cache-Layer')).toBe('MEMORY');
  expect(reads).toBe(1);
  expect(edgeReads).toBe(1);
});
it('una carga rechazada libera el lease: no conserva promesas fallidas ni errores cacheados', async () => {
  const f = await fixture(),
    edge = new MemoryCache(),
    cache = new CatalogCache(f.bindings.DB, edge);
  await expect(
    cache.respondPublic('https://cache.test', '/api/v1/catalog', {}, async () => {
      throw new Error('temporary');
    }),
  ).rejects.toThrow('temporary');
  expect(edge.entries.size).toBe(0);
  const response = await cache.respondPublic(
    'https://cache.test',
    '/api/v1/catalog',
    {},
    async () => ({ items: [], pagination: { page: 1 } }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get('X-Cache-Layer')).toBe('D1');
});
it('normaliza vacíos/orden/defaults y limita el TTL a la revisión; invalidación local inmediata', async () => {
  const f = await fixture(),
    edge = new MemoryCache();
  let now = 0,
    loads = 0;
  const cache = new CatalogCache(f.bindings.DB, edge, { now: () => now });
  const load = async () => ({ items: [++loads], pagination: { page: 1 } });
  await cache.respondPublic(
    'https://cache.test',
    '/api/v1/tutoring/offers',
    { q: '', schoolId: null },
    load,
  );
  expect(
    (
      await cache.respondPublic(
        'https://cache.test',
        '/api/v1/tutoring/offers',
        { pageSize: 20, page: 1 },
        load,
      )
    ).headers.get('X-Cache-Layer'),
  ).toBe('MEMORY');
  now = PUBLIC_MEMORY_TTL_MS + 1;
  expect(
    (
      await cache.respondPublic('https://cache.test', '/api/v1/tutoring/offers', {}, load)
    ).headers.get('X-Cache-Layer'),
  ).toBe('EDGE');
  cache.invalidate();
  await f.bindings.DB.prepare(
    'UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1',
  ).run();
  expect(
    (
      await cache.respondPublic('https://cache.test', '/api/v1/tutoring/offers', {}, load)
    ).headers.get('X-Cache-Layer'),
  ).toBe('D1');
  expect(loads).toBe(2);
});
it('alias y filtros vacíos públicos usan la misma caché sin cachear sesión', async () => {
  const f = await fixture();
  expect((await f.request('/catalog?page=1&pageSize=20')).headers.get('X-Edge-Cache')).toBe('MISS');
  const alias = await f.request('/listings?pageSize=20&q=&page=1&categoryId=');
  expect(alias.status).toBe(200);
  expect(alias.headers.get('X-Cache-Layer')).toBe('MEMORY');
  expect(alias.headers.get('Cache-Control')).toBe(
    'public, max-age=30, s-maxage=120, stale-while-revalidate=300',
  );
  expect((await f.request('/auth/session')).headers.get('Cache-Control')).toBe('no-store');
});
