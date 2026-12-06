import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { createApplication } from '../../src/composition';
import { validateConfig } from '../../src/platform/config';
import images from '../fixtures/valid-images.json';
it('devuelve tokens consumibles en modo test, conserva un solo uso y no filtra en duplicados', async () => {
  const f = await fixture();
  const signup = await f.request('/auth/register', 'POST', {
    email: 'dev@unsch.edu.pe',
    displayName: 'Alumno prueba',
    password: 'strong password 123',
  });
  const { verificationToken } = (await signup.json()) as { verificationToken: string };
  expect(verificationToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(signup.headers.get('Cache-Control')).toBe('no-store');
  expect((await f.request('/auth/verify-email', 'POST', { token: verificationToken })).status).toBe(
    204,
  );
  expect((await f.request('/auth/verify-email', 'POST', { token: verificationToken })).status).toBe(
    400,
  );
  const reset = (await (
    await f.request('/auth/forgot-password', 'POST', { email: 'dev@unsch.edu.pe' })
  ).json()) as { resetToken: string };
  expect(reset.resetToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(
    (
      await f.request('/auth/reset-password', 'POST', {
        token: reset.resetToken,
        password: 'another password 123',
      })
    ).status,
  ).toBe(204);
  const duplicate = await (
    await f.request('/auth/register', 'POST', {
      email: 'dev@unsch.edu.pe',
      displayName: 'Alumno prueba',
      password: 'strong password 123',
    })
  ).json();
  expect(duplicate).not.toHaveProperty('verificationToken');
  expect(
    await (
      await f.request('/auth/forgot-password', 'POST', { email: 'missing@unsch.edu.pe' })
    ).json(),
  ).not.toHaveProperty('resetToken');
});
it('no devuelve tokens con Resend y rechaza MAIL_MODE=test fuera de desarrollo/pruebas', async () => {
  const f = await fixture();
  for (const appEnv of ['development', 'staging', 'production']) {
    const env = {
      ...f.bindings,
      APP_ENV: appEnv,
      MAIL_MODE: 'resend',
      RESEND_API_KEY: 'synthetic-resend-key',
    };
    const app = createApplication(env);
    const email = appEnv + '@unsch.edu.pe';
    for (const [path, body] of [
      ['register', { email, displayName: 'Alumno prueba', password: 'strong password 123' }],
      ['resend-verification', { email }],
      ['forgot-password', { email }],
    ] as const) {
      const response = await app.app.fetch(
        new Request(env.APP_ORIGIN + '/api/v1/auth/' + path, {
          method: 'POST',
          headers: { Origin: env.APP_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        env,
      );
      expect(response.status).toBe(202);
      expect(await response.json()).toEqual({
        message: 'Si corresponde, recibirá instrucciones por correo.',
      });
    }
  }
  for (const APP_ENV of ['staging', 'production'])
    expect(() => validateConfig({ ...f.bindings, APP_ENV })).toThrow();
});
it('acepta JFIF JPEG/pjpeg, normaliza metadatos y rechaza bytes falsos o exceso de 5 MB', async () => {
  const f = await fixture(),
    a = await f.student();
  const valid = Uint8Array.from(atob(images['image/jpeg']), (c) => c.charCodeAt(0));
  for (const mime of ['image/jpeg', 'image/pjpeg']) {
    const form = new FormData();
    form.set('purpose', 'PROFILE');
    form.set('file', new File([valid], 'foto.jfif', { type: mime }));
    const response = await f.request('/me/media', 'POST', form, a);
    expect(response.status).toBe(201);
    const body = (await response.json()) as { mime: string; mediaId: string };
    expect(body.mime).toBe('image/jpeg');
    const preview = await f.request('/me/media/' + body.mediaId, 'GET', undefined, a);
    expect(preview.headers.get('Content-Type')).toBe('image/jpeg');
    expect(new Uint8Array(await preview.arrayBuffer())).toEqual(valid);
  }
  for (const bytes of [new TextEncoder().encode('fake JPEG'), new Uint8Array(5000001)]) {
    const form = new FormData();
    form.set('purpose', 'PROFILE');
    form.set('file', new File([bytes], 'foto.jfif', { type: 'image/pjpeg' }));
    expect([413, 415]).toContain((await f.request('/me/media', 'POST', form, a)).status);
  }
});
