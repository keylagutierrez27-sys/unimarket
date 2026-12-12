import { safeReturnTo } from '../src/app/session';
import { saveXlsx } from '../src/features/slice3/policies';
import { vi } from 'vitest';
import { it, expect } from 'vitest';
import {
  notificationPath,
  toInstant,
  validateEvidenceSelection,
  XLSX_MIME,
} from '../src/features/slice3/policies';
it('allows internal notification destinations and rejects external/traversal targets', () => {
  expect(notificationPath('/tutorias/reservas/one')).toBe('/tutorias/reservas/one');
  for (const path of [
    '//evil.test',
    'https://evil.test',
    '/notificaciones/../login',
    '/notificaciones/%2e%2e/login',
    '/administracion\\secret',
  ])
    expect(notificationPath(path)).toBe('/notificaciones');
});
it('uses the declared Lima zone and accepts JFIF but enforces five private files and 5 MB', () => {
  expect(toInstant('2026-12-20T10:00')).toBe('2026-12-20T15:00:00.000Z');
  expect(() =>
    validateEvidenceSelection([new File(['x'], 'proof.jfif', { type: 'image/pjpeg' })], 4),
  ).not.toThrow();
  expect(() =>
    validateEvidenceSelection([new File(['x'], 'proof.pdf', { type: 'application/pdf' })], 5),
  ).toThrow();
  expect(() =>
    validateEvidenceSelection(
      [new File([new Uint8Array(5000001)], 'large.png', { type: 'image/png' })],
      0,
    ),
  ).toThrow();
  expect(XLSX_MIME).toContain('spreadsheetml');
});

it('keeps return paths inside the new authorized app families', () => {
  for (const path of [
    '/tutorias/reservas/id',
    '/mis-tutorias',
    '/incidentes/nuevo',
    '/notificaciones',
    '/administracion?tab=reports',
  ])
    expect(safeReturnTo(path)).toBe(path);
  expect(safeReturnTo('https://evil.test/tutorias')).toBe('/mis-publicaciones');
});
it('rejects non-XLSX download bodies before creating an object URL', async () => {
  const create = vi.spyOn(URL, 'createObjectURL');
  await expect(saveXlsx(new Blob(['html'], { type: 'text/html' }), 'payments')).rejects.toThrow();
  expect(create).not.toHaveBeenCalled();
});
