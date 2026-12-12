import { it, expect, vi } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, failure } from './support';
import { slice3Api } from './slice3-support';
import { XLSX_MIME } from '../src/features/slice3/policies';
it('downloads a real MIME XLSX through authenticated Blob and revokes its URL', async () => {
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  const api = slice3Api(
    (p) =>
      p.startsWith('/admin/reports/payments/export.xlsx')
        ? new Response(new Uint8Array([80, 75]), { headers: { 'Content-Type': XLSX_MIME } })
        : undefined,
    true,
  );
  renderApp('/administracion?tab=reports');
  fireEvent.click(await screen.findByRole('button', { name: 'Descargar Excel (.xlsx): Pagos' }));
  expect(await screen.findByText('Archivo Excel descargado.')).not.toBeNull();
  expect(revoke).toHaveBeenCalled();
  expect(api.mock.calls.some(([p]) => String(p).includes('fingerprint=fresh'))).toBe(true);
});
it('preserves filters and requires preview refresh after REPORT_CHANGED without creating a Blob URL', async () => {
  const create = vi.spyOn(URL, 'createObjectURL');
  slice3Api(
    (p) => (p.startsWith('/admin/reports/') ? failure(409, 'REPORT_CHANGED') : undefined),
    true,
  );
  renderApp('/administracion?tab=reports');
  fireEvent.click(await screen.findByRole('button', { name: 'Descargar Excel (.xlsx): Pagos' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('El reporte cambió'),
    ),
  );
  expect(create).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Actualizar vista previa' })).not.toBeNull();
});
