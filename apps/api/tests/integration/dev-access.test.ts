import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { createApplication } from '../../src/composition';
import { validateConfig } from '../../src/platform/config';
import images from '../fixtures/valid-images.json';
it('registro directo no devuelve token ni encola correo y recuperación conserva token test', async () => {
  const f = await fixture();
  await f.register();
  const login = await f.request('/auth/login', 'POST', {
    email: 'a@unsch.edu.pe',
    password: 'strong password 123',
  });
  expect(login.status).toBe(200);
  expect(f.mails).toHaveLength(0);
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) AS n FROM notifications_email_tasks').first<{
      n: number;
    }>())!.n,
  ).toBe(0);
  const reset = await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
  expect(await reset.json()).toHaveProperty('resetToken');
});
it('dominio es estricto aun con DEV_ALLOW_ANY_EMAIL y sin proveedor configurado', async () => {
  const f = await fixture();
  const env = {
    ...f.bindings,
    DEV_ALLOW_ANY_EMAIL: 'true',
    MAIL_MODE: 'brevo',
    BREVO_API_KEY: undefined,
    MAIL_FROM: '',
  };
  const application = createApplication(env);
  for (const email of ['intruso@example.com', 'a@unsch.edu.pe.evil.com', 'a@sub.unsch.edu.pe']) {
    const r = await application.app.fetch(
      new Request(env.APP_ORIGIN + '/api/v1/auth/register', {
        method: 'POST',
        headers: { Origin: env.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, displayName: 'Alumno', password: 'strong password 123' }),
      }),
      env,
    );
    expect(r.status).toBe(422);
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

it('credenciales inválidas y suspensión no se eluden por el registro directo', async () => {
  const f = await fixture();
  await f.register();
  const credentials = { email: 'a@unsch.edu.pe', password: 'strong password 123' };
  expect(
    (await f.request('/auth/login', 'POST', { ...credentials, password: 'wrong' })).status,
  ).toBe(401);
  await f.bindings.DB.prepare('UPDATE users_accounts SET enabled=0 WHERE email=?')
    .bind(credentials.email)
    .run();
  expect((await f.request('/auth/login', 'POST', credentials)).status).toBe(403);
});
