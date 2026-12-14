import { describe, it, expect } from 'vitest';
import { fixture } from '../support/fixture';
describe('M01 registro y tokens D1', () => {
  it('siembra directorios y verifica token una sola vez', async () => {
    const f = await fixture();
    expect(
      ((await (await f.request('/faculties')).json()) as { items: unknown[] }).items,
    ).toHaveLength(9);
    expect(
      ((await (await f.request('/schools')).json()) as { items: unknown[] }).items,
    ).toHaveLength(28);
    const { token } = await f.legacyPending();
    expect((await f.request('/auth/verify-email', 'POST', { token })).status).toBe(204);
    expect((await f.request('/auth/verify-email', 'POST', { token })).status).toBe(400);
  });
  it('rechaza dominio ajeno y propiedad desconocida de rol', async () => {
    const f = await fixture();
    expect(
      (
        await f.request('/auth/register', 'POST', {
          email: 'a@example.com',
          displayName: 'Alumno',
          password: 'strong password 123',
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await f.request('/auth/register', 'POST', {
          email: 'a@unsch.edu.pe',
          displayName: 'Alumno',
          password: 'strong password 123',
          role: 'ADMIN',
        })
      ).status,
    ).toBe(422);
  });
  it('normaliza registro duplicado, incluida carrera', async () => {
    const f = await fixture();
    const input = {
      email: ' Dupe@UNSCH.EDU.PE ',
      displayName: 'Alumno',
      password: 'strong password 123',
    };
    const responses = await Promise.all([
      f.request('/auth/register', 'POST', input),
      f.request('/auth/register', 'POST', input),
    ]);
    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    const n = await f.bindings.DB.prepare('SELECT count(*) n FROM users_accounts').first<{
      n: number;
    }>();
    expect(n!.n).toBe(1);
  });
  it('un consumo concurrente aplica exactamente una vez', async () => {
    const f = await fixture();
    const { token } = await f.legacyPending();
    const r = await Promise.all([
      f.request('/auth/verify-email', 'POST', { token }),
      f.request('/auth/verify-email', 'POST', { token }),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual([204, 400]);
    expect(
      (await f.bindings.DB.prepare('SELECT count(*) n FROM users_auth_consumptions').first<{
        n: number;
      }>())!.n,
    ).toBe(1);
  });
  it('límite exclusivo 24h e invalida enlace al reenviar', async () => {
    const f = await fixture();
    const { token } = await f.legacyPending();
    await f.request('/auth/resend-verification', 'POST', { email: 'a@unsch.edu.pe' });
    await f.mail.flush();
    const latest = f.mails.at(-1)!.url.split('#token=')[1];
    expect((await f.request('/auth/verify-email', 'POST', { token })).status).toBe(400);
    f.advance(86400);
    expect((await f.request('/auth/verify-email', 'POST', { token: latest })).status).toBe(400);
  });
  it('válido inmediatamente antes de vencer', async () => {
    const f = await fixture();
    const { token } = await f.legacyPending();
    f.advance(86399);
    expect((await f.request('/auth/verify-email', 'POST', { token })).status).toBe(204);
  });
  it('correo pendiente cifrado y reintento sin duplicar cuenta', async () => {
    const f = await fixture();
    await f.register();
    await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
    const row = await f.bindings.DB.prepare(
      'SELECT encrypted_payload FROM notifications_email_tasks',
    ).first<{ encrypted_payload: string }>();
    expect(row!.encrypted_payload).not.toContain('#token=');
    expect(row!.encrypted_payload).not.toContain('a@unsch.edu.pe');
    expect(
      (await f.request('/auth/resend-verification', 'POST', { email: 'missing@unsch.edu.pe' }))
        .status,
    ).toBe(202);
  });
});
