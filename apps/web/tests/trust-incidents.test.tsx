import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response, failure } from './support';
import { slice3Api, incident } from './slice3-support';
it('opens a contextual case and preserves reason on conflict', async () => {
  slice3Api((p, o) =>
    p === '/incidents' && o.method === 'POST' ? failure(409, 'El acuerdo cambió') : undefined,
  );
  renderApp('/incidentes/nuevo?type=AGREEMENT&id=' + incident.target.id);
  fireEvent.change(await screen.findByLabelText('Motivo del incidente'), {
    target: { value: 'El producto no coincide' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Crear incidente privado' }));
  expect(await screen.findByText('El acuerdo cambió')).not.toBeNull();
  expect(screen.getByLabelText('Motivo del incidente')).toHaveProperty(
    'value',
    'El producto no coincide',
  );
});
it('keeps reporter-only scope explicit and hides upload after resolution', async () => {
  slice3Api((p) =>
    p === '/incidents/' + incident.id
      ? response({
          ...incident,
          status: 'RESOLVED',
          accessScope: 'REPORTER_ONLY',
          allowedActions: ['READ_EVIDENCE'],
          resolutions: [
            {
              id: 'r',
              incidentId: incident.id,
              adminId: 'admin',
              resolution: 'Caso documentado y cerrado',
              createdAt: incident.createdAt,
            },
          ],
        })
      : undefined,
  );
  renderApp('/incidentes/' + incident.id);
  expect(await screen.findByText(/Caso confidencial/)).not.toBeNull();
  expect(screen.getByText('Caso documentado y cerrado')).not.toBeNull();
  expect(screen.queryByLabelText('Evidencias del incidente')).toBeNull();
});
