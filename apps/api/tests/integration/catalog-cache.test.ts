import { it, expect, describe } from 'vitest';
import { fixture, MemoryCache } from '../support/fixture';
import { createApplication } from '../../src/composition';
const offer = {
  type: 'SERVICE',
  title: 'Diseño de póster',
  description: 'Diseño gráfico personalizado',
  categoryId: 'cat-diseno',
  pricingMode: 'FIXED',
  priceCents: 2000,
  serviceKind: 'DESIGN',
  modality: 'ONLINE',
  imageIds: [],
};
describe('ADR-10: invalidación transaccional', () => {
  it('invalida dos centros sin depender de borrar su caché local', async () => {
    const f = await fixture(),
      a = await f.student();
    const own = (await (await f.request('/me/listings', 'POST', offer, a)).json()) as {
      listing: { id: string };
    };
    const cache2 = new MemoryCache(),
      second = createApplication(f.bindings, { now: f.now, cache: cache2 });
    const get2 = () =>
      second.app.fetch(new Request(f.bindings.APP_ORIGIN + '/api/v1/catalog'), f.bindings);
    await f.request('/catalog');
    await get2();
    expect((await get2()).headers.get('X-Catalog-Cache')).toBe('HIT');
    expect(f.cache.entries.size).toBe(1);
    await f.request(
      '/me/listings/' + own.listing.id + '/status',
      'POST',
      { expectedVersion: 1, status: 'PAUSED' },
      a,
    );
    f.advance(21); // Other isolates observe a revision at most 20 seconds later.
    const res = await get2();
    expect(res.headers.get('X-Catalog-Cache')).toBe('MISS');
    expect(((await res.json()) as { items: unknown[] }).items).toEqual([]);
    expect(cache2.entries.size).toBe(2);
    expect(f.cache.entries.size).toBe(1);
    expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('MISS');
  });
  it('un put antiguo que termina tarde no repuebla la revisión vigente', async () => {
    const f = await fixture(),
      a = await f.student();
    const own = (await (await f.request('/me/listings', 'POST', offer, a)).json()) as {
      listing: { id: string };
    };
    let release!: () => void, started!: () => void;
    const entered = new Promise<void>((r) => {
        started = r;
      }),
      barrier = new Promise<void>((r) => {
        release = r;
      });
    class LateCache extends MemoryCache {
      first = true;
      override async put(req: Request, res: Response) {
        if (this.first) {
          this.first = false;
          started();
          await barrier;
        }
        return super.put(req, res);
      }
    }
    const other = createApplication(f.bindings, { now: f.now, cache: new LateCache() });
    const get = () =>
      other.app.fetch(new Request(f.bindings.APP_ORIGIN + '/api/v1/catalog'), f.bindings);
    const old = get();
    await entered;
    await f.request(
      '/me/listings/' + own.listing.id + '/status',
      'POST',
      { expectedVersion: 1, status: 'PAUSED' },
      a,
    );
    release();
    expect((await old).status).toBe(200);
    f.advance(21);
    const fresh = await get();
    expect(fresh.headers.get('X-Catalog-Cache')).toBe('MISS');
    expect(((await fresh.json()) as { items: unknown[] }).items).toEqual([]);
  });
  it('rollback de SQL no cambia revisión ni datos', async () => {
    const f = await fixture();
    const before = await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state').first<{
      revision: number;
    }>();
    await expect(
      f.bindings.DB.batch([
        f.bindings.DB.prepare(
          "UPDATE catalog_categories SET name='Nombre temporal' WHERE id='cat-libros'",
        ),
        f.bindings.DB.prepare('INSERT INTO catalog_cache_state(id,revision) VALUES(1,0)'),
      ]),
    ).rejects.toThrow();
    expect(
      (await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state').first<{
        revision: number;
      }>())!.revision,
    ).toBe(before!.revision);
    expect(
      (await f.bindings.DB.prepare(
        "SELECT name FROM catalog_categories WHERE id='cat-libros'",
      ).first<{ name: string }>())!.name,
    ).toBe('Libros');
  });
  it('falla cerrada si no puede leer revisión y evita almacenar errores', async () => {
    const f = await fixture();
    await f.request('/catalog');
    await f.bindings.DB.prepare('DROP TABLE catalog_cache_state').run();
    f.advance(21);
    const r = await f.request('/catalog');
    expect(r.status).toBe(503);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(f.cache.entries.size).toBe(1);
  });
  it('usa Cache API real en runtime Workers y no variantes de usuario', async () => {
    const f = await fixture(),
      origin = 'https://cache-' + crypto.randomUUID() + '.test';
    const app = createApplication({ ...f.bindings, APP_ORIGIN: origin }, { now: f.now });
    const get = () =>
      app.app.fetch(new Request(origin + '/api/v1/catalog'), { ...f.bindings, APP_ORIGIN: origin });
    const first = await get();
    expect(first.headers.get('X-Catalog-Cache')).toBe('MISS');
    await first.text();
    const second = await get();
    expect(second.headers.get('X-Catalog-Cache')).toBe('HIT');
    expect(second.headers.has('Set-Cookie')).toBe(false);
    await second.text();
  });
  it('fallo de Cache API sirve consulta fresca sin ocultar errores D1', async () => {
    const f = await fixture();
    const app = createApplication(f.bindings, {
      now: f.now,
      cache: {
        async match() {
          throw new Error('cache down');
        },
        async put() {
          throw new Error('cache down');
        },
      },
    });
    const response = await app.app.fetch(
      new Request(f.bindings.APP_ORIGIN + '/api/v1/catalog'),
      f.bindings,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ items: [] });
  });
});
