import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response } from './support';
import { slice3Api, reservation } from './slice3-support';
it('fetches access only on explicit authorized click and hides its content before reveal', async () => {
  const api = slice3Api((p) =>
    p.endsWith('/session-access')
      ? response({
          version: 1,
          updatedAt: reservation.startAt,
          accessType: 'EXTERNAL_LINK',
          value: 'https://example.test/private-session',
          notBefore: null,
        })
      : undefined,
  );
  renderApp('/tutorias/reservas/' + reservation.id);
  const button = await screen.findByRole('button', { name: 'Ver acceso de la sesión' });
  expect(api.mock.calls.some(([p]) => String(p).endsWith('/session-access'))).toBe(false);
  fireEvent.click(button);
  expect(
    (await screen.findByRole('link', { name: 'Abrir sesión externa' })).getAttribute('href'),
  ).toBe('https://example.test/private-session');
  fireEvent.click(screen.getByRole('button', { name: 'Ocultar acceso' }));
  expect(screen.queryByRole('link', { name: 'Abrir sesión externa' })).toBeNull();
});
