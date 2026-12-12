import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response } from './support';
import { slice3Api, reservation } from './slice3-support';
it('enforces quota in UI and sends the two version locks when a counterpart decides', async () => {
  let payload: unknown;
  slice3Api((p, o) => {
    if (p === '/tutoring/reservations/' + reservation.id)
      return response({
        ...reservation,
        rescheduleCount: 2,
        allowedActions: ['DECIDE_RESCHEDULE'],
      });
    if (p.endsWith('/reschedules'))
      return response({
        items: [
          {
            id: 'proposal',
            reservationId: reservation.id,
            version: 3,
            reservationVersion: 2,
            proposedBy: 'other',
            startAt: '2099-01-02T15:00:00Z',
            endAt: '2099-01-02T16:00:00Z',
            previousStartAt: reservation.startAt,
            previousEndAt: reservation.endAt,
            status: 'PROPOSED',
            createdAt: '2026-12-11T10:00:00Z',
            resolvedBy: null,
            resolvedAt: null,
          },
        ],
      });
    if (p.endsWith('/decision')) {
      payload = JSON.parse(String(o.body));
      return response({
        resource: { type: 'RESCHEDULE', id: 'proposal' },
        currentVersion: 4,
        replayed: false,
      });
    }
    return undefined;
  });
  renderApp('/tutorias/reservas/' + reservation.id);
  fireEvent.click(await screen.findByRole('button', { name: 'Aceptar nuevo horario' }));
  await waitFor(() =>
    expect(payload).toMatchObject({
      expectedVersion: 3,
      expectedReservationVersion: 2,
      decision: 'ACCEPT',
    }),
  );
  expect(screen.queryByRole('button', { name: 'Enviar propuesta de horario' })).toBeNull();
  expect(screen.getByText(/Cambios aceptados: 2/)).not.toBeNull();
});
