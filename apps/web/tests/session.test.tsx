import { it, expect } from 'vitest';
import { screen, fireEvent, act } from '@testing-library/react';
import { mockApi, renderApp, response, failure, authenticated } from './support';
it('una respuesta anónima iniciada antes del login no reemplaza la sesión nueva', async () => {
  let resolveSession!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    resolveSession = resolve;
  });
  mockApi((path) =>
    path === '/auth/session'
      ? pending
      : path === '/auth/login'
        ? response(authenticated)
        : undefined,
  );
  renderApp('/login');
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'a@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'secure password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  await screen.findByRole('heading', { name: 'Mis publicaciones' });
  await act(async () => {
    resolveSession(response({ user: null, csrfToken: null, expiresAt: null }));
  });
  expect(screen.getByRole('heading', { name: 'Mis publicaciones' })).toBeTruthy();
});
it('recupera desde resetToken de prueba sin ponerlo en la URL', async () => {
  const token = 'r'.repeat(43),
    fetch = mockApi((p) =>
      p === '/auth/forgot-password'
        ? response({ message: 'ok', resetToken: token }, 202)
        : p === '/auth/reset-password'
          ? response(null, 204)
          : undefined,
    );
  renderApp('/recuperar');
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'dev@unsch.edu.pe' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar instrucciones' }));
  fireEvent.click(await screen.findByRole('link', { name: 'Restablecer ahora (Modo Prueba)' }));
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
    target: { value: 'another strong password' },
  });
  fireEvent.change(screen.getByLabelText('Repetir contraseña'), {
    target: { value: 'another strong password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar nueva contraseña' }));
  await screen.findByRole('heading', { name: 'Contraseña actualizada' });
  const call = fetch.mock.calls.find(([p]) => String(p).endsWith('/auth/reset-password'));
  expect(JSON.parse(call![1]!.body as string).token).toBe(token);
});
it('un 401 conserva el borrador al volver a iniciar sesión en la misma cuenta', async () => {
  mockApi(
    (p, o) =>
      p === '/me' && o.method === 'PATCH'
        ? failure(401, 'Sesión vencida')
        : p === '/auth/login'
          ? response(authenticated)
          : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const field = await screen.findByLabelText('Nombre visible');
  fireEvent.change(field, { target: { value: 'Borrador sin perder' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  fireEvent.click(await screen.findByRole('link', { name: 'Inicia sesión para continuar' }));
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'alumno@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'secure password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  expect(((await screen.findByLabelText('Nombre visible')) as HTMLInputElement).value).toBe(
    'Borrador sin perder',
  );
});
it('login rehidrata sesión sin guardar JWT en storage', async () => {
  mockApi((path) => (path === '/auth/login' ? response(authenticated) : undefined));
  renderApp('/login');
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'alumno@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'secure password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  expect(await screen.findByRole('heading', { name: 'Mis publicaciones' })).toBeTruthy();
  expect(window.localStorage.length).toBe(0);
  expect(window.sessionStorage.length).toBe(0);
});
it('ADMIN completa OTP antes de acceder', async () => {
  mockApi((path) =>
    path === '/auth/login'
      ? response(
          { requiresMfa: true, challengeId: 'challenge', expiresAt: '2027-01-01T00:00:00Z' },
          202,
        )
      : path === '/auth/mfa/verify'
        ? response(authenticated)
        : undefined,
  );
  renderApp('/login');
  fireEvent.change(screen.getByLabelText('Correo institucional'), {
    target: { value: 'admin@unsch.edu.pe' },
  });
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'secure password 123' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
  const otp = await screen.findByLabelText('Código de autenticación');
  fireEvent.change(otp, { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verificar código' }));
  expect(await screen.findByRole('heading', { name: 'Mis publicaciones' })).toBeTruthy();
});
it('un fallo de logout conserva la sesión y permite reintentar', async () => {
  mockApi(
    (path) => (path === '/auth/logout' ? failure(503, 'Servicio no disponible') : undefined),
    authenticated,
  );
  renderApp('/perfil');
  await screen.findByLabelText('Nombre visible');
  fireEvent.click(screen.getByRole('button', { name: /Menú de cuenta/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
  expect(await screen.findByText(/El cierre no se confirmó/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Mi perfil' })).toBeTruthy();
});
it('solicita recuperación genérica y cambia contraseña solo con confirmación', async () => {
  const fetch = mockApi((path) =>
    path === '/auth/reset-password' ? response(null, 204) : undefined,
  );
  renderApp('/restablecer', 't'.repeat(43));
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), {
    target: { value: 'another strong password' },
  });
  fireEvent.change(screen.getByLabelText('Repetir contraseña'), {
    target: { value: 'another strong password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar nueva contraseña' }));
  expect(await screen.findByRole('heading', { name: 'Contraseña actualizada' })).toBeTruthy();
  expect(
    fetch.mock.calls.some(
      ([p, o]) => String(p).endsWith('/auth/reset-password') && o?.method === 'POST',
    ),
  ).toBe(true);
});
