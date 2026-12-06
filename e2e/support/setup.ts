import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
export default function setup() {
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/wrangler/bin/wrangler.js'),
      'd1',
      'migrations',
      'apply',
      'DB',
      '--local',
      '--persist-to',
      '.wrangler/e2e',
    ],
    { cwd: resolve('apps/api'), stdio: 'pipe' },
  );
}
