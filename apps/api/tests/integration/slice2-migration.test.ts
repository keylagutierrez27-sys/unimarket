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
    ...env.TEST_MIGRATIONS.slice(0, 5).flatMap((m) => m.queries.map((q) => db.prepare(q))),
  ]);
  // Seed the historical schema directly; current authentication requires 0007.
  const f = { now: () => 1800000000 },
    s = { id: crypto.randomUUID() },
    b = { id: crypto.randomUUID() },
    image = crypto.randomUUID(),
    listing = { id: crypto.randomUUID() };
  await db.batch([
    ...[s, b].map((u, i) =>
      db
        .prepare(
          "INSERT INTO users_accounts(id,email,password_hash,password_salt,password_iterations,verified_at,created_at,updated_at) VALUES(?,?,'hash','salt',1,?,?,?)",
        )
        .bind(u.id, 'legacy' + i + '@unsch.edu.pe', f.now(), f.now(), f.now()),
    ),
    db
      .prepare(
        "INSERT INTO media_objects(id,owner_id,object_key,context,content_type,size_bytes,sha256,created_at) VALUES(?,?,'legacy/image','LISTING','image/png',1,'hash',?)",
      )
      .bind(image, s.id, f.now()),
    db
      .prepare(
        "INSERT INTO catalog_listings(id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,condition,status,created_at,updated_at) VALUES(?,?,'PRODUCT','cat-libros','Libro legado','Un libro conservado','libro','FIXED',1000,'GOOD','PAUSED',?,?)",
      )
      .bind(listing.id, s.id, f.now(), f.now()),
  ]);
  await db.batch([
    db
      .prepare(
        "UPDATE media_objects SET state='CLAIMED',claimed_entity_id=?,claimed_at=? WHERE id=?",
      )
      .bind(listing.id, f.now(), image),
    db
      .prepare('INSERT INTO catalog_listing_images(listing_id,media_id,position) VALUES(?,?,1)')
      .bind(listing.id, image),
    db.prepare("UPDATE catalog_listings SET status='AVAILABLE' WHERE id=?").bind(listing.id),
  ]);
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
  await db.batch(env.TEST_MIGRATIONS[5]!.queries.map((q) => db.prepare(q)));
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
    db.batch(env.TEST_MIGRATIONS[5]!.queries.map((q) => db.prepare(q))),
  ).rejects.toThrow();
  expect(
    await db.prepare('SELECT id,status FROM payments_records WHERE id=?').bind(payment).first(),
  ).toEqual({ id: payment, status: 'RECEIVED' });
  const columns = await db.prepare('PRAGMA table_info(payments_records)').all<{ name: string }>();
  expect(columns.results.some((c) => c.name === 'confirmed_report_version')).toBe(false);
});
