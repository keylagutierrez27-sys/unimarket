import { it, expect } from 'vitest';
import api from '../../../../specs/003-tutorias-confianza-gestion/contracts/openapi.json';
import { fixture } from '../support/fixture';
const methods = ['get', 'post', 'put', 'patch', 'delete'];
it('mounts exactly the 48 documented operations and protects all private families', async () => {
  const f = await fixture();
  const mounted = f.app.routes.map((r) => r.method + ' ' + r.path);
  let count = 0;
  const publicOperations = [
    'listTutoringOffers',
    'getTutoringOffer',
    'listPublicFreeAvailability',
    'listPublicReviews',
  ];
  for (const [path, operations] of Object.entries(api.paths))
    for (const [method, value] of Object.entries(operations)) {
      if (!methods.includes(method)) continue;
      const op = value as { operationId: string };
      count++;
      expect(mounted).toContain(
        method.toUpperCase() + ' /api/v1' + path.replace(/\{([^}]+)\}/g, ':$1'),
      );
      const url =
        path.replace(/\{[^}]+\}/g, '00000000-0000-4000-8000-000000000001') +
        '?from=2026-12-11T00%3A00%3A00Z&to=2026-12-12T00%3A00%3A00Z';
      const response = await f.request(
        url,
        method.toUpperCase(),
        method === 'get' ? undefined : {},
      );
      expect(response.headers.get('Cache-Control')).toBe(
        op.operationId === 'listTutoringOffers'
          ? 'public, max-age=30, s-maxage=120, stale-while-revalidate=300'
          : 'no-store',
      );
      if (!publicOperations.includes(op.operationId))
        expect(response.status, op.operationId).toBe(401);
    }
  expect(count).toBe(48);
});
