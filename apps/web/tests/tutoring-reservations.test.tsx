import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response } from './support';
import { slice3Api, reservation } from './slice3-support';
it('shows paid scheduling conflict independently and retries reservation without paying again', async () => {
  const api = slice3Api((p, o) =>
    p === '/tutoring/reservations/' + reservation.id && o.method !== 'POST'
      ? response({
          ...reservation,
          status: 'PENDING_PAYMENT',
          lastConfirmationCode: 'SCHEDULE_CONFLICT',
          allowedActions: ['CONFIRM_RESERVATION'],
        })
      : p.endsWith('/confirmation')
        ? response({
            resource: { type: 'RESERVATION', id: reservation.id },
            currentVersion: 2,
            replayed: false,
          })
        : undefined,
  );
  renderApp('/tutorias/reservas/' + reservation.id);
  expect(await screen.findByText(/El pago puede estar confirmado/)).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar confirmación' }));
  await waitFor(() =>
    expect(
      api.mock.calls.some(([p, o]) => String(p).endsWith('/confirmation') && o?.method === 'POST'),
    ).toBe(true),
  );
  expect(
    api.mock.calls
      .filter(([, o]) => o?.method === 'POST')
      .every(([p]) => String(p).endsWith('/confirmation')),
  ).toBe(true);
  expect(api.mock.calls.some(([p]) => String(p).endsWith('/session-access'))).toBe(false);
});
