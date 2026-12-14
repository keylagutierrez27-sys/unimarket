import { it, expect, vi } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response } from './support';
import { agreement, operationsApi } from './operations-support';
it('Blob PDF se descarga por endpoint autenticado y se revoca al cerrar', async () => {
  const create = vi.spyOn(URL, 'createObjectURL'),
    revoke = vi.spyOn(URL, 'revokeObjectURL');
  operationsApi({ ...agreement, status: 'ACCEPTED', allowedActions: [] }, (p) =>
    p.endsWith('/payment-details')
      ? response({
          items: [
            {
              id: 'detail',
              method: 'YAPE',
              holderName: 'Titular',
              destination: '999',
              qrMediaId: 'qr',
              active: true,
              version: 1,
            },
          ],
        })
      : p.endsWith('/qr')
        ? new Response(new Blob(['pdf'], { type: 'application/pdf' }))
        : undefined,
  );
  renderApp('/acuerdos/' + agreement.id);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver QR de cobro' }));
  await screen.findByRole('link', { name: 'Descargar PDF' });
  expect(create).toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar QR de cobro' }));
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:test-image'));
});
it('cerrar sesión revoca las URLs de imágenes privadas', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  operationsApi({ ...agreement, status: 'ACCEPTED', allowedActions: [] }, (p) =>
    p === '/auth/logout'
      ? response(null, 204)
      : p.endsWith('/payment-details')
        ? response({
            items: [
              {
                id: 'detail',
                method: 'YAPE',
                holderName: 'Titular',
                destination: '999',
                qrMediaId: 'qr',
                active: true,
                version: 1,
              },
            ],
          })
        : p.endsWith('/qr')
          ? new Response('image', { headers: { 'Content-Type': 'image/png' } })
          : undefined,
  );
  renderApp('/acuerdos/' + agreement.id);
  fireEvent.click(await screen.findByRole('button', { name: 'Ver QR de cobro' }));
  await screen.findByAltText('QR de cobro');
  fireEvent.click(screen.getByRole('button', { name: /Menú de cuenta/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:test-image'));
  expect(screen.queryByAltText('QR de cobro')).toBeNull();
});
