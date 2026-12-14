import { it, expect, vi } from 'vitest';
import { fixture } from '../support/fixture';
import { createApplication } from '../../src/composition';
import { validateConfig } from '../../src/platform/config';
for (const mode of ['brevo', 'resend'] as const) {
  it(`registro directo sin envío y recuperación real con ${mode}`, async () => {
    const f = await fixture();
    const env = {
      ...f.bindings,
      MAIL_MODE: mode,
      MAIL_FROM: 'UniMarket <cuentas@unsch.edu.pe>',
      BREVO_API_KEY: 'synthetic-brevo',
      RESEND_API_KEY: 'synthetic-resend',
    };
    const application = createApplication(env, { now: f.now });
    const bodies: Record<string, unknown>[] = [];
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      expect(String(url)).toBe(
        mode === 'brevo' ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails',
      );
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json(mode === 'brevo' ? { messageId: 'accepted' } : { id: 'accepted' }, {
        status: 201,
      });
    });
    const credentials = { email: 'real@unsch.edu.pe', password: 'strong password 123' };
    const request = (path: string, body: unknown) =>
      application.app.fetch(
        new Request(env.APP_ORIGIN + '/api/v1/auth/' + path, {
          method: 'POST',
          headers: { Origin: env.APP_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        env,
      );
    try {
      expect(
        (await request('register', { ...credentials, displayName: 'Alumno directo' })).status,
      ).toBe(202);
      expect((await request('login', credentials)).status).toBe(200);
      await application.mail.flush();
      expect(network).not.toHaveBeenCalled();
      for (let i = 0; i < 2; i++) {
        const response = await request('forgot-password', { email: credentials.email });
        expect(await response.json()).not.toHaveProperty('resetToken');
        await application.mail.flush();
      }
      expect(bodies).toHaveLength(2);
      const token = (i: number) =>
        String(bodies[i]![mode === 'brevo' ? 'textContent' : 'text']).match(
          /#token=([A-Za-z0-9_-]+)/,
        )![1];
      expect(
        (await request('reset-password', { token: token(0), password: 'another password 123' }))
          .status,
      ).toBe(400);
      expect(
        (await request('reset-password', { token: token(1), password: 'another password 123' }))
          .status,
      ).toBe(204);
      expect(
        (await request('reset-password', { token: token(1), password: 'another password 123' }))
          .status,
      ).toBe(400);
      expect(
        (await request('login', { ...credentials, password: 'another password 123' })).status,
      ).toBe(200);
    } finally {
      network.mockRestore();
    }
  });
}
it('registro e inicio de sesión no dependen de credenciales de correo', async () => {
  const f = await fixture();
  const env = { ...f.bindings, MAIL_MODE: 'brevo', BREVO_API_KEY: undefined, MAIL_FROM: '' };
  const app = createApplication(env);
  for (const [path, body] of [
    [
      'register',
      { email: 'direct@unsch.edu.pe', displayName: 'Alumno', password: 'strong password 123' },
    ],
    ['login', { email: 'direct@unsch.edu.pe', password: 'strong password 123' }],
  ] as const) {
    const response = await app.app.fetch(
      new Request(env.APP_ORIGIN + '/api/v1/auth/' + path, {
        method: 'POST',
        headers: { Origin: env.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      env,
    );
    expect(response.status).toBe(path === 'register' ? 202 : 200);
  }
  expect(() => validateConfig({ ...env, APP_BASE_URL: 'https://evil.test/path' })).toThrow();
});
it('fallo de Brevo conserva recuperación y reintenta con la misma clave', async () => {
  const f = await fixture();
  await f.register();
  const env = { ...f.bindings, MAIL_MODE: 'brevo', BREVO_API_KEY: 'synthetic' };
  const app = createApplication(env, { now: f.now });
  await app.users.resend('a@unsch.edu.pe', 'local', 'RESET_PASSWORD');
  const network = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response('failure', { status: 503 }))
    .mockResolvedValueOnce(Response.json({ messageId: 'retry' }));
  try {
    await app.mail.flush();
    expect(
      (await env.DB.prepare('SELECT status FROM notifications_email_tasks').first())!.status,
    ).toBe('FAILED');
    f.advance(61);
    await app.mail.flush();
    expect(
      (await env.DB.prepare('SELECT status FROM notifications_email_tasks').first())!.status,
    ).toBe('SENT');
    const keys = network.mock.calls.map(
      ([, init]) => JSON.parse(String(init?.body)).headers.IdempotencyKey,
    );
    expect(keys[0]).toBe(keys[1]);
  } finally {
    network.mockRestore();
  }
});
