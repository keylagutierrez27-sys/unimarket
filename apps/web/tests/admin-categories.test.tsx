import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response } from './support';
import { slice3Api } from './slice3-support';
it('creates categories without asking for technical slug and requires a reason', async () => {
  let body: unknown;
  slice3Api(
    (p, o) =>
      p === '/admin/categories' && o.method === 'POST'
        ? ((body = JSON.parse(String(o.body))),
          response(
            { resource: { type: 'CATEGORY', id: 'cat-new' }, replayed: false, currentVersion: 1 },
            201,
          ))
        : undefined,
    true,
  );
  renderApp('/administracion?tab=categories');
  fireEvent.change(await screen.findByLabelText('Nombre de categoría'), {
    target: { value: 'Instrumentos' },
  });
  expect(screen.getByRole('button', { name: 'Guardar categoría' })).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.change(screen.getByLabelText('Motivo de cambio de categoría'), {
    target: { value: 'Ampliar catálogo' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar categoría' }));
  await waitFor(() =>
    expect(body).toEqual({
      name: 'Instrumentos',
      listingType: 'PRODUCT',
      reason: 'Ampliar catálogo',
    }),
  );
  expect(screen.queryByLabelText(/slug/i)).toBeNull();
});
