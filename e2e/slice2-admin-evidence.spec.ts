import { test, expect, api } from './support/operations';
import { password } from './support/fixtures';
import { totp } from '../apps/api/src/modules/users/infrastructure/web-crypto-security';
import type { S2PaymentDetail } from '../packages/contracts/src/operations';
test('ADMIN con MFA requiere asignación vigente al acuerdo para descargar evidencia', async ({
  operation: f,
  local,
  browser,
}) => {
  await f.accept();
  await f.report();
  const detail = await api<S2PaymentDetail>(f.buyer, '/agreements/' + f.agreementId + '/payment');
  const proof = detail.reports[0].evidenceId;
  const account = await local.seed(),
    secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    now = Math.floor(Date.now() / 1000);
  await local.env.DB.batch([
    local.env.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?").bind(account.id),
    local.env.DB.prepare(
      'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at) VALUES(?,?,?,?)',
    ).bind(account.id, await local.security.encrypt(secret), local.env.AUTH_DATA_KEY_VERSION, now),
  ]);
  const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:5189' }),
    admin = await ctx.newPage();
  try {
    await admin.goto('/login');
    await admin.getByLabel('Correo institucional', { exact: true }).fill(account.email);
    await admin.getByLabel('Contraseña', { exact: true }).fill(password);
    await admin.getByRole('button', { name: 'Ingresar', exact: true }).click();
    await admin
      .getByLabel('Código de autenticación')
      .fill(await totp(secret, Math.floor(Date.now() / 30000)));
    await admin.getByRole('button', { name: 'Verificar código', exact: true }).click();
    await expect(
      admin.getByRole('heading', { name: 'Mis publicaciones', exact: true }),
    ).toBeVisible({ timeout: 15000 });
    const path = '/api/v1/agreements/' + f.agreementId + '/evidence/' + proof;
    expect((await admin.request.get(path)).status()).toBe(404);
    const incident = crypto.randomUUID();
    await local.env.DB.batch([
      local.env.DB.prepare(
        'INSERT INTO trust_incidents(id,reporter_id,target_agreement_id,reason,created_at) VALUES(?,?,?,?,?)',
      ).bind(incident, f.buyerId, f.agreementId, 'Incidencia sintética', now),
      local.env.DB.prepare(
        'INSERT INTO trust_incident_access(incident_id,user_id,granted_by,justification,granted_at) VALUES(?,?,?,?,?)',
      ).bind(incident, account.id, account.id, 'Asignación sintética justificada', now),
    ]);
    const response = await admin.request.get(path);
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toBe('no-store');
    expect((await response.body()).byteLength).toBeGreaterThan(0);
    expect(
      (
        await admin.request.get('/api/v1/agreements/' + f.agreementId + '/payment-details')
      ).status(),
    ).toBe(404);
    await local.env.DB.prepare('UPDATE trust_incident_access SET revoked_at=? WHERE incident_id=?')
      .bind(now, incident)
      .run();
    expect((await admin.request.get(path)).status()).toBe(404);
    expect((await admin.request.get('/api/v1/media/' + proof)).status()).toBe(404);
  } finally {
    await ctx.close();
  }
});
