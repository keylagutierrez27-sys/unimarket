import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, mockApi, response, listing, user, authenticated, failure } from './support';
import { operationsApi, operationRequest } from './operations-support';
it('CTA invitado conserva retorno y la publicación propia explica el bloqueo', async () => {
  mockApi();
  const app = renderApp('/publicaciones/' + listing.id);
  expect(
    (await screen.findByRole('link', { name: 'Solicitar producto' })).getAttribute('href'),
  ).toContain('returnTo=');
  app.unmount();
  mockApi(undefined, authenticated);
  renderApp('/publicaciones/' + listing.id);
  await screen.findByText('Esta publicación es tuya.');
});
it('resolución solo propietario y conflicto conserva decisión explícita sin retry automático', async () => {
  const fetch = operationsApi(undefined, (p, o) =>
    p === '/requests/' + operationRequest.id
      ? response({
          ...operationRequest,
          sellerId: user.id,
          buyerId: listing.id,
          allowedActions: ['DECIDE_REQUEST'],
        })
      : p.endsWith('/decision') && o.method === 'POST'
        ? failure(409, 'Solicitud modificada')
        : undefined,
  );
  renderApp('/solicitudes/' + operationRequest.id);
  fireEvent.click(await screen.findByRole('button', { name: 'Aceptar continuar' }));
  await screen.findByText(/Solicitud modificada/);
  expect(fetch.mock.calls.filter(([p]) => String(p).endsWith('/decision'))).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Recargar estado para revisar' })).toBeTruthy();
});
