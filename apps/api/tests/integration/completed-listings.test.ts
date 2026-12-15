import { env } from 'cloudflare:workers';
import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
import images from '../fixtures/valid-images.json';
async function ready(f: Awaited<ReturnType<typeof slice2Fixture>>) {
  await f.accept();
  let a = await f.get();
  expect(
    (await f.call('/agreements/' + a.id + '/completion', f.buyer, { expectedVersion: a.version }))
      .status,
  ).toBe(409);
  const details = await f.details();
  const proof = await f.stage(
    f.buyer,
    'PAYMENT_PROOF',
    Uint8Array.from(atob(images['image/png']), (c) => c.charCodeAt(0)),
  );
  await f.json(
    await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: a.payment.currentReportVersion,
      paymentDetailsId: details.resource.id,
      expectedDetailsVersion: 1,
      amountCents: 1000,
      paidAt: new Date(f.now() * 1000).toISOString(),
      evidenceId: proof.mediaId,
    }),
    201,
  );
  a = await f.get();
  await f.json(
    await f.call('/payments/' + a.payment.id + '/confirmation', f.seller, {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: a.payment.currentReportVersion,
    }),
  );
  a = await f.get();
  await f.json(
    await f.call('/agreements/' + a.id + '/fulfillment', f.seller, { expectedVersion: a.version }),
  );
  a = await f.get();
  await f.json(
    await f.call('/agreements/' + a.id + '/receipt', f.buyer, { expectedVersion: a.version }),
  );
  a = await f.get();
}
for (const type of ['PRODUCT', 'SERVICE'] as const)
  it(
    'completion sells ' +
      type +
      ' atomically, invalidates warm public cache and retains owner access',
    async () => {
      const f = await slice2Fixture(type);
      const url = '/catalog?q=Libro';
      await ready(f);
      expect((await f.get()).status).toBe('ACCEPTED');
      const before = await f.bindings.DB.prepare(
        'SELECT status,version FROM catalog_listings WHERE id=?',
      )
        .bind(f.listingId)
        .first<{ status: string; version: number }>();
      expect(before!.status).toBe('AVAILABLE');
      const initial = await f.request(url);
      expect(initial.headers.get('X-Catalog-Cache')).toBe('MISS');
      expect(
        ((await initial.json()) as { items: { id: string }[] }).items.some(
          (x) => x.id === f.listingId,
        ),
      ).toBe(true);
      expect((await f.request(url)).headers.get('X-Catalog-Cache')).toBe('HIT');
      const revision = () =>
        f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state WHERE id=1').first<{
          revision: number;
        }>();
      const oldRevision = (await revision())!.revision;
      const a = await f.get(),
        key = crypto.randomUUID(),
        body = { expectedVersion: a.version };
      await f.json(await f.call('/agreements/' + a.id + '/completion', f.buyer, body, key));
      const row = await f.bindings.DB.prepare(
        'SELECT type,status,version FROM catalog_listings WHERE id=?',
      )
        .bind(f.listingId)
        .first<{ type: string; status: string; version: number }>();
      expect(row).toEqual({ type, status: 'SOLD', version: before!.version + 1 });
      const newRevision = (await revision())!.revision;
      expect(newRevision).toBeGreaterThan(oldRevision);
      const fresh = await f.request(url);
      expect(fresh.headers.get('X-Catalog-Cache')).toBe('MISS');
      expect(((await fresh.json()) as { items: unknown[] }).items).toEqual([]);
      expect((await f.request(url)).headers.get('X-Catalog-Cache')).toBe('HIT');
      expect(
        ((await (await f.request('/listings?q=Libro')).json()) as { items: unknown[] }).items,
      ).toEqual([]);
      expect((await f.request('/listings/' + f.listingId)).status).toBe(404);
      const own = await f.json<{ items: { listing: { id: string; status: string } }[] }>(
        await f.request('/me/listings?status=SOLD', 'GET', undefined, f.seller),
      );
      expect(own.items.map((x) => x.listing)).toEqual([
        expect.objectContaining({ id: f.listingId, status: 'SOLD' }),
      ]);
      expect((await f.get()).deliveryStatus).toBe('RECEIPT_CONFIRMED');
      await f.json(await f.call('/agreements/' + a.id + '/completion', f.buyer, body, key));
      expect((await revision())!.revision).toBe(newRevision);
      expect(
        (await f.bindings.DB.prepare('SELECT version FROM catalog_listings WHERE id=?')
          .bind(f.listingId)
          .first<{ version: number }>())!.version,
      ).toBe(row!.version);
      expect(
        (await f.bindings.DB.prepare(
          'SELECT snapshot_json FROM catalog_listing_history WHERE listing_id=? AND version=?',
        )
          .bind(f.listingId, row!.version)
          .first<{ snapshot_json: string }>())!.snapshot_json,
      ).toContain('SOLD');
    },
  );
it('failed completion rolls back listing status, history and cache revision with the agreement', async () => {
  const f = await slice2Fixture();
  await ready(f);
  const before = await f.bindings.DB.prepare(
    'SELECT status,version FROM catalog_listings WHERE id=?',
  )
    .bind(f.listingId)
    .first();
  const revision = await f.bindings.DB.prepare(
    'SELECT revision FROM catalog_cache_state WHERE id=1',
  ).first();
  await f.bindings.DB.exec(
    "CREATE TRIGGER test_completion_failure BEFORE INSERT ON administration_audit_entries WHEN NEW.action='COMPLETE' BEGIN SELECT RAISE(ABORT,'FORCED_COMPLETION_FAILURE'); END",
  );
  const a = await f.get();
  expect(
    (await f.call('/agreements/' + a.id + '/completion', f.buyer, { expectedVersion: a.version }))
      .ok,
  ).toBe(false);
  expect((await f.get()).status).toBe('ACCEPTED');
  expect(
    await f.bindings.DB.prepare('SELECT status,version FROM catalog_listings WHERE id=?')
      .bind(f.listingId)
      .first(),
  ).toEqual(before);
  expect(
    await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state WHERE id=1').first(),
  ).toEqual(revision);
});

it('0008 rebuild preserves populated relationships, histories, indexes and triggers', async () => {
  const f = await slice2Fixture('SERVICE');
  await ready(f);
  const tables = [
    'catalog_listings',
    'catalog_listing_images',
    'catalog_listing_history',
    'agreements_requests',
    'agreements_agreements',
    'payments_records',
    'payments_reports',
    'media_objects',
    'administration_audit_entries',
  ];
  async function counts() {
    return Promise.all(
      tables.map(async (t) => [
        t,
        (await f.bindings.DB.prepare('SELECT count(*) AS n FROM ' + t).first<{ n: number }>())!.n,
      ]),
    );
  }
  const before = await counts();
  const triggers = async () =>
    (
      await f.bindings.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name",
      ).all<{ name: string }>()
    ).results;
  const beforeTriggers = await triggers();
  const beforeListing = await f.bindings.DB.prepare('SELECT * FROM catalog_listings WHERE id=?')
    .bind(f.listingId)
    .first();
  // Replaying historical table rebuilds must temporarily detach later dependent triggers.
  const dependent = (
    await f.bindings.DB.prepare(
      "SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name IN ('product_request_price','product_no_negotiation','product_paid_before_delivery')",
    ).all<{ name: string; sql: string }>()
  ).results;
  await f.bindings.DB.batch([
    ...dependent.map((t) => f.bindings.DB.prepare('DROP TRIGGER ' + t.name)),
    ...env.TEST_MIGRATIONS[7]!.queries.map((q) => f.bindings.DB.prepare(q)),
    ...dependent.map((t) => f.bindings.DB.prepare(t.sql)),
  ]);
  expect(await counts()).toEqual(before);
  expect(await triggers()).toEqual(beforeTriggers);
  expect(
    await f.bindings.DB.prepare('SELECT * FROM catalog_listings WHERE id=?')
      .bind(f.listingId)
      .first(),
  ).toEqual(beforeListing);
  expect((await f.bindings.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(await f.bindings.DB.prepare('PRAGMA quick_check').first()).toEqual({ quick_check: 'ok' });
  const indexes = await f.bindings.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='catalog_listings' AND name NOT LIKE 'sqlite_%'",
  ).all();
  expect(indexes.results).toHaveLength(4);
  const a = await f.get();
  await f.json(
    await f.call('/agreements/' + a.id + '/completion', f.buyer, { expectedVersion: a.version }),
  );
  expect(
    (await f.bindings.DB.prepare('SELECT status FROM catalog_listings WHERE id=?')
      .bind(f.listingId)
      .first<{ status: string }>())!.status,
  ).toBe('SOLD');
});

it('0009 reconciles historical completed services and is idempotent without changing the agreement or payment', async () => {
  const f = await slice2Fixture('SERVICE');
  await ready(f);
  const originalAgreement = await f.get();
  // Simulate the legacy completion path, which did not write catalog status.
  await f.bindings.DB.prepare("UPDATE agreements_agreements SET status='COMPLETED' WHERE id=?")
    .bind(f.agreementId)
    .run();
  const beforeAgreement = await f.get();
  const previous = (await f.bindings.DB.prepare(
    'SELECT revision FROM catalog_cache_state WHERE id=1',
  ).first<{ revision: number }>())!.revision;
  const migrate = () =>
    f.bindings.DB.batch(env.TEST_MIGRATIONS[8]!.queries.map((q) => f.bindings.DB.prepare(q)));
  await migrate();
  expect(
    (await f.bindings.DB.prepare('SELECT status FROM catalog_listings WHERE id=?')
      .bind(f.listingId)
      .first<{ status: string }>())!.status,
  ).toBe('SOLD');
  const history = await f.bindings.DB.prepare(
    'SELECT snapshot_json FROM catalog_listing_history WHERE listing_id=? ORDER BY version DESC LIMIT 1',
  )
    .bind(f.listingId)
    .first<{ snapshot_json: string }>();
  expect(JSON.parse(history!.snapshot_json)).toMatchObject({
    status: 'SOLD',
    origin: 'MIGRATION_0009',
    completedAgreementId: f.agreementId,
  });
  expect(await f.get()).toEqual(beforeAgreement);
  expect((await f.get()).payment).toEqual(originalAgreement.payment);
  const revised = (await f.bindings.DB.prepare(
    'SELECT revision FROM catalog_cache_state WHERE id=1',
  ).first<{ revision: number }>())!.revision;
  expect(revised).toBeGreaterThan(previous);
  const count = (await f.bindings.DB.prepare(
    'SELECT count(*) AS n FROM catalog_listing_history',
  ).first<{ n: number }>())!.n;
  await migrate();
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) AS n FROM catalog_listing_history').first<{
      n: number;
    }>())!.n,
  ).toBe(count);
  expect(
    (await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state WHERE id=1').first<{
      revision: number;
    }>())!.revision,
  ).toBe(revised);
  expect((await f.bindings.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
});
