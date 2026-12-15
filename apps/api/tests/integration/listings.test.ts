import { describe, it, expect } from 'vitest';
import { fixture, upload } from '../support/fixture';
const product = (id: string) => ({
  type: 'PRODUCT',
  title: 'Álgebra universitaria',
  description: 'Libro usado en buen estado',
  categoryId: 'cat-libros',
  pricingMode: 'FIXED',
  priceCents: 1500,
  condition: 'GOOD',
  imageIds: [id],
});
const service = {
  type: 'SERVICE',
  title: 'Tutoría de álgebra',
  description: 'Aprende álgebra con acompañamiento',
  categoryId: 'cat-tutorias',
  pricingMode: 'QUOTE',
  priceCents: null,
  serviceKind: 'TUTORING',
  modality: 'BOTH',
  imageIds: [],
};
type Own = { listing: { id: string; version: number; status: string }; imageIds: string[] };
describe('catálogo y gestión D1', () => {
  it('admite cuatro imágenes y rechaza una quinta sin dejar publicación parcial', async () => {
    const f = await fixture(),
      a = await f.student();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await upload(f, a));
    expect(
      (await f.request('/me/listings', 'POST', { ...product(ids[0]), imageIds: ids }, a)).status,
    ).toBe(422);
    expect(
      (await f.bindings.DB.prepare('SELECT count(*) n FROM catalog_listings').first<{
        n: number;
      }>())!.n,
    ).toBe(0);
    const res = await f.request(
      '/me/listings',
      'POST',
      { ...product(ids[0]), imageIds: ids.slice(0, 4) },
      a,
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as {
      listing: { images: { mediaId: string; position: number }[] };
    };
    expect(body.listing.images.map((x) => x.position)).toEqual([0, 1, 2, 3]);
    expect(body.listing.images.map((x) => x.mediaId)).toEqual(ids.slice(0, 4));
  });
  it('publica producto y pausa/reactiva/vende invalidando caché', async () => {
    const f = await fixture(),
      a = await f.student();
    expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('MISS');
    const input = product(await upload(f, a));
    const res = await f.request('/me/listings', 'POST', input, a);
    expect(res.status).toBe(201);
    const own = (await res.json()) as Own;
    const id = own.listing.id;
    const fresh = await f.request('/catalog');
    expect(fresh.headers.get('X-Catalog-Cache')).toBe('MISS');
    expect(((await fresh.json()) as { items: unknown[] }).items).toHaveLength(1);
    expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('HIT');
    expect((await f.request('/listings/' + id)).status).toBe(200);
    for (const [expectedVersion, status] of [
      [1, 'PAUSED'],
      [2, 'AVAILABLE'],
      [3, 'SOLD'],
    ] as const) {
      const changed = await f.request(
        '/me/listings/' + id + '/status',
        'POST',
        { expectedVersion, status },
        a,
      );
      expect(changed.status).toBe(200);
      expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('MISS');
      expect((await f.request('/listings/' + id)).status).toBe(status === 'AVAILABLE' ? 200 : 404);
    }
    expect(
      (
        await f.request(
          '/me/listings/' + id + '/status',
          'POST',
          { expectedVersion: 4, status: 'AVAILABLE' },
          a,
        )
      ).status,
    ).toBe(409);
  });
  it('cotización se excluye de rangos y aplica filtros por facultad/modalidad/texto', async () => {
    const f = await fixture(),
      a = await f.student();
    await f.request('/me', 'PATCH', { expectedVersion: 1, schoolId: 'esc-ing-sistemas' }, a);
    expect((await f.request('/me/listings', 'POST', service, a)).status).toBe(201);
    expect((await f.request('/me/listings', 'POST', product(await upload(f, a)), a)).status).toBe(
      201,
    );
    async function count(q: string) {
      return ((await (await f.request('/catalog?' + q)).json()) as { items: unknown[] }).items
        .length;
    }
    expect(await count('q=ALGEBRA&facultyId=fac-minas')).toBe(2);
    expect(await count('minPriceCents=1&maxPriceCents=1500')).toBe(1);
    expect(await count('modality=ONLINE')).toBe(1);
    expect(await count('modality=IN_PERSON&type=PRODUCT')).toBe(0);
    expect(await count('minRating=1')).toBe(0);
    expect(await count('facultyId=fac-salud')).toBe(0);
    expect(await count('q=%25_SQL')).toBe(0);
  });
  it('CAS y propiedad protegen escritura e historial', async () => {
    const f = await fixture(),
      a = await f.student(),
      b = await f.student('b@unsch.edu.pe');
    const input = product(await upload(f, a)),
      created = (await (await f.request('/me/listings', 'POST', input, a)).json()) as Own,
      id = created.listing.id;
    expect((await f.request('/me/listings/' + id, 'GET', undefined, b)).status).toBe(404);
    expect(
      (
        await f.request(
          '/me/listings/' + id,
          'PATCH',
          { ...input, expectedVersion: 1, title: 'Producto robado' },
          b,
        )
      ).status,
    ).toBe(404);
    const changes = await Promise.all(
      ['Nombre primero', 'Nombre segundo'].map((title) =>
        f.request('/me/listings/' + id, 'PATCH', { ...input, title, expectedVersion: 1 }, a),
      ),
    );
    expect(changes.map((r) => r.status).sort()).toEqual([200, 409]);
    const history = await f.bindings.DB.prepare(
      'SELECT count(*) n FROM catalog_listing_history WHERE listing_id=?',
    )
      .bind(id)
      .first<{ n: number }>();
    expect(history!.n).toBe(2);
  });
  it('prohíbe imágenes ajenas/reutilizadas, exceso y datos incompletos', async () => {
    const f = await fixture(),
      a = await f.student(),
      b = await f.student('b@unsch.edu.pe'),
      id = await upload(f, a);
    expect((await f.request('/me/listings', 'POST', product(id), b)).status).toBe(422);
    expect(
      (await f.request('/me/listings', 'POST', { ...product(id), imageIds: [] }, a)).status,
    ).toBe(422);
    expect(
      (await f.request('/me/listings', 'POST', { ...product(id), priceCents: 0 }, a)).status,
    ).toBe(422);
    expect((await f.request('/me/listings', 'POST', product(id), a)).status).toBe(201);
    expect((await f.request('/me/listings', 'POST', product(id), a)).status).toBe(422);
  });
  it('tutorías solo son ofertas y no se venden como productos', async () => {
    const f = await fixture(),
      a = await f.student();
    const res = await f.request('/me/listings', 'POST', service, a);
    expect(res.status).toBe(201);
    const o = (await res.json()) as Own;
    expect(
      (
        await f.request(
          '/me/listings/' + o.listing.id + '/status',
          'POST',
          { expectedVersion: 1, status: 'SOLD' },
          a,
        )
      ).status,
    ).toBe(409);
    for (const table of [
      'tutoring_reservations',
      'tutoring_offers',
      'agreements_agreements',
      'payments_records',
    ])
      expect(
        (await f.bindings.DB.prepare(`SELECT count(*) n FROM ${table}`).first<{ n: number }>())!.n,
      ).toBe(0);
    expect(
      (await f.request('/me/listings', 'POST', { ...service, priceCents: 100 }, a)).status,
    ).toBe(422);
    expect(
      (await f.request('/me/listings', 'POST', { ...service, categoryId: 'cat-diseno' }, a)).status,
    ).toBe(422);
  });
  it('cambio de perfil/habilitación invalida también catálogos en otro centro', async () => {
    const f = await fixture(),
      a = await f.student();
    await f.request('/me/listings', 'POST', service, a);
    await f.request('/catalog');
    expect((await f.request('/catalog')).headers.get('X-Catalog-Cache')).toBe('HIT');
    await f.request('/me', 'PATCH', { expectedVersion: 1, displayName: 'Otro nombre' }, a);
    const r = await f.request('/catalog');
    expect(r.headers.get('X-Catalog-Cache')).toBe('MISS');
    expect(
      ((await r.json()) as { items: { owner: { displayName: string } }[] }).items[0].owner
        .displayName,
    ).toBe('Otro nombre');
    await f.bindings.DB.prepare('UPDATE users_accounts SET enabled=0 WHERE id=?').bind(a.id).run();
    f.advance(21); // Direct SQL bypasses the local mutation hook; revision polling is bounded at 20 s.
    const disabled = await f.request('/catalog');
    expect(((await disabled.json()) as { items: unknown[] }).items).toEqual([]);
  });
});
