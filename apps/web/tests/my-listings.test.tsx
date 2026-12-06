import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import {
  mockApi,
  renderApp,
  response,
  failure,
  authenticated,
  own,
  listingId,
  page,
} from './support';
it('exige confirmación para vendido y no permite reactivar terminales', async () => {
  let sold = false;
  const fetch = mockApi(
    (p, o) =>
      p.endsWith('/status')
        ? ((sold = true), response(own))
        : p.startsWith('/me/listings?')
          ? response(
              page([{ ...own, listing: { ...own.listing, status: sold ? 'SOLD' : 'AVAILABLE' } }]),
            )
          : undefined,
    authenticated,
  );
  renderApp('/mis-publicaciones');
  fireEvent.click(await screen.findByRole('button', { name: 'Marcar vendido' }));
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/status'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cambio' }));
  await screen.findByText('Vendido');
  expect(screen.queryByRole('button', { name: 'Reactivar' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull();
});
it('edición conserva texto e imágenes ante conflicto CAS', async () => {
  mockApi(
    (p, o) =>
      p === '/me/listings/' + listingId && o.method === 'PATCH'
        ? failure(409, 'Publicación modificada')
        : undefined,
    authenticated,
  );
  renderApp('/mis-publicaciones/' + listingId + '/editar');
  const title = await screen.findByLabelText('Título');
  fireEvent.change(title, { target: { value: 'Mi nuevo título' } });
  await screen.findByRole('option', { name: 'Libros' });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await screen.findByRole('button', { name: 'Usar versión actual y conservar mi borrador' });
  expect((title as HTMLInputElement).value).toBe('Mi nuevo título');
  expect(screen.getByText(/Imagen 1/)).toBeTruthy();
});
