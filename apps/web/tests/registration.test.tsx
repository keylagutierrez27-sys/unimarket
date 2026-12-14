import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { mockApi, renderApp, response, authenticated } from './support';
import { takeMailToken } from '../src/app/mail-token';
it('registro directo confirma cuenta activa sin reenviar ni consumir correo', async () => {
  const fetch = mockApi((p) =>
    p === '/auth/register' ? response({ message: 'Cuenta registrada' }, 202) : undefined,
  );
  renderApp('/registro');
  fireEvent.change(screen.getByLabelText('Nombre visible'), { target: { value: 'Alumno UNSCH' } });
  fireEvent.change(screen.getByLabelText(/^Correo institucional/), {
    target: { value: 'direct@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText(/^Contraseña/), {
    target: { value: 'strong password 123' },
  });
  fireEvent.change(screen.getByLabelText('Repetir contraseña'), {
    target: { value: 'strong password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Crear mi cuenta' }));
  await screen.findByRole('heading', { name: 'Cuenta activa' });
  expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeTruthy();
  expect(screen.queryByText(/Reenviar correo/)).toBeNull();
  expect(fetch.mock.calls.some(([p]) => /verify-email|resend-verification/.test(String(p)))).toBe(
    false,
  );
});
it('registra estudiante y confirma activación inmediata', async () => {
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
  expect(await screen.findByRole('heading', { name: 'Cuenta activa' })).toBeTruthy();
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

it('login directo acepta sesión sin ofrecer verificación', async () => {
  const fetch = mockApi((p) => (p === '/auth/login' ? response(authenticated) : undefined));
  renderApp('/login');
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'alumno@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'strong password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  await screen.findByRole('heading', { name: 'Mis publicaciones' });
  expect(fetch.mock.calls.some(([p]) => /verify-email|resend-verification/.test(String(p)))).toBe(
    false,
  );
});
it('abre enlace real, retira token de la URL y activa automáticamente una sola vez', async () => {
  const raw = 'e'.repeat(43);
  window.history.replaceState({}, '', '/verify-email?token=' + raw);
  const token = takeMailToken();
  expect(token).toBe(raw);
  expect(window.location.search).toBe('');
  const fetch = mockApi((p) => (p === '/auth/verify-email' ? response(null, 204) : undefined));
  renderApp('/verify-email', token);
  await screen.findByRole('heading', { name: 'Correo verificado' });
  const calls = fetch.mock.calls.filter(([p]) => String(p).endsWith('/auth/verify-email'));
  expect(calls).toHaveLength(1);
  expect(JSON.parse(String(calls[0]![1]!.body))).toEqual({ token: raw });
});
it('enlace expirado conserva reenvío y no inicia sesión', async () => {
  const fetch = mockApi((p) =>
    p === '/auth/verify-email'
      ? response(
          {
            error: { code: 'INVALID_TOKEN', message: 'Enlace inválido o vencido', requestId: 't' },
          },
          400,
        )
      : undefined,
  );
  renderApp('/verify-email', 'x'.repeat(43));
  await screen.findByText('Enlace inválido o vencido');
  expect(screen.getByRole('button', { name: 'Reenviar correo de verificación' })).toBeTruthy();
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/auth/login'))).toBe(false);
});
