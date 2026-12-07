import { describe, it, expect } from 'vitest';
import { Validator, type Schema } from 'jsonschema';
import api from '../../../../specs/001-usuarios-catalogo/contracts/openapi.json';
import { fixture, upload } from '../support/fixture';
function dereference(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dereference);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.$ref === 'string') {
      let target: unknown = api;
      for (const part of obj.$ref.slice(2).split('/'))
        target = (target as Record<string, unknown>)[part];
      return dereference(target);
    }
    return Object.fromEntries(Object.entries(obj).map(([key, item]) => [key, dereference(item)]));
  }
  return value;
}
function conforms(value: unknown, name: keyof typeof api.components.schemas) {
  const schema = dereference(api.components.schemas[name]) as Schema;
  const result = new Validator().validate(value, schema, { base: 'https://unimarket.test/schema' });
  expect(result.errors.map((e) => e.stack)).toEqual([]);
}
describe('contratos de respuestas y rutas', () => {
  it('devuelve DTO conformes, no solo códigos correctos', async () => {
    const f = await fixture();
    conforms(await (await f.request('/auth/session')).json(), 'SessionState');
    conforms(await (await f.request('/faculties')).json(), 'Faculties');
    conforms(await (await f.request('/schools?facultyId=fac-minas')).json(), 'Schools');
    conforms(await (await f.request('/categories')).json(), 'Categories');
    conforms(await (await f.request('/catalog')).json(), 'ListingPage');
    conforms(await (await f.request('/me')).json(), 'Error');
    const a = await f.student();
    conforms(await (await f.request('/auth/session', 'GET', undefined, a)).json(), 'Session');
    conforms(await (await f.request('/me', 'GET', undefined, a)).json(), 'PrivateUser');
    conforms(await (await f.request('/users/' + a.id)).json(), 'PublicUser');
    const imageId = await upload(f, a);
    const input = {
      type: 'PRODUCT',
      title: 'Libro universitario',
      description: 'Descripción suficientemente larga',
      categoryId: 'cat-libros',
      pricingMode: 'FIXED',
      priceCents: 1000,
      condition: 'GOOD',
      imageIds: [imageId],
    };
    const created = (await (await f.request('/me/listings', 'POST', input, a)).json()) as {
      listing: { id: string };
    };
    conforms(created, 'PrivateListing');
    conforms(await (await f.request('/listings/' + created.listing.id)).json(), 'PublicListing');
    conforms(await (await f.request('/catalog')).json(), 'ListingPage');
    conforms(
      await (await f.request('/me/listings', 'GET', undefined, a)).json(),
      'PrivateListingPage',
    );
  });
  it('monta las operaciones documentadas y no operaciones futuras', async () => {
    const f = await fixture();
    const methods = ['get', 'post', 'patch', 'delete'];
    const routes = f.app.routes.map((r) => r.method + ' ' + r.path);
    for (const [path, definition] of Object.entries(api.paths))
      for (const method of Object.keys(definition))
        if (methods.includes(method)) {
          const honoPath = '/api/v1' + path.replace(/\{([^}]+)\}/g, ':$1');
          expect(routes).toContain(method.toUpperCase() + ' ' + honoPath);
        }
    expect(routes.some((r) => /\/reservations|\/reschedules|\/admin\/reports/.test(r))).toBe(false);
  });
});
