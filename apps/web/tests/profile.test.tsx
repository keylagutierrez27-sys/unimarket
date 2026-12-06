import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { mockApi, renderApp, response, failure, authenticated, user } from './support';
it('permite seleccionar JFIF pjpeg y mantiene el límite de 5 MB', async () => {
  let uploads = 0;
  mockApi(
    (p, o) =>
      p === '/me/media' && o.method === 'POST'
        ? (uploads++, response({ mediaId: 'jfif', previewUrl: '/jfif' }, 201))
        : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const input = await screen.findByLabelText('Foto de perfil');
  expect(input.getAttribute('accept')).toContain('.jfif');
  fireEvent.change(input, {
    target: { files: [new File([new Uint8Array(5000001)], 'large.jfif', { type: 'image/pjpeg' })] },
  });
  await screen.findByText(/Elige imágenes JPG/);
  expect(uploads).toBe(0);
  fireEvent.change(input, {
    target: { files: [new File(['jpeg'], 'foto.jfif', { type: 'image/pjpeg' })] },
  });
  await screen.findByText('Imagen 1');
  expect(uploads).toBe(1);
});
it('conserva el borrador ante conflicto y envía versión y CSRF', async () => {
  let attempts = 0;
  const fetch = mockApi(
    (path, o) =>
      path === '/me' && o.method === 'PATCH'
        ? ++attempts === 1
          ? failure(409, 'El perfil cambió')
          : response({ ...user, version: 3 })
        : path === '/me'
          ? response({ ...user, version: 2 })
          : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const name = await screen.findByLabelText('Nombre visible');
  fireEvent.change(name, { target: { value: 'Mi nombre editado' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  fireEvent.click(
    await screen.findByRole('button', { name: 'Usar versión actual y conservar mi borrador' }),
  );
  expect((name as HTMLInputElement).value).toBe('Mi nombre editado');
  await screen.findByText(/Actualizamos la versión/);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  await screen.findByText('Perfil actualizado.');
  const calls = fetch.mock.calls.filter(
    ([p, o]) => String(p).endsWith('/me') && o?.method === 'PATCH',
  );
  expect(JSON.parse(calls[1][1]!.body as string)).toMatchObject({
    expectedVersion: 2,
    displayName: 'Mi nombre editado',
  });
  expect(new Headers(calls[1][1]!.headers).get('X-CSRF-Token')).toBe('test-csrf-token');
});
it('rechaza formato y cupo antes de subir, permite reintentar carga fallida', async () => {
  let attempts = 0;
  const fetch = mockApi(
    (p, o) =>
      p === '/me/media' && o.method === 'POST'
        ? ++attempts === 1
          ? failure(503, 'Carga interrumpida')
          : response({ mediaId: 'photo', previewUrl: '/photo' }, 201)
        : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const input = await screen.findByLabelText('Foto de perfil');
  fireEvent.change(input, {
    target: { files: [new File(['pdf'], 'a.pdf', { type: 'application/pdf' })] },
  });
  await screen.findByText(/Elige imágenes JPG/);
  expect(attempts).toBe(0);
  fireEvent.change(input, {
    target: {
      files: [
        new File(['png'], 'a.png', { type: 'image/png' }),
        new File(['png'], 'b.png', { type: 'image/png' }),
      ],
    },
  });
  await screen.findByText(/Puedes añadir hasta 1/);
  expect(attempts).toBe(0);
  fireEvent.change(input, {
    target: { files: [new File(['png'], 'a.png', { type: 'image/png' })] },
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar imagen 1' }));
  await waitFor(() => expect(attempts).toBe(2));
  await screen.findByText('Imagen 1');
  expect(fetch.mock.calls.filter(([p]) => String(p).endsWith('/me/media'))).toHaveLength(2);
});
