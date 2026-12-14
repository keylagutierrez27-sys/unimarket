import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateKeyPair, exportJWK } from 'jose';

// This tool writes REMOTE secrets only for the unnamed/default Worker environment.
// Values stay in memory and reach Wrangler via stdin, never argv, logs or tracked files.
const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wrangler = resolve(apiDir, '../../node_modules/wrangler/bin/wrangler.js');
function command(args: string[], input?: string) {
  return execFileSync(process.execPath, [wrangler, ...args, '--env', ''], {
    cwd: apiDir,
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 2 * 1024 * 1024,
    timeout: 60000,
  });
}
async function main() {
  const current = JSON.parse(command(['secret', 'list'])) as { name: string }[];
  const names = new Set(current.map((value) => value.name));
  const values: Record<string, string> = {};
  const required = [
    'PASSWORD_PEPPER',
    'CSRF_SECRET',
    'ABUSE_KEY_SECRET',
    'AUTH_DATA_KEY',
    'JWT_PRIVATE_JWK',
    'JWT_PUBLIC_JWKS',
  ];
  const privateMissing = !names.has('JWT_PRIVATE_JWK'),
    publicMissing = !names.has('JWT_PUBLIC_JWKS');
  if (privateMissing !== publicMissing)
    throw new Error(
      'La pareja ES256 está incompleta; se conserva la clave existente para evitar una rotación accidental.',
    );
  if (privateMissing) {
    const kid = /^JWT_ACTIVE_KID\s*=\s*"([^"\r\n]+)"/m.exec(
      readFileSync(resolve(apiDir, 'wrangler.toml'), 'utf8'),
    )?.[1];
    if (!kid) throw new Error('Falta JWT_ACTIVE_KID en la configuración predeterminada.');
    const pair = await generateKeyPair('ES256', { extractable: true });
    const pub = await exportJWK(pair.publicKey);
    pub.kid = kid;
    values.JWT_PRIVATE_JWK = JSON.stringify(await exportJWK(pair.privateKey));
    values.JWT_PUBLIC_JWKS = JSON.stringify({ keys: [pub] });
  }
  for (const name of required.slice(0, 4))
    if (!names.has(name)) values[name] = randomBytes(32).toString('base64url');
  for (const name of required) {
    if (!values[name]) {
      console.log(name + ': existente, conservado');
      continue;
    }
    let success = false;
    for (let attempt = 0; attempt < 3 && !success; attempt++) {
      try {
        command(['secret', 'put', name], values[name] + '\n');
        success = true;
      } catch {
        if (attempt === 2)
          throw new Error('No se pudo registrar ' + name + '; no se imprimió su valor.');
      }
    }
    console.log(name + ': registrado');
  }
  const stored = new Set(
    (JSON.parse(command(['secret', 'list'])) as { name: string }[]).map((value) => value.name),
  );
  if (required.some((name) => !stored.has(name)))
    throw new Error('La comprobación remota detectó secretos pendientes.');
  console.log('Configuración secreta remota comprobada, sin exponer valores.');
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Error de provisión remota');
  process.exitCode = 1;
});
