import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { promoteAdminWithRuntimeKey } from '../../scripts/promote-admin-runtime';
import { totp, unb64 } from '../../src/modules/users/infrastructure/web-crypto-security';

it('promoción atómica conserva contraseña, cifra TOTP con la clave del runtime y revoca sesiones', async () => {
  const f = await fixture(),
    user = await f.student();
  const before = await f.bindings.DB.prepare(
    'SELECT password_hash,password_salt,auth_version FROM users_accounts WHERE id=?',
  )
    .bind(user.id)
    .first<{ password_hash: string; password_salt: string; auth_version: number }>();
  const keys = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt'],
  );
  const job = {
    id: crypto.randomUUID(),
    email: 'a@unsch.edu.pe',
    recipient: await crypto.subtle.exportKey('jwk', keys.publicKey),
  };
  await promoteAdminWithRuntimeKey(f.bindings, job);
  const after = await f.bindings.DB.prepare(
    'SELECT password_hash,password_salt,role,auth_version FROM users_accounts WHERE id=?',
  )
    .bind(user.id)
    .first<{ password_hash: string; password_salt: string; role: string; auth_version: number }>();
  expect(after).toMatchObject({
    password_hash: before!.password_hash,
    password_salt: before!.password_salt,
    role: 'ADMIN',
    auth_version: before!.auth_version + 1,
  });
  expect((await f.request('/me', 'GET', undefined, user)).status).toBe(401);
  const audit = await f.bindings.DB.prepare(
    'SELECT metadata_json FROM administration_audit_entries WHERE id=?',
  )
    .bind(job.id)
    .first<{ metadata_json: string }>();
  const metadata = JSON.parse(audit!.metadata_json) as {
    sealed: string;
    passwordUnchanged: boolean;
  };
  expect(metadata.passwordUnchanged).toBe(true);
  const payload = JSON.parse(
    new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'RSA-OAEP' },
        keys.privateKey,
        new Uint8Array(unb64(metadata.sealed)).buffer,
      ),
    ),
  ) as { t: string; e: string; j: string };
  expect(payload).toMatchObject({ e: 'a@unsch.edu.pe', j: job.id });
  expect(payload.t).toMatch(/^[A-Z2-7]{32}$/);
  const stored = await f.bindings.DB.prepare(
    'SELECT encrypted_secret,key_version FROM users_mfa_credentials WHERE user_id=?',
  )
    .bind(user.id)
    .first<{ encrypted_secret: string; key_version: string }>();
  expect(stored!.key_version).toBe(f.bindings.AUTH_DATA_KEY_VERSION);
  expect(await f.security.decrypt(stored!.encrypted_secret)).toBe(payload.t);
  await promoteAdminWithRuntimeKey(f.bindings, job);
  expect(
    (await f.bindings.DB.prepare('SELECT auth_version FROM users_accounts WHERE id=?')
      .bind(user.id)
      .first<{ auth_version: number }>())!.auth_version,
  ).toBe(after!.auth_version);
  const challenge = await f.request('/auth/login', 'POST', {
    email: 'a@unsch.edu.pe',
    password: 'strong password 123',
  });
  expect(challenge.status).toBe(202);
  const { challengeId } = (await challenge.json()) as { challengeId: string };
  const code = await totp(payload.t, Math.floor(f.now() / 30));
  expect((await f.request('/auth/mfa/verify', 'POST', { challengeId, code })).status).toBe(200);
});
