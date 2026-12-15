import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const base = process.env.BASE_URL;
if (!base || !/^https:\/\/[^/?#\s]+$/.test(base)) throw new Error('BASE_URL HTTPS requerido.');
const path = '.wrangler/k6-auth-pool.json';
mkdirSync('.wrangler', { recursive: true });
const pool = existsSync(path)
  ? JSON.parse(readFileSync(path, 'utf8'))
  : { baseUrl: base, accounts: [] };
if (pool.baseUrl !== base) throw new Error('El pool pertenece a otro origen.');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function post(route, body) {
  const response = await fetch(base + '/api/v1/auth/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: base },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok && !(route === 'register' && response.status === 409))
    throw new Error(route + ': HTTP ' + response.status);
  return response;
}
while (pool.accounts.length < 2) {
  const account = {
    email: 'k6-load-' + randomBytes(8).toString('hex') + '@unsch.edu.pe',
    password: randomBytes(32).toString('base64url'),
  };
  pool.accounts.push(account); // Save first so a lost registration response can be resumed safely.
  writeFileSync(path, JSON.stringify(pool, null, 2));
}
for (const account of pool.accounts) {
  if (!account.registered) {
    await post('register', {
      email: account.email,
      password: account.password,
      displayName: 'Carga k6 · cuenta técnica',
    });
    account.registered = true;
    writeFileSync(path, JSON.stringify(pool, null, 2));
    await wait(250);
  }
  // Registration is unique by email; a repeated preparation reuses these same two accounts.
  const response = await post('login', { email: account.email, password: account.password });
  if (response.status !== 200)
    throw new Error('La cuenta técnica requiere completar autenticación.');
  const session = await response.json();
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  if (!cookie?.startsWith('um_session=')) throw new Error('Cookie de sesión no recibida.');
  Object.assign(account, {
    cookie,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    userId: session.user.id,
  });
  await wait(250);
}
pool.generatedAtUtc = new Date().toISOString();
writeFileSync(path, JSON.stringify(pool, null, 2) + '\n');
console.log(
  JSON.stringify({
    accounts: pool.accounts.length,
    credentialsFile: path,
    generatedAtUtc: pool.generatedAtUtc,
  }),
);
