import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, privateDecrypt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { institutionalEmail } from '../src/modules/users/domain/email';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wrangler = resolve(apiDir, '../../node_modules/wrangler/bin/wrangler.js');
function command(args: string[]) {
  return execFileSync(process.execPath, [wrangler, ...args, '--env', ''], {
    cwd: apiDir,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 120000,
    maxBuffer: 4 * 1024 * 1024,
  });
}
function query(sql: string) {
  return (
    JSON.parse(command(['d1', 'execute', 'DB', '--remote', '--json', '--command', sql])) as {
      results: Record<string, unknown>[];
    }[]
  )[0]!.results;
}

async function main() {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
  const input = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { email: string };
  const email = institutionalEmail(input.email);
  if (!/^[a-z0-9._+-]+@unsch\.edu\.pe$/.test(email)) throw new Error('Invalid institutional email');
  const config = readFileSync(resolve(apiDir, 'wrangler.toml'), 'utf8');
  const origin = /^APP_BASE_URL\s*=\s*"([^"]+)"/m.exec(config)?.[1];
  if (
    origin !== 'https://unimarket.unimarket-unsch.workers.dev' ||
    !/^name\s*=\s*"unimarket"/m.test(config)
  )
    throw new Error('Unexpected production target');
  const found = query(
    `SELECT id FROM users_accounts WHERE email='${email}' AND enabled=1 AND verified_at IS NOT NULL`,
  );
  if (found.length !== 1) throw new Error('Existing active account required');
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const job = { id: randomUUID(), email, recipient: publicKey.export({ format: 'jwk' }) };
  const tempDir = resolve(apiDir, '.wrangler');
  mkdirSync(tempDir, { recursive: true });
  const entry = resolve(tempDir, 'admin-promotion-' + job.id + '.ts');
  // Only email, job ID and a PUBLIC delivery key reach this file. TOTP is generated
  // inside production; the private delivery key never leaves this Node process.
  writeFileSync(
    entry,
    `import worker from '../src/index';
import { promoteAdminWithRuntimeKey } from '../scripts/promote-admin-runtime';
import type { Bindings } from '../src/platform/bindings';
const job=${JSON.stringify(job)};
export default { ...worker, async fetch(request:Request,env:Bindings,ctx:ExecutionContext) {
  await promoteAdminWithRuntimeKey(env,job);
  return worker.fetch(request,env,ctx);
} };\n`,
  );
  let restoreRequired = false;
  let metadata:
    { sealed?: string; passwordUnchanged?: boolean; mfaRoundtripVerified?: boolean } | undefined;
  try {
    restoreRequired = true;
    command(['deploy', entry]);
    let receipt: Record<string, unknown> | undefined;
    for (let i = 0; i < 4 && !receipt; i++) {
      const response = await fetch(origin + '/api/v1/catalog', {
        signal: AbortSignal.timeout(20000),
      });
      await response.arrayBuffer();
      receipt = query(
        `SELECT metadata_json FROM administration_audit_entries WHERE id='${job.id}' AND action='ADMIN_PROMOTED'`,
      )[0];
      if (!receipt) await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    if (!receipt) throw new Error('No promotion receipt');
    metadata = JSON.parse(String(receipt.metadata_json));
    const verified = query(
      `SELECT a.role,EXISTS(SELECT 1 FROM users_mfa_credentials m WHERE m.user_id=a.id AND m.key_version=(SELECT json_extract(metadata_json,'$.keyVersion') FROM administration_audit_entries WHERE id='${job.id}') AND m.enabled_at IS NOT NULL) AS active_mfa,(SELECT count(*) FROM users_sessions s WHERE s.user_id=a.id AND s.revoked_at IS NULL) AS active_sessions FROM users_accounts a WHERE a.email='${email}'`,
    )[0];
    if (
      verified?.role !== 'ADMIN' ||
      verified.active_mfa !== 1 ||
      verified.active_sessions !== 0 ||
      !metadata?.passwordUnchanged ||
      !metadata.mfaRoundtripVerified
    )
      throw new Error('Promotion verification failed');
  } finally {
    // Restore the normal entry point even when the one-time operation fails.
    try {
      if (restoreRequired) command(['deploy']);
    } finally {
      unlinkSync(entry);
    }
  }
  const result = JSON.parse(
    privateDecrypt(
      { key: privateKey, oaepHash: 'sha256' },
      Buffer.from(metadata!.sealed!, 'base64url'),
    ).toString('utf8'),
  ) as { e: string; t: string; j: string };
  if (result.e !== email || result.j !== job.id || !/^[A-Z2-7]{32}$/.test(result.t))
    throw new Error('Invalid sealed receipt');
  // The only stdout emitted by this tool is the requested account and its TOTP key.
  console.log(email);
  console.log(result.t);
}

main().catch(() => {
  console.error(
    'La provisión remota no terminó; revise el estado antes de reintentar. No se imprimieron secretos.',
  );
  process.exitCode = 1;
});
