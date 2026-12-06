import { env } from 'cloudflare:workers';
import { beforeEach } from 'vitest';
// Explicit reset: the integration plugin isolates files, not data between our cases.
// Only the synthetic DB binding supplied by vitest.config.ts is used here.
beforeEach(async () => {
  const objects = await env.DB.prepare(
    "SELECT name,type FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND type IN ('trigger','view','table') ORDER BY CASE type WHEN 'trigger' THEN 0 WHEN 'view' THEN 1 ELSE 2 END",
  ).all<{ name: string; type: string }>();
  const drop = objects.results
    .filter((o) => !o.name.startsWith('_'))
    .map((o) =>
      env.DB.prepare(`DROP ${o.type.toUpperCase()} IF EXISTS "${o.name.replace(/"/g, '""')}"`),
    );
  await env.DB.batch([
    env.DB.prepare('PRAGMA defer_foreign_keys=ON'),
    ...drop,
    ...env.TEST_MIGRATIONS.flatMap((m) => m.queries.map((q) => env.DB.prepare(q))),
  ]);
});
