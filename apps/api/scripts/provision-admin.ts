import { getPlatformProxy } from 'wrangler';
import { z } from 'zod';
import { WebCryptoSecurity } from '../src/modules/users/infrastructure/web-crypto-security';
import { institutionalEmail } from '../src/modules/users/domain/email';
import type { Bindings } from '../src/platform/bindings';
async function main() {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const input = z
    .object({
      email: z.string().email(),
      displayName: z.string().trim().min(2).max(80),
      password: z.string().min(12).max(128),
      totpSecret: z.string().regex(/^[A-Z2-7]{32}$/),
    })
    .strict()
    .parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  // This tool can only touch Wrangler's local persistence. No remote switch is exposed.
  const proxy = await getPlatformProxy<Bindings>({
    configPath: 'wrangler.toml',
    remoteBindings: false,
  });
  try {
    const security = new WebCryptoSecurity(proxy.env),
      id = security.id(),
      now = Math.floor(Date.now() / 1000),
      cred = await security.credential(input.password);
    await proxy.env.DB.batch([
      proxy.env.DB.prepare(
        "INSERT INTO users_accounts(id,email,password_hash,password_salt,password_iterations,password_pepper_version,role,verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,'ADMIN',?,?,?)",
      ).bind(
        id,
        institutionalEmail(input.email),
        cred.hash,
        cred.salt,
        cred.iterations,
        cred.pepperVersion,
        now,
        now,
        now,
      ),
      proxy.env.DB.prepare(
        'INSERT INTO users_profiles(user_id,display_name,updated_at) VALUES(?,?,?)',
      ).bind(id, input.displayName, now),
      proxy.env.DB.prepare(
        'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at) VALUES(?,?,?,?)',
      ).bind(id, await security.encrypt(input.totpSecret), proxy.env.AUTH_DATA_KEY_VERSION, now),
    ]);
    console.log('ADMIN local aprovisionado con segundo factor.');
  } finally {
    await proxy.dispose();
  }
}
main().catch(() => {
  console.error(
    'No se pudo aprovisionar ADMIN local. Revise configuraci�n y entrada, sin registrar secretos.',
  );
  process.exitCode = 1;
});
