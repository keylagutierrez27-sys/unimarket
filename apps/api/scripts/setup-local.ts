import { generateKeyPair, exportJWK } from 'jose';
import { writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const { privateKey, publicKey } = await generateKeyPair('ES256', { extractable: true });
const priv = await exportJWK(privateKey),
  pub = await exportJWK(publicKey);
pub.kid = 'v1';
const secret = () => randomBytes(32).toString('base64url');
const content = {
  JWT_PRIVATE_JWK: JSON.stringify(priv),
  JWT_PUBLIC_JWKS: JSON.stringify({ keys: [pub] }),
  PASSWORD_PEPPER: secret(),
  CSRF_SECRET: secret(),
  AUTH_DATA_KEY: secret(),
  ABUSE_KEY_SECRET: secret(),
};
await writeFile(
  '.dev.vars',
  Object.entries(content)
    // dotenv preserves escaped quotes inside double-quoted values. Single quotes
    // keep the JWK JSON intact; generated values contain no single quotes.
    .map(([key, value]) => `${key}='${value}'`)
    .join('\n') + '\n',
  { flag: 'wx', mode: 0o600 },
);
console.log('Configuración local creada en .dev.vars (sin mostrar secretos).');
