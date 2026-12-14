import { describe, it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { totp } from '../../src/modules/users/infrastructure/web-crypto-security';
describe('sesiones revocables y recuperación', () => {
  it('registro directo accede, credenciales inválidas son genéricas', async () => {
    const f = await fixture();
    await f.register();
    expect(
      (
        await f.request('/auth/login', 'POST', {
          email: 'a@unsch.edu.pe',
          password: 'strong password 123',
        })
      ).status,
    ).toBe(200);
    for (const email of ['a@unsch.edu.pe', 'missing@unsch.edu.pe']) {
      const r = await f.request('/auth/login', 'POST', { email, password: 'incorrect' });
      expect(r.status).toBe(401);
      expect(((await r.json()) as { error: { code: string } }).error.code).toBe(
        'INVALID_CREDENTIALS',
      );
    }
  });
  it('logout revoca realmente e impone CSRF', async () => {
    const f = await fixture(),
      a = await f.student();
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(200);
    expect(
      (await f.request('/auth/logout', 'POST', undefined, { ...a, csrf: 'wrong' })).status,
    ).toBe(403);
    expect((await f.request('/auth/logout', 'POST', undefined, a)).status).toBe(204);
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(401);
    expect((await f.request('/auth/logout', 'POST', undefined, a)).status).toBe(204);
  });
  it('recuperación cambia contraseña e invalida sesiones sin intercambiar propósito', async () => {
    const f = await fixture(),
      a = await f.student();
    const { token: verification } = await f.legacyPending('legacy@unsch.edu.pe');
    expect(
      (
        await f.request('/auth/reset-password', 'POST', {
          token: verification,
          password: 'new strong password',
        })
      ).status,
    ).toBe(400);
    const known = await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
    const unknown = await f.request('/auth/forgot-password', 'POST', {
      email: 'missing@unsch.edu.pe',
    });
    // MAIL_MODE=test deliberately adds a development-only shortcut; the message stays generic.
    const knownBody = (await known.json()) as { message: string; resetToken: string };
    const unknownBody = (await unknown.json()) as { message: string };
    expect(knownBody.message).toBe(unknownBody.message);
    expect(knownBody.resetToken).toBeTruthy();
    expect(unknownBody).not.toHaveProperty('resetToken');
    await f.mail.flush();
    const token = f.mails.at(-1)!.url.split('#token=')[1];
    expect(
      (await f.request('/auth/reset-password', 'POST', { token, password: 'new strong password' }))
        .status,
    ).toBe(204);
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(401);
    expect(
      (
        await f.request('/auth/login', 'POST', {
          email: 'a@unsch.edu.pe',
          password: 'strong password 123',
        })
      ).status,
    ).toBe(401);
    const login = await f.request('/auth/login', 'POST', {
      email: 'a@unsch.edu.pe',
      password: 'new strong password',
    });
    expect(login.status).toBe(200);
    expect(login.headers.get('Set-Cookie')).toContain('HttpOnly');
    expect(login.headers.get('Set-Cookie')).toContain('SameSite=Lax');
    expect(await login.json()).not.toHaveProperty('jwt');
  });
  it('dos recuperaciones del mismo token solo aplican una contraseña', async () => {
    const f = await fixture();
    await f.student();
    await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
    await f.mail.flush();
    const token = f.mails.at(-1)!.url.split('#token=')[1];
    const results = await Promise.all([
      f.request('/auth/reset-password', 'POST', { token, password: 'password choice alpha' }),
      f.request('/auth/reset-password', 'POST', { token, password: 'password choice bravo' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 400]);
    const outcomes = await Promise.all(
      ['password choice alpha', 'password choice bravo'].map((password) =>
        f.request('/auth/login', 'POST', { email: 'a@unsch.edu.pe', password }),
      ),
    );
    expect(outcomes.map((r) => r.status).sort()).toEqual([200, 401]);
  });
  it('cuenta restringida no usa JWT previo y logout sigue revocándolo', async () => {
    const f = await fixture(),
      a = await f.student();
    await f.bindings.DB.prepare('UPDATE users_accounts SET enabled=0 WHERE id=?').bind(a.id).run();
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(403);
    expect((await f.request('/auth/logout', 'POST', undefined, a)).status).toBe(204);
    await f.bindings.DB.prepare('UPDATE users_accounts SET enabled=1 WHERE id=?').bind(a.id).run();
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(401);
  });
  it('expira sesión a las 24 horas', async () => {
    const f = await fixture(),
      a = await f.student();
    f.advance(86400);
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(401);
  });
  it('ADMIN necesita OTP y un paso no puede reutilizarse', async () => {
    const f = await fixture(),
      a = await f.student();
    const secret = 'JBSWY3DPEHPK3PXP';
    await f.bindings.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?")
      .bind(a.id)
      .run();
    await f.bindings.DB.prepare(
      'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at) VALUES(?,?,?,?)',
    )
      .bind(a.id, await f.security.encrypt(secret), 'v1', f.now())
      .run();
    expect((await f.request('/me', 'GET', undefined, a)).status).toBe(403);
    const b = { email: 'a@unsch.edu.pe', password: 'strong password 123' };
    const login = await f.request('/auth/login', 'POST', b);
    expect(login.status).toBe(202);
    expect(login.headers.has('Set-Cookie')).toBe(false);
    const challenge = (await login.json()) as { challengeId: string };
    const code = await totp(secret, Math.floor(f.now() / 30));
    const first = await f.request('/auth/mfa/verify', 'POST', {
      challengeId: challenge.challengeId,
      code,
    });
    expect(first.status).toBe(200);
    expect(
      (await f.request('/auth/mfa/verify', 'POST', { challengeId: challenge.challengeId, code }))
        .status,
    ).toBe(401);
    const next = (await (await f.request('/auth/login', 'POST', b)).json()) as {
      challengeId: string;
    };
    expect(
      (await f.request('/auth/mfa/verify', 'POST', { challengeId: next.challengeId, code })).status,
    ).toBe(401);
  });
  it('desafío ADMIN caduca y rechaza más de cinco intentos', async () => {
    const f = await fixture(),
      a = await f.student();
    await f.bindings.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?")
      .bind(a.id)
      .run();
    const b = { email: 'a@unsch.edu.pe', password: 'strong password 123' };
    const { challengeId } = (await (await f.request('/auth/login', 'POST', b)).json()) as {
      challengeId: string;
    };
    for (let i = 0; i < 6; i++)
      expect(
        (await f.request('/auth/mfa/verify', 'POST', { challengeId, code: '000000' })).status,
      ).toBe(401);
    const row = await f.bindings.DB.prepare('SELECT attempts FROM users_mfa_challenges WHERE id=?')
      .bind(challengeId)
      .first<{ attempts: number }>();
    expect(row!.attempts).toBe(5);
    f.advance(300);
    expect(
      (await f.request('/auth/mfa/verify', 'POST', { challengeId, code: '000000' })).status,
    ).toBe(401);
  });
});
