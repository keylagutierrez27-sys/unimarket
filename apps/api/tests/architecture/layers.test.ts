import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );
}
describe('Arquitectura Limpia', () => {
  it('mantiene domain/application puros y dependencias hacia dentro', () => {
    const root = resolve('src');
    const failures: string[] = [];
    for (const file of files(root)) {
      const path = relative(root, file).replaceAll('\\', '/'),
        text = readFileSync(file, 'utf8'),
        layer = path
          .split('/')
          .find((v) => ['domain', 'application', 'infrastructure', 'presentation'].includes(v));
      const deps = [...text.matchAll(/(?:from\s+|import\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const dep of deps) {
        if (['domain', 'application'].includes(layer ?? '') && !dep.startsWith('.'))
          failures.push(path + ': external ' + dep);
        if (!dep.startsWith('.')) continue;
        const target = relative(root, resolve(dirname(file), dep)).replaceAll('\\', '/');
        if (layer === 'domain' && /(application|infrastructure|presentation)\//.test(target))
          failures.push(path + ': ' + target);
        if (layer === 'application' && /(infrastructure|presentation)\//.test(target))
          failures.push(path + ': ' + target);
        if (layer === 'presentation' && target.includes('/infrastructure/'))
          failures.push(path + ': ' + target);
        const sourceModule = path.match(/^modules\/([^/]+)/)?.[1],
          targetModule = target.match(/^modules\/([^/]+)/)?.[1];
        if (
          sourceModule &&
          targetModule &&
          sourceModule !== targetModule &&
          /\/(domain|infrastructure|presentation)\//.test(target)
        )
          failures.push(path + ': private foreign ' + target);
      }
      if (
        ['domain', 'application'].includes(layer ?? '') &&
        /\b(?:crypto\.|fetch\(|process\.env|D1Database|R2Bucket|Date\.now\(|SELECT\s+\*|INSERT\s+INTO)/.test(
          text,
        )
      )
        failures.push(path + ': concrete runtime dependency');
    }
    expect(failures).toEqual([]);
  });
  it('prepara ocho módulos de cuatro capas', () => {
    for (const m of [
      'users',
      'catalog',
      'tutoring',
      'agreements',
      'payments',
      'trust',
      'notifications',
      'administration',
    ])
      for (const l of ['domain', 'application', 'infrastructure', 'presentation'])
        expect(existsSync(join('src/modules', m, l))).toBe(true);
  });
  it('keeps SheetJS in the exporter adapter and rejects prohibited server stacks', () => {
    const source = files(resolve('src'));
    for (const file of source) {
      const path = relative(resolve('src'), file).replaceAll('\\', '/'),
        text = readFileSync(file, 'utf8');
      if (/from ['"]xlsx['"]/.test(text))
        expect(path).toBe('modules/administration/infrastructure/xlsx-exporter.ts');
      if (/\/(domain|application)\//.test(path))
        expect(text).not.toMatch(
          /\b(?:SELECT\s|UPDATE\s+\w+\s+SET|DELETE\s+FROM|wrangler|Hono|D1PreparedStatement|R2Bucket)\b/,
        );
    }
    const manifest = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    expect(
      Object.keys(manifest.dependencies).some((name) =>
        /^(?:express|prisma|@prisma\/client|next|@supabase\/supabase-js)$/.test(name),
      ),
    ).toBe(false);
  });
});
