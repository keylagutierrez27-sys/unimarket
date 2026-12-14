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
it('quitar foto envía null explícito y refresca la vista sin archivo vacío', async () => {
  let current = {
    ...user,
    avatarMediaId: 'avatar-original',
    avatarUrl: '/avatar-original',
  } as typeof user;
  const fetch = mockApi((path, options) => {
    if (path === '/me' && options.method === 'PATCH') {
      const body = JSON.parse(options.body as string);
      current = {
        ...current,
        ...body,
        avatarUrl: body.avatarMediaId === null ? null : current.avatarUrl,
        version: current.version + 1,
      };
      return response(current);
    }
    if (path === '/me') return response(current);
    if (path === '/auth/session') return response({ ...authenticated, user: current });
  }, authenticated);
  renderApp('/perfil');
  fireEvent.click(await screen.findByRole('button', { name: 'Quitar foto' }));
  await screen.findByText(/Foto quitada de la vista previa/);
  expect(screen.queryByAltText('Vista previa de imagen seleccionada')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  await screen.findByText('Perfil actualizado.');
  expect(screen.queryByAltText('Foto de ' + user.displayName)).toBeNull();
  const patch = fetch.mock.calls.find(([, o]) => o?.method === 'PATCH');
  expect(JSON.parse(patch![1]!.body as string)).toMatchObject({ avatarMediaId: null });
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/me/media'))).toBe(false);
});
it('guardar texto sin elegir archivo conserva la foto y no envía campo de imagen', async () => {
  const photoUser = { ...user, avatarMediaId: 'existing-photo' };
  const fetch = mockApi(
    (p, o) =>
      p === '/me'
        ? response(o.method === 'PATCH' ? { ...photoUser, version: 2 } : photoUser)
        : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const input = await screen.findByLabelText('Foto de perfil');
  fireEvent.change(input, { target: { files: [] } });
  fireEvent.change(screen.getByLabelText('Sobre mí'), { target: { value: 'Descripción editada' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar perfil' }));
  await screen.findByText('Perfil actualizado.');
  const patch = fetch.mock.calls.find(([, o]) => o?.method === 'PATCH');
  expect(JSON.parse(patch![1]!.body as string)).not.toHaveProperty('avatarMediaId');
  expect(new Headers(patch![1]!.headers).get('Content-Type')).toBe('application/json');
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/me/media'))).toBe(false);
});
it('acepta arrastrar una foto jfif y permite cambiarla sin quitarla antes', async () => {
  let uploads = 0;
  mockApi(
    (p, o) =>
      p === '/me'
        ? response({ ...user, avatarMediaId: 'existing' })
        : p === '/me/media' && o.method === 'POST'
          ? (uploads++, response({ mediaId: 'new-photo', previewUrl: '/new-photo' }, 201))
          : undefined,
    authenticated,
  );
  renderApp('/perfil');
  const input = await screen.findByLabelText('Foto de perfil');
  fireEvent.drop(input.closest('label')!, {
    dataTransfer: { files: [new File(['jpeg'], 'foto.jfif', { type: 'image/jfif' })] },
  });
  await waitFor(() => expect(uploads).toBe(1));
  await screen.findByText('Imagen 1');
  expect(
    (screen.getByRole('button', { name: 'Guardar perfil' }) as HTMLButtonElement).disabled,
  ).toBe(false);
});
