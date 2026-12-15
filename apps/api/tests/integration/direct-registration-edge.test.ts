import { env } from 'cloudflare:workers';
import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
const policy = 'public, max-age=30, s-maxage=120, stale-while-revalidate=300';
it('activa STUDENT de forma atómica sin token ni correo y permite login inmediato', async () => {
  const f = await fixture();
  await f.register();
  const account = await f.bindings.DB.prepare(
    'SELECT verified_at,enabled,role FROM users_accounts',
  ).first();
  expect(account).toEqual({ verified_at: f.now(), enabled: 1, role: 'STUDENT' });
  expect((await f.bindings.DB.prepare('SELECT count(*) n FROM users_auth_tokens').first())!.n).toBe(
    0,
  );
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) n FROM notifications_email_tasks').first())!.n,
  ).toBe(0);
  expect(
    (
      await f.request('/auth/login', 'POST', {
        email: 'a@unsch.edu.pe',
        password: 'strong password 123',
      })
    ).status,
  ).toBe(200);
});
it('catalógo y tutorías usan claves separadas y se invalidan tras crear, editar y vender', async () => {
  const f = await fixture(),
    actor = await f.student();
  const paths = ['/catalog', '/tutoring/offers'];
  for (const path of paths) {
    expect((await f.request(path)).headers.get('X-Edge-Cache')).toBe('MISS');
    expect((await f.request(path)).headers.get('X-Edge-Cache')).toBe('HIT');
  }
  const input = {
    type: 'SERVICE',
    title: 'Tutoría de álgebra',
    description: 'Tutoría académica universitaria completa.',
    categoryId: 'cat-tutorias',
    pricingMode: 'FIXED',
    priceCents: 2000,
    serviceKind: 'TUTORING',
    modality: 'ONLINE',
    imageIds: [],
  };
  const created = await f.request('/me/listings', 'POST', input, actor);
  expect(created.status).toBe(201);
  const own = (await created.json()) as { listing: { id: string } };
  for (const path of paths) {
    const res = await f.request(path);
    expect(res.headers.get('Cache-Control')).toBe(policy);
    expect(res.headers.get('X-Edge-Cache')).toBe('MISS');
    expect(((await res.json()) as { items: unknown[] }).items).toHaveLength(1);
  }
  expect(
    (
      await f.request(
        '/me/listings/' + own.listing.id,
        'PATCH',
        { ...input, title: 'Tutoría de física', expectedVersion: 1 },
        actor,
      )
    ).status,
  ).toBe(200);
  for (const path of paths) {
    const res = await f.request(path);
    expect(res.headers.get('X-Edge-Cache')).toBe('MISS');
    expect(await res.text()).toContain('Tutoría de física');
  }
  // Completed service agreements also set SOLD via the existing transactional SQL path.
  await f.bindings.DB.prepare(
    "UPDATE catalog_listings SET status='SOLD',version=version+1 WHERE id=? AND version=2",
  )
    .bind(own.listing.id)
    .run();
  f.advance(21); // Direct SQL bypasses the application's local invalidation hook.
  for (const path of paths) {
    const res = await f.request(path);
    expect(res.headers.get('X-Edge-Cache')).toBe('MISS');
    expect(((await res.json()) as { items: unknown[] }).items).toHaveLength(0);
  }
  expect(
    [...f.cache.entries.values()].every(
      (r) => r.headers.get('Cache-Control') === 'public, max-age=120',
    ),
  ).toBe(true);
  expect(
    (await f.request('/me/listings', 'GET', undefined, actor)).headers.get('Cache-Control'),
  ).toBe('no-store');
  expect((await f.request('/tutoring/offers?page=0')).headers.get('Cache-Control')).toBe(
    'no-store',
  );
});

it('migración activa solo institucionales STUDENT habilitados pendientes', async () => {
  const f = await fixture();
  for (const email of ['pending@unsch.edu.pe', 'disabled@unsch.edu.pe', 'admin@unsch.edu.pe'])
    await f.register(email);
  await f.bindings.DB.prepare('UPDATE users_accounts SET verified_at=NULL').run();
  await f.bindings.DB.prepare(
    "UPDATE users_accounts SET enabled=0 WHERE email='disabled@unsch.edu.pe'",
  ).run();
  await f.bindings.DB.prepare(
    "UPDATE users_accounts SET role='ADMIN' WHERE email='admin@unsch.edu.pe'",
  ).run();
  const migration = env.TEST_MIGRATIONS.find(
    (m) => m.name === '0011_direct_institutional_registration.sql',
  )!;
  // The cache trigger is already installed by test setup; replay the data activation statements.
  await f.bindings.DB.batch(
    migration.queries
      .filter((q) => !q.includes('CREATE TRIGGER'))
      .map((q) => f.bindings.DB.prepare(q)),
  );
  const accounts = await f.bindings.DB.prepare(
    'SELECT email,enabled,verified_at FROM users_accounts',
  ).all<{ email: string; enabled: number; verified_at: number | null }>();
  expect(
    accounts.results.find((a) => a.email === 'pending@unsch.edu.pe')!.verified_at,
  ).not.toBeNull();
  expect(accounts.results.find((a) => a.email === 'disabled@unsch.edu.pe')!.verified_at).toBeNull();
  expect(accounts.results.find((a) => a.email === 'admin@unsch.edu.pe')!.verified_at).toBeNull();
});
