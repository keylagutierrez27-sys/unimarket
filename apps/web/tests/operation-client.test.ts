import { it, expect, vi } from 'vitest';
import { apiBlob, submissionKey } from '../src/app/api-client';
import { safeReturnTo } from '../src/app/session';
it('reutiliza clave por envío, cambia al editar y solo acepta retornos internos permitidos', () => {
  const store = new Map<string, unknown>();
  expect(submissionKey(store, 'report', { amount: 100 })).toBe(
    submissionKey(store, 'report', { amount: 100 }),
  );
  expect(submissionKey(store, 'report', { amount: 101 })).not.toBe(
    submissionKey(store, 'report', { amount: 100 }),
  );
  expect(safeReturnTo('/acuerdos/abc/versiones')).toBe('/acuerdos/abc/versiones');
  expect(safeReturnTo('/publicaciones/abc?solicitar=1')).toBe('/publicaciones/abc?solicitar=1');
  for (const path of [
    '//evil.invalid',
    '/\\evil.invalid',
    'https://evil.invalid/acuerdos/abc',
    '/acuerdos-falso',
  ])
    expect(safeReturnTo(path)).toBe('/mis-publicaciones');
});
it('descarga Blob por fetch autenticado sin cache y propaga 401/409', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response('private', { headers: { 'Content-Type': 'application/pdf' } }));
  vi.stubGlobal('fetch', fetch);
  expect((await apiBlob('/agreements/a/evidence/b')).type).toBe('application/pdf');
  expect(fetch.mock.calls[0][1]).toMatchObject({ credentials: 'same-origin', cache: 'no-store' });
  for (const status of [401, 409]) {
    fetch.mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'FAIL', message: 'No disponible', requestId: 'test' } }),
        { status },
      ),
    );
    await expect(apiBlob('/agreements/a/evidence/b')).rejects.toMatchObject({ status });
  }
});
