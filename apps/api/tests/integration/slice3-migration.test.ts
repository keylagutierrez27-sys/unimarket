import { env } from 'cloudflare:workers';
import { it, expect } from 'vitest';
async function reset() {
  const objects = await env.DB.prepare(
    "SELECT name,type FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND type IN ('trigger','view','table') ORDER BY CASE type WHEN 'trigger' THEN 0 WHEN 'view' THEN 1 ELSE 2 END",
  ).all<{ name: string; type: string }>();
  await env.DB.batch([
    env.DB.prepare('PRAGMA defer_foreign_keys=ON'),
    ...objects.results
      .filter((x) => !x.name.startsWith('_'))
      .map((o) =>
        env.DB.prepare(`DROP ${o.type.toUpperCase()} IF EXISTS "${o.name.replaceAll('"', '""')}"`),
      ),
    ...env.TEST_MIGRATIONS.slice(0, 6).flatMap((m) => m.queries.map((q) => env.DB.prepare(q))),
  ]);
}
it('0007 applies atomically to historical schema and retains seeds, FKs and SQL integrity', async () => {
  await reset();
  const before = await env.DB.prepare('SELECT id,name FROM catalog_categories ORDER BY id').all();
  await env.DB.batch(env.TEST_MIGRATIONS[6]!.queries.map((q) => env.DB.prepare(q)));
  expect(
    (await env.DB.prepare('SELECT id,name FROM catalog_categories ORDER BY id').all()).results,
  ).toEqual(before.results);
  expect((await env.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await env.DB.prepare('PRAGMA quick_check').first()).toEqual({ quick_check: 'ok' });
});
it('ambiguous overlap aborts every ALTER and retains the original legacy rows', async () => {
  await reset();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO users_accounts(id,email,password_hash,password_salt,password_iterations,created_at,updated_at) VALUES('legacy','legacy@unsch.edu.pe','hash','salt',1,0,0)",
    ),
    env.DB.prepare(
      "INSERT INTO tutoring_availability(id,tutor_id,starts_at,ends_at) VALUES('one','legacy',10,30),('two','legacy',20,40)",
    ),
  ]);
  await expect(
    env.DB.batch(env.TEST_MIGRATIONS[6]!.queries.map((q) => env.DB.prepare(q))),
  ).rejects.toThrow('S3_LEGACY_AMBIGUOUS');
  const columns = await env.DB.prepare('PRAGMA table_info(tutoring_offers)').all<{
    name: string;
  }>();
  expect(columns.results.some((x) => x.name === 'school_id')).toBe(false);
  expect(
    (
      await env.DB.prepare('SELECT count(*) AS count FROM tutoring_availability').first<{
        count: number;
      }>()
    )?.count,
  ).toBe(2);
});
