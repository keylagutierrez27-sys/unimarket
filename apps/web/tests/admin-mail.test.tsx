import { it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp, response, page } from './support';
import { slice3Api } from './slice3-support';
it('distinguishes simulation and never offers resend of SENT mail', async () => {
  slice3Api(
    (p) =>
      p.startsWith('/admin/mail/tasks?')
        ? response(
            page([
              {
                id: 'm',
                eventType: 'INCIDENT_CREATED',
                template: 'BUSINESS_NOTIFICATION',
                status: 'SENT',
                deliveryMode: 'TEST',
                attempts: 1,
                nextAttemptAt: '2026-12-11T10:00:00Z',
                simulatedAt: '2026-12-11T10:00:00Z',
                lastErrorCode: null,
              },
            ]),
          )
        : undefined,
    true,
  );
  renderApp('/administracion?tab=mail');
  expect(await screen.findByText(/Simulado:/)).not.toBeNull();
  expect(screen.queryByRole('button', { name: 'Reintentar correo' })).toBeNull();
});
