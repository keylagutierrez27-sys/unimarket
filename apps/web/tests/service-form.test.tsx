import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { mockApi, renderApp, response, authenticated, own } from './support';
it('crea servicio por cotización con precio null y modalidad explícita', async () => {
  const fetch = mockApi(
    (p, o) => (p === '/me/listings' && o.method === 'POST' ? response(own, 201) : undefined),
    authenticated,
  );
  renderApp('/mis-publicaciones/nueva');
  await screen.findByLabelText('Título');
  fireEvent.change(screen.getByLabelText('Tipo de publicación'), { target: { value: 'SERVICE' } });
  fireEvent.change(screen.getByLabelText('Título'), {
    target: { value: 'Diseño para estudiantes' },
  });
  fireEvent.change(screen.getByLabelText('Descripción'), {
    target: { value: 'Diseño de afiches y material universitario.' },
  });
  await screen.findByRole('option', { name: 'Diseño' });
  fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'cat-diseno' } });
  fireEvent.click(screen.getByLabelText(/Por cotización/));
  fireEvent.click(screen.getByRole('button', { name: 'Publicar oferta' }));
  await screen.findByText('Publicación creada.');
  const call = fetch.mock.calls.find(
    ([p, o]) => String(p).endsWith('/me/listings') && o?.method === 'POST',
  );
  expect(JSON.parse(call![1]!.body as string)).toMatchObject({
    type: 'SERVICE',
    pricingMode: 'QUOTE',
    priceCents: null,
    serviceKind: 'DESIGN',
    modality: 'ONLINE',
    imageIds: [],
  });
});
