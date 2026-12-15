import { describe, it, expect } from 'vitest';
import { fixture } from '../support/fixture';
describe('catálogo público', () => {
  it('consulta sin sesión y el alias comparte caché', async () => {
    const f = await fixture();
    const a = await f.request('/catalog');
    expect(a.status).toBe(200);
    expect(a.headers.get('X-Catalog-Cache')).toBe('MISS');
    expect(a.headers.get('Cache-Control')).toBe(
      'public, max-age=30, s-maxage=120, stale-while-revalidate=300',
    );
    expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('HIT');
    expect((await f.request('/listings')).headers.get('X-Catalog-Cache')).toBe('HIT');
    expect(f.cache.entries.size).toBe(1);
  });
  it('errores y rutas privadas nunca se cachean', async () => {
    const f = await fixture();
    const r = await f.request('/catalog?minPriceCents=100&maxPriceCents=1');
    expect(r.status).toBe(422);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect((await f.request('/me/listings')).status).toBe(401);
    expect((await f.request('/missing')).status).toBe(404);
    expect(f.cache.entries.size).toBe(0);
  });
  it('no confunde cuenta o datos privados con perfil público', async () => {
    const f = await fixture(),
      student = await f.student();
    const r = await f.request('/users/' + student.id);
    expect(r.status).toBe(200);
    const body = (await r.json()) as Record<string, unknown>;
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('role');
    expect(body.reputation).toEqual({ average: null, count: 0 });
  });
});
