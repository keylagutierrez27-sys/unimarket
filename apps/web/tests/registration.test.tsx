import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { mockApi, renderApp, response } from './support';
import { takeMailToken } from '../src/app/mail-token';
it('registra estudiante y explica la verificación pendiente', async () => {
  const fetch = mockApi((path) =>
    path === '/auth/register' ? response({ message: 'ok' }, 202) : undefined,
  );
  renderApp('/registro');
  fireEvent.change(screen.getByLabelText('Nombre visible'), {
    target: { value: 'Nueva estudiante' },
  });
  fireEvent.change(screen.getByLabelText(/^Correo institucional/), {
    target: { value: 'nuevo@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText(/^Contraseña/), {
    target: { value: 'secure password 123' },
  });
  fireEvent.change(screen.getByLabelText('Repetir contraseña'), {
    target: { value: 'secure password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }));
  expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy();
  const call = fetch.mock.calls.find(([path]) => String(path).endsWith('/auth/register'));
  expect(JSON.parse(call![1]!.body as string)).not.toHaveProperty('role');
});
it('retira fragmento y no consume el token por abrir la página', async () => {
  window.history.replaceState({}, '', '/verificar#token=' + 't'.repeat(43));
  const token = takeMailToken();
  expect(window.location.hash).toBe('');
  const fetch = mockApi((path) =>
    path === '/auth/verify-email' ? response(null, 204) : undefined,
  );
  renderApp('/verificar', token);
  await waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(0));
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/auth/verify-email'))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar mi correo' }));
  expect(await screen.findByRole('heading', { name: 'Correo verificado' })).toBeTruthy();
});
