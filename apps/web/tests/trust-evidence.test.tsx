import { it, expect, vi } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response } from './support';
import { slice3Api, incident } from './slice3-support';
it('rejects six files before network and only fetches private evidence on request', async () => {
  const revoke = vi.spyOn(URL, 'revokeObjectURL');
  const api = slice3Api((p) =>
    p.endsWith('/evidence/private')
      ? new Response(new Blob(['pdf'], { type: 'application/pdf' }))
      : p === '/incidents/' + incident.id
        ? response({
            ...incident,
            evidence: [
              {
                mediaId: 'private',
                mime: 'application/pdf',
                sizeBytes: 3,
                visibility: 'PRIVATE',
                createdAt: incident.createdAt,
                downloadPath: '/api/v1/incidents/' + incident.id + '/evidence/private',
              },
            ],
          })
        : undefined,
  );
  renderApp('/incidentes/' + incident.id);
  const input = await screen.findByLabelText('Evidencias del incidente');
  fireEvent.change(input, {
    target: {
      files: Array.from(
        { length: 6 },
        (_, i) => new File(['x'], i + '.jfif', { type: 'image/jpeg' }),
      ),
    },
  });
  expect(await screen.findByText(/Máximo 5 evidencias/)).not.toBeNull();
  expect(api.mock.calls.some(([p]) => String(p).endsWith('/evidence/private'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Ver evidencia' }));
  expect(await screen.findByRole('link', { name: 'Descargar PDF' })).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar evidencia' }));
  expect(revoke).toHaveBeenCalled();
});
