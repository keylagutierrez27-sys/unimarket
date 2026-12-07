import { env } from 'cloudflare:workers';
import { it, expect } from 'vitest';
import { fixture, upload } from '../support/fixture';

async function legacy(receivedEvent: boolean) {
  const db = env.DB;
  const objects = await db
    .prepare(
      "SELECT name,type FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND type IN ('trigger','view','table') ORDER BY CASE type WHEN 'trigger' THEN 0 WHEN 'view' THEN 1 ELSE 2 END",
    )
    .all<{ name: string; type: string }>();
  await db.batch([
    db.prepare('PRAGMA defer_foreign_keys=ON'),
    ...objects.results
      .filter((o) => !o.name.startsWith('_'))
      .map((o) =>
        db.prepare(`DROP ${o.type.toUpperCase()} IF EXISTS "${o.name.replace(/"/g, '""')}"`),
      ),
    ...env.TEST_MIGRATIONS.slice(0, -1).flatMap((m) => m.queries.map((q) => db.prepare(q))),
  ]);
  const f = await fixture(),
    s = await f.student(),
    b = await f.student('legacy@unsch.edu.pe'),
    image = await upload(f, s);
  const response = await f.request(
    '/me/listings',
    'POST',
    {
      type: 'PRODUCT',
      title: 'Libro legado',
      description: 'Un libro universitario conservado.',
      categoryId: 'cat-libros',
      pricingMode: 'FIXED',
      priceCents: 1000,
      condition: 'GOOD',
      imageIds: [image],
    },
    s,
  );
  expect(response.status).toBe(201);
  const { listing } = (await response.json()) as { listing: { id: string } };
  const request = crypto.randomUUID(),
    agreement = crypto.randomUUID(),
    payment = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        "INSERT INTO agreements_requests(id,listing_id,buyer_id,seller_id,status,created_at) VALUES(?,?,?,?,'CONTINUE',?)",
      )
      .bind(request, listing.id, b.id, s.id, f.now()),
    db
      .prepare(
        'INSERT INTO agreements_agreements(id,request_id,listing_id,buyer_id,seller_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      )
      .bind(agreement, request, listing.id, b.id, s.id, f.now(), f.now()),
    db
      .prepare(
        "INSERT INTO agreements_versions(agreement_id,version,amount_cents,conditions,due_at,created_by,created_at) VALUES(?,1,1000,'Condiciones legado',?,?,?)",
      )
      .bind(agreement, f.now() + 3600, s.id, f.now()),
    db
      .prepare(
        "INSERT INTO payments_records(id,agreement_id,receiver_id,status,received_by,received_at,created_at) VALUES(?,?,?,'RECEIVED',?,?,?)",
      )
      .bind(payment, agreement, s.id, s.id, f.now(), f.now()),
    db
      .prepare(
        "INSERT INTO payments_reports(payment_id,report_version,reporter_id,amount_cents,method,paid_at,evidence_id,created_at) VALUES(?,1,?,1000,'YAPE',?,?,?)",
      )
      .bind(payment, b.id, f.now(), image, f.now()),
    ...(receivedEvent
      ? [
          db
            .prepare(
              "INSERT INTO payments_events(id,payment_id,event_type,actor_id,report_version,created_at) VALUES(?,?,'RECEIVED',?,1,?)",
            )
            .bind(crypto.randomUUID(), payment, s.id, f.now()),
        ]
      : []),
  ]);
  return { db, payment, agreement };
}
it('0006 conserva identificadores e historia y deriva únicamente revisión confirmada determinista', async () => {
  const { db, payment, agreement } = await legacy(true);
  await db.batch(env.TEST_MIGRATIONS.at(-1)!.queries.map((q) => db.prepare(q)));
  expect(
    await db
      .prepare('SELECT id,status,confirmed_report_version FROM payments_records WHERE id=?')
      .bind(payment)
      .first(),
  ).toEqual({ id: payment, status: 'RECEIVED', confirmed_report_version: 1 });
  expect(
    await db.prepare('SELECT id FROM agreements_agreements WHERE id=?').bind(agreement).first(),
  ).toEqual({ id: agreement });
  expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
  expect(
    (await db.prepare('PRAGMA quick_check').first<{ quick_check: string }>())?.quick_check,
  ).toBe('ok');
  await expect(db.prepare("UPDATE media_objects SET visibility='PUBLIC'").run()).rejects.toThrow();
});
it('preflight ambiguo aborta todo el batch, incluyendo ALTER, sin borrar registros', async () => {
  const { db, payment } = await legacy(false);
  await expect(
    db.batch(env.TEST_MIGRATIONS.at(-1)!.queries.map((q) => db.prepare(q))),
  ).rejects.toThrow();
  expect(
    await db.prepare('SELECT id,status FROM payments_records WHERE id=?').bind(payment).first(),
  ).toEqual({ id: payment, status: 'RECEIVED' });
  const columns = await db.prepare('PRAGMA table_info(payments_records)').all<{ name: string }>();
  expect(columns.results.some((c) => c.name === 'confirmed_report_version')).toBe(false);
});
