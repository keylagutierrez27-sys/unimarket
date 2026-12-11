import { D1CategoryModeration } from '../../src/modules/catalog/infrastructure/d1-category-moderation';
import { it, expect } from 'vitest';
import { slice3Fixture } from '../support/slice3-fixture';
import { D1Slice3UnitOfWork } from '../../src/platform/infrastructure/d1-slice3-unit-of-work';
import { D1Slice3Support } from '../../src/modules/administration/infrastructure/d1-slice3-support';
import type { S3Command } from '../../src/platform/application/slice3-operation-ports';
it('rolls back key, category and audit on an intermediate D1 failure; rechecks revoked actor', async () => {
  const f = await slice3Fixture(),
    db = f.bindings.DB.withSession('first-primary'),
    actor = await f.users.authenticate(f.admin.cookie.split('=')[1]!);
  const c: S3Command = {
    operation: 'createCategory',
    operationId: crypto.randomUUID(),
    actor,
    key: crypto.randomUUID(),
    hash: 'request-hash',
    id: 'cat-' + crypto.randomUUID(),
    resourceType: 'CATEGORY',
    now: f.now(),
    admin: true,
    locks: [],
    data: { name: 'Atómica', listingType: 'PRODUCT', reason: 'Prueba' },
    recipients: [],
    targetPath: '/administracion',
  };
  const uow = new D1Slice3UnitOfWork(
    db,
    [
      new D1CategoryModeration(db),
      new D1Slice3Support(db),
      {
        async build() {
          return [
            db.prepare(
              "INSERT INTO catalog_categories(id,slug,name,listing_type) VALUES('cat-libros','duplicado','Duplicado','PRODUCT')",
            ),
          ];
        },
      },
    ],
    f.now,
  );
  await expect(uow.execute(c)).rejects.toThrow();
  expect(
    await db.prepare('SELECT id FROM catalog_categories WHERE id=?').bind(c.id).first(),
  ).toBeNull();
  expect(
    await db
      .prepare('SELECT actor_id FROM administration_idempotency_keys WHERE request_key=?')
      .bind(c.key)
      .first(),
  ).toBeNull();
  expect(
    await db
      .prepare('SELECT id FROM administration_audit_entries WHERE id=?')
      .bind(c.operationId)
      .first(),
  ).toBeNull();
  await db
    .prepare('UPDATE users_sessions SET revoked_at=? WHERE id=?')
    .bind(f.now(), actor.sessionId)
    .run();
  await expect(f.s3uow.execute(c)).rejects.toMatchObject({ code: 'SESSION_REVOKED' });
});
it('replays authorized results, rejects changed content and concurrent stale versions', async () => {
  const f = await slice3Fixture(),
    key = crypto.randomUUID(),
    input = { name: 'Categoría atómica', listingType: 'PRODUCT', reason: 'Alta' };
  const first = await f.json<{ resource: { id: string } }>(
    await f.call('/admin/categories', f.admin, input, key),
    201,
  );
  const replay = await f.json<{ replayed: boolean }>(
    await f.call('/admin/categories', f.admin, input, key),
    201,
  );
  expect(replay.replayed).toBe(true);
  expect(
    (await f.call('/admin/categories', f.admin, { ...input, name: 'Distinta' }, key)).status,
  ).toBe(409);
  const body = { expectedVersion: 1, name: 'Cambio', active: true, reason: 'Ajuste' };
  const results = await Promise.all([
    f.call('/admin/categories/' + first.resource.id, f.admin, body, undefined, 'PATCH'),
    f.call('/admin/categories/' + first.resource.id, f.admin, body, undefined, 'PATCH'),
  ]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
});

it('serializes concurrent active availability inserts without overlapping slots or partial audit', async () => {
  const f = await slice3Fixture(),
    start = f.now() + 86400,
    iso = (t: number) => new Date(t * 1000).toISOString();
  const responses = await Promise.all([
    f.call('/me/tutoring/availability', f.seller, {
      startAt: iso(start),
      endAt: iso(start + 3600),
    }),
    f.call('/me/tutoring/availability', f.seller, {
      startAt: iso(start + 1),
      endAt: iso(start + 4000),
    }),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([201, 409]);
  expect(
    (
      await f.bindings.DB.prepare(
        'SELECT count(*) AS count FROM tutoring_availability WHERE tutor_id=?',
      )
        .bind(f.seller.id)
        .first<{ count: number }>()
    )?.count,
  ).toBe(1);
  expect(
    (
      await f.bindings.DB.prepare(
        "SELECT count(*) AS count FROM administration_audit_entries WHERE action='S3.createAvailability'",
      ).first<{ count: number }>()
    )?.count,
  ).toBe(1);
});
