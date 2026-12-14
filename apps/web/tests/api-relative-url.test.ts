import { it, expect, vi } from 'vitest';
import { apiRequest } from '../src/app/api-client';
it('usa /api/v1 relativo con credenciales same-origin en ASSETS, sin hostname de desarrollo', async () => {
  const fetch = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ items: [] }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetch);
  await apiRequest('/catalog');
  expect(fetch.mock.calls[0]![0]).toBe('/api/v1/catalog');
  expect(fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'same-origin' });
  expect(String(fetch.mock.calls[0]![0])).not.toContain('localhost');
});
