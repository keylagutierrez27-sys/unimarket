import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response, page } from './support';
import { slice3Api } from './slice3-support';
it('uses the visible server timestamp for mass read and never navigates to an external notification', async () => {
  let payload: unknown;
  slice3Api((p, o) => {
    if (p === '/me/notifications/unread-count') return response({ count: 1 });
    if (p.startsWith('/me/notifications?'))
      return response(
        page([
          {
            id: 'n1',
            eventType: 'REVIEW_CREATED',
            title: 'Aviso de prueba',
            targetPath: 'https://evil.test',
            createdAt: '2026-12-11T10:00:00Z',
            readAt: null,
          },
        ]),
      );
    if (p === '/me/notifications/read-all') {
      payload = JSON.parse(String(o.body));
      return response({
        changedCount: 1,
        unreadCount: 0,
        readBefore: '2026-12-11T10:00:00Z',
        replayed: false,
      });
    }
    return undefined;
  });
  renderApp('/notificaciones');
  expect(await screen.findByRole('link', { name: 'Notificaciones: 1 no leídas' })).not.toBeNull();
  expect(
    (await screen.findByRole('link', { name: 'Abrir notificación' })).getAttribute('href'),
  ).toBe('/notificaciones');
  fireEvent.click(
    screen.getByRole('button', { name: 'Marcar todas hasta la fecha visible como leídas' }),
  );
  await waitFor(() => expect(payload).toEqual({ readBefore: '2026-12-11T10:00:00.000Z' }));
});

it('clears private notification UI when the server revokes account access', async () => {
  slice3Api((p) =>
    p === '/me/notifications/unread-count'
      ? response(
          {
            error: {
              code: 'ACCOUNT_DISABLED',
              message: 'Cuenta suspendida',
              requestId: 'synthetic',
            },
          },
          403,
        )
      : undefined,
  );
  renderApp('/notificaciones');
  await screen.findByRole('link', { name: 'Inicia sesión para continuar' });
  await waitFor(() => expect(screen.queryByRole('link', { name: /Notificaciones: / })).toBeNull());
});
