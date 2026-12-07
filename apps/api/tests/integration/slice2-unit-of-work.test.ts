import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
import { png } from '../support/fixture';

it('un fallo intermedio revierte negocio, guardas, auditoría, avisos e idempotencia; retry funciona', async () => {
  const f = await slice2Fixture(),
    a = await f.get(),
    key = crypto.randomUUID();
  const tables = [
    'agreements_operation_guards',
    'administration_audit_entries',
    'notifications_events',
    'notifications_notifications',
    'administration_idempotency_keys',
    'agreements_acceptances',
  ];
  const counts = () =>
    Promise.all(
      tables.map((t) =>
        f.bindings.DB.prepare(`SELECT count(*) n FROM ${t}`).first<{ n: number }>(),
      ),
    );
  const before = await counts();
  await f.bindings.DB.prepare(
    "CREATE TRIGGER synthetic_event_failure BEFORE INSERT ON notifications_events BEGIN SELECT RAISE(ABORT,'SYNTHETIC_FAILURE'); END",
  ).run();
  const body = { expectedVersion: a.version, versionNumber: 1 };
  expect((await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key)).ok).toBe(false);
  expect(await counts()).toEqual(before);
  expect((await f.get()).version).toBe(a.version);
  await f.bindings.DB.prepare('DROP TRIGGER synthetic_event_failure').run();
  await f.json(await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key));
  expect((await f.get()).version).toBe(a.version + 1);
});

it('fallo D1 tras R2 put conserva solo un objeto privado sin metadatos ni vínculo público', async () => {
  const f = await slice2Fixture();
  await f.accept();
  const before = (await f.bindings.MEDIA.list({ prefix: 'financial/' })).objects.map((o) => o.key);
  await f.bindings.DB.prepare(
    "CREATE TRIGGER synthetic_media_failure BEFORE INSERT ON media_objects BEGIN SELECT RAISE(ABORT,'SYNTHETIC_FAILURE'); END",
  ).run();
  const data = new FormData();
  data.set('purpose', 'PAYMENT_PROOF');
  data.set('agreementId', f.agreementId);
  data.set('file', new File([png], 'proof.png', { type: 'image/png' }));
  const response = await f.call('/payments/media', f.buyer, data);
  expect(response.ok).toBe(false);
  const objects = (await f.bindings.MEDIA.list({ prefix: 'financial/' })).objects.filter(
    (o) => !before.includes(o.key),
  );
  expect(objects).toHaveLength(1);
  const object = await f.bindings.MEDIA.head(objects[0].key);
  expect(object?.customMetadata?.visibility).toBe('PRIVATE');
  expect(
    await f.bindings.DB.prepare('SELECT id FROM media_objects WHERE object_key=?')
      .bind(objects[0].key)
      .first(),
  ).toBeNull();
  expect(await response.text()).not.toContain(objects[0].key);
});
