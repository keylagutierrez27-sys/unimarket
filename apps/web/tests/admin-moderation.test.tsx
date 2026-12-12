import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response, page, user } from './support';
import { slice3Api } from './slice3-support';
it('denies a STUDENT before mounting admin data', async () => {
  const api = slice3Api();
  renderApp('/administracion');
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    expect.stringContaining('ADMIN'),
  );
  expect(api.mock.calls.some(([p]) => String(p).includes('/admin/'))).toBe(false);
});
it('requires reason and explicit acknowledgement before suspending an account', async () => {
  let body: unknown;
  slice3Api((p, o) => {
    if (p.startsWith('/admin/users') && o.method !== 'POST')
      return response(
        page([
          {
            id: user.id,
            displayName: 'Cuenta estudiante',
            role: 'STUDENT',
            enabled: true,
            emailVerified: true,
            authVersion: 4,
            version: 4,
          },
        ]),
      );
    if (p.endsWith('/moderation')) {
      body = JSON.parse(String(o.body));
      return response({
        resource: { id: user.id, type: 'MODERATION' },
        currentVersion: 5,
        replayed: false,
      });
    }
    return undefined;
  }, true);
  renderApp('/administracion?tab=users');
  fireEvent.click(await screen.findByRole('button', { name: 'Suspender cuenta' }));
  const confirm = screen.getByRole('button', { name: 'Confirmar suspensión' });
  expect(confirm).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Motivo de moderación'), {
    target: { value: 'Incumplimiento documentado' },
  });
  fireEvent.click(screen.getByLabelText('Confirmo la intervención y su impacto'));
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(body).toMatchObject({
      expectedVersion: 4,
      action: 'RESTRICT',
      reason: 'Incumplimiento documentado',
    }),
  );
});

it('omits a blank search instead of sending an invalid optional query', async () => {
  const api = slice3Api(
    (p) => (p.startsWith('/admin/listings?') ? response(page([])) : undefined),
    true,
  );
  renderApp('/administracion');
  await screen.findByText('Sin resultados.');
  const call = api.mock.calls.find(([p]) => String(p).includes('/admin/listings?'));
  expect(new URL(String(call?.[0]), 'https://test.invalid').searchParams.get('q')).toBeNull();
});
