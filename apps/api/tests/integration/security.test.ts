import { it, expect, describe, vi } from 'vitest';
import { fixture } from '../support/fixture';
import { createApplication } from '../../src/composition';
import { validateConfig } from '../../src/platform/config';
import { WebCryptoSecurity } from '../../src/modules/users/infrastructure/web-crypto-security';
describe('permisos y fallos de dependencias', () => {
  it('rechaza Origin incorrecto, CSRF ausente y datos SQL hostiles', async () => {
    const f = await fixture(),
      a = await f.student();
    const r = await f.app.fetch(
      new Request(f.bindings.APP_ORIGIN + '/api/v1/me', {
        method: 'PATCH',
        headers: {
          Origin: 'https://attacker.test',
          'Content-Type': 'application/json',
          Cookie: a.cookie,
          'X-CSRF-Token': a.csrf,
        },
        body: JSON.stringify({ expectedVersion: 1, displayName: 'Ataque' }),
      }),
      f.bindings,
    );
    expect(r.status).toBe(403);
    expect(
      (
        await f.request(
          '/me',
          'PATCH',
          { expectedVersion: 1, displayName: 'Ataque' },
          { ...a, csrf: '' },
        )
      ).status,
    ).toBe(403);
    expect(
      (await f.request('/catalog?q=' + encodeURIComponent("';DROP TABLE users_accounts;--")))
        .status,
    ).toBe(200);
    expect(
      (await f.bindings.DB.prepare('SELECT count(*) n FROM users_accounts').first<{ n: number }>())!
        .n,
    ).toBe(1);
  });
  it('producción exige dominio, correo real y cookie Secure', async () => {
    const f = await fixture();
    expect(() =>
      validateConfig({ ...f.bindings, APP_ENV: 'production', DEV_ALLOW_ANY_EMAIL: 'true' }),
    ).toThrow();
    expect(() => validateConfig({ ...f.bindings, APP_ENV: 'staging' })).toThrow();
    const a = await f.student();
    const bindings = {
      ...f.bindings,
      APP_ENV: 'production',
      MAIL_MODE: 'resend',
      RESEND_API_KEY: 'synthetic-test-key',
    };
    const other = createApplication(bindings, { now: f.now, cache: f.cache });
    const r = await other.app.fetch(
      new Request(bindings.APP_ORIGIN + '/api/v1/auth/login', {
        method: 'POST',
        headers: { Origin: bindings.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@unsch.edu.pe', password: 'strong password 123' }),
      }),
      bindings,
    );
    expect(r.status).toBe(200);
    expect(r.headers.get('Set-Cookie')).toContain('Secure');
    expect(a.id).toBeTruthy();
  });
  it('dominio institucional estricto incluso con flag de desarrollo', async () => {
    const f = await fixture();
    const bindings = { ...f.bindings, DEV_ALLOW_ANY_EMAIL: 'true' };
    const other = createApplication(bindings, { now: f.now, cache: f.cache });
    const r = await other.app.fetch(
      new Request(bindings.APP_ORIGIN + '/api/v1/auth/register', {
        method: 'POST',
        headers: { Origin: bindings.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'person@example.com',
          displayName: 'Prueba',
          password: 'strong password 123',
        }),
      }),
      bindings,
    );
    expect(r.status).toBe(422);
    expect(
      await f.bindings.DB.prepare(
        "SELECT id FROM users_accounts WHERE email='person@example.com'",
      ).first(),
    ).toBeNull();
  });
  it('JWT adulterado, audiencia e issuer incorrectos no autentican', async () => {
    const f = await fixture(),
      a = await f.student();
    const raw = a.cookie.split('=')[1],
      parts = raw.split('.');
    parts[1] = parts[1].slice(0, -2) + 'xx';
    expect(
      (await f.request('/me', 'GET', undefined, { ...a, cookie: 'um_session=' + parts.join('.') }))
        .status,
    ).toBe(401);
    const alternate = new WebCryptoSecurity({
      ...f.bindings,
      JWT_AUDIENCE: 'wrong',
      JWT_ISSUER: 'wrong',
    });
    const claims = await f.security.verify(raw, f.now());
    const bad = await alternate.sign(claims);
    expect(
      (await f.request('/me', 'GET', undefined, { ...a, cookie: 'um_session=' + bad })).status,
    ).toBe(401);
  });
  it('rate limit es persistente y no expone IP en claro', async () => {
    const f = await fixture();
    for (let i = 0; i < 10; i++)
      expect(
        (
          await f.request('/auth/login', 'POST', {
            email: 'missing@unsch.edu.pe',
            password: 'wrong',
          })
        ).status,
      ).toBe(401);
    const r = await f.request('/auth/login', 'POST', {
      email: 'missing@unsch.edu.pe',
      password: 'wrong',
    });
    expect(r.status).toBe(429);
    expect(Number(r.headers.get('Retry-After'))).toBeGreaterThan(0);
    const row = await f.bindings.DB.prepare(
      "SELECT key_hash FROM users_rate_limits WHERE scope='login-email'",
    ).first<{ key_hash: string }>();
    expect(row!.key_hash).not.toContain('missing');
  });
  it('fallo de proveedor conserva cuenta y tarea reintentable', async () => {
    const f = await fixture();
    const badEnv = { ...f.bindings, MAIL_MODE: 'resend', RESEND_API_KEY: 'synthetic-test-key' };
    const app = createApplication(badEnv, { now: f.now, cache: f.cache });
    const response = await app.app.fetch(
      new Request(badEnv.APP_ORIGIN + '/api/v1/auth/register', {
        method: 'POST',
        headers: { Origin: badEnv.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'a@unsch.edu.pe',
          displayName: 'Prueba',
          password: 'strong password 123',
        }),
      }),
      badEnv,
    );
    expect(response.status).toBe(202);
    await app.app.fetch(
      new Request(badEnv.APP_ORIGIN + '/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { Origin: badEnv.APP_ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'a@unsch.edu.pe' }),
      }),
      badEnv,
    );
    const mock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('failure', { status: 503 }));
    try {
      await app.mail.flush();
      expect(
        (await f.bindings.DB.prepare('SELECT count(*) n FROM users_accounts').first<{
          n: number;
        }>())!.n,
      ).toBe(1);
      const task = await f.bindings.DB.prepare(
        'SELECT status,attempts,last_error_code FROM notifications_email_tasks',
      ).first<{ status: string; attempts: number; last_error_code: string }>();
      expect(task).toEqual({ status: 'FAILED', attempts: 1, last_error_code: 'DELIVERY_FAILED' });
    } finally {
      mock.mockRestore();
    }
  });
  it('verifica y rota pepper sin romper login de cuentas ni revelar inexistentes', async () => {
    const f = await fixture(),
      a = await f.student();
    const bindings = {
      ...f.bindings,
      PASSWORD_PEPPER: 'new-test-pepper-at-least-32-characters',
      PASSWORD_PEPPER_VERSION: 'v2',
      PASSWORD_PEPPERS: JSON.stringify({ v1: f.bindings.PASSWORD_PEPPER }),
    };
    const other = createApplication(bindings, { now: f.now, cache: f.cache });
    const request = (email: string) =>
      other.app.fetch(
        new Request(bindings.APP_ORIGIN + '/api/v1/auth/login', {
          method: 'POST',
          headers: { Origin: bindings.APP_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'strong password 123' }),
        }),
        bindings,
      );
    expect((await request('a@unsch.edu.pe')).status).toBe(200);
    expect((await request('missing@unsch.edu.pe')).status).toBe(401);
    expect(
      (await f.bindings.DB.prepare('SELECT password_pepper_version FROM users_accounts WHERE id=?')
        .bind(a.id)
        .first<{ password_pepper_version: string }>())!.password_pepper_version,
    ).toBe('v2');
  });
});
