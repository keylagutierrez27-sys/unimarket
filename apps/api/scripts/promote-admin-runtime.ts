import type { Bindings } from '../src/platform/bindings';
import { WebCryptoSecurity, b64 } from '../src/modules/users/infrastructure/web-crypto-security';
import { institutionalEmail } from '../src/modules/users/domain/email';

export interface PromotionJob {
  id: string;
  email: string;
  recipient: JsonWebKey;
}

// Operator-only module: never imported by the normal Worker entry point.
// A temporary deployment executes this fixed, immutable job with production bindings.
export async function promoteAdminWithRuntimeKey(env: Bindings, job: PromotionJob) {
  const email = institutionalEmail(job.email);
  if (!/^[a-f0-9-]{36}$/.test(job.id)) throw new Error('Invalid promotion job');
  const existing = await env.DB.prepare('SELECT id FROM administration_audit_entries WHERE id=?')
    .bind(job.id)
    .first();
  if (existing) return;
  const account = await env.DB.prepare(
    'SELECT id,password_hash,password_salt,password_algorithm,password_iterations,password_pepper_version,auth_version FROM users_accounts WHERE email=? AND enabled=1 AND verified_at IS NOT NULL',
  )
    .bind(email)
    .first<{
      id: string;
      password_hash: string;
      password_salt: string;
      password_algorithm: string;
      password_iterations: number;
      password_pepper_version: string;
      auth_version: number;
    }>();
  if (!account) throw new Error('Existing active institutional account required');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const byte of crypto.getRandomValues(new Uint8Array(20)))
    bits += byte.toString(2).padStart(8, '0');
  const secret = (bits.match(/.{5}/g) ?? []).map((part) => alphabet[parseInt(part, 2)]).join('');
  const security = new WebCryptoSecurity(env);
  const encrypted = await security.encrypt(secret);
  if ((await security.decrypt(encrypted)) !== secret)
    throw new Error('MFA encryption check failed');
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    job.recipient,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt'],
  );
  const sealed = b64(
    new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'RSA-OAEP' },
        publicKey,
        new TextEncoder().encode(JSON.stringify({ e: email, t: secret, j: job.id })),
      ),
    ),
  );
  const now = Math.floor(Date.now() / 1000);
  const metadata = JSON.stringify({
    mode: 'WRANGLER_OPERATOR',
    passwordUnchanged: true,
    sessionsRevoked: true,
    mfaRoundtripVerified: true,
    keyVersion: env.AUTH_DATA_KEY_VERSION,
    sealed,
  });
  // The final NOT NULL guard makes the whole D1 batch roll back if the account,
  // auth_version or any password column changed concurrently. No password is written.
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE users_accounts SET role='ADMIN',auth_version=auth_version+1,updated_at=? WHERE id=? AND auth_version=? AND enabled=1 AND verified_at IS NOT NULL",
    ).bind(now, account.id, account.auth_version),
    env.DB.prepare(
      'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at,last_accepted_step) VALUES(?,?,?,?,NULL) ON CONFLICT(user_id) DO UPDATE SET encrypted_secret=excluded.encrypted_secret,key_version=excluded.key_version,enabled_at=excluded.enabled_at,last_accepted_step=NULL',
    ).bind(account.id, encrypted, env.AUTH_DATA_KEY_VERSION, now),
    env.DB.prepare(
      'UPDATE users_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',
    ).bind(now, account.id),
    env.DB.prepare(
      'UPDATE users_mfa_challenges SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL',
    ).bind(now, account.id),
    env.DB.prepare(
      `INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,metadata_json,created_at)
      VALUES(?,?,'ADMIN_PROMOTED','USER',?,CASE WHEN EXISTS(
        SELECT 1 FROM users_accounts WHERE id=? AND role='ADMIN' AND auth_version=?
        AND password_hash=? AND password_salt=? AND password_algorithm=?
        AND password_iterations=? AND password_pepper_version=?
      ) THEN ? ELSE NULL END,?)`,
    ).bind(
      job.id,
      account.id,
      account.id,
      account.id,
      account.auth_version + 1,
      account.password_hash,
      account.password_salt,
      account.password_algorithm,
      account.password_iterations,
      account.password_pepper_version,
      metadata,
      now,
    ),
  ]);
}
