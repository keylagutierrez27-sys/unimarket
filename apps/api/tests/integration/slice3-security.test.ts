import { slice3Projections } from '../../src/slice3-projections';
import { it, expect } from 'vitest';
import { slice3Fixture } from '../support/slice3-fixture';
import { png } from '../support/fixture';
import { TrustService } from '../../src/modules/trust/application/trust-service';
import { D1Slice3Repository } from '../../src/platform/infrastructure/d1-slice3-repository';
import { PrivateEvidenceInspector } from '../../src/platform/media/private-evidence-inspector';
it('limits five private attachments, replays safely, preserves scope and revokes incident grants', async () => {
  const f = await slice3Fixture();
  await f.accept();
  const opened = await f.json<{ resource: { id: string } }>(
      await f.call('/incidents', f.buyer, {
        target: { type: 'AGREEMENT', id: f.agreementId },
        reason: 'Evidencia documentada',
      }),
      201,
    ),
    id = opened.resource.id,
    path = '/incidents/' + id;
  const form = (version: number) => {
    const x = new FormData();
    x.set('expectedVersion', String(version));
    x.set('file', new File([png], 'prueba.jfif', { type: 'image/png' }));
    return x;
  };
  const key = crypto.randomUUID();
  const first = await f.json<{ resource: { id: string } }>(
    await f.call(path + '/evidence', f.buyer, form(1), key),
    201,
  );
  for (let version = 2; version <= 4; version++)
    await f.json(await f.call(path + '/evidence', f.buyer, form(version)), 201);
  const competing = await Promise.all([
    f.call(path + '/evidence', f.buyer, form(5)),
    f.call(path + '/evidence', f.buyer, form(5)),
  ]);
  expect(competing.map((r) => r.status).sort()).toEqual([201, 409]);
  expect((await f.call(path + '/evidence', f.buyer, form(6))).status).toBe(422);
  const replay = await f.json<{ replayed: boolean }>(
    await f.call(path + '/evidence', f.buyer, form(1), key),
    201,
  );
  expect(replay.replayed).toBe(true);
  expect((await f.call(path + '/evidence', f.buyer, form(2), key)).status).toBe(409);
  const ep = path + '/evidence/' + first.resource.id;
  expect((await f.request(ep, 'GET', undefined, f.outsider)).status).toBe(403);
  expect((await f.request(ep, 'GET', undefined, f.admin)).status).toBe(403);
  await f.json(
    await f.call('/admin/incidents/' + id + '/review', f.admin, {
      expectedVersion: 6,
      reason: 'Revisión autorizada',
    }),
  );
  const privateResponse = await f.request(ep, 'GET', undefined, f.admin);
  expect(privateResponse.status).toBe(200);
  expect(privateResponse.headers.get('Cache-Control')).toBe('no-store');
  expect(privateResponse.headers.get('Content-Disposition')).toContain('attachment');
  await f.json(
    await f.call(
      '/admin/incidents/' + id + '/assignments/' + f.admin.id,
      f.admin,
      { expectedVersion: 7, reason: 'Acceso finalizado' },
      undefined,
      'DELETE',
    ),
  );
  expect((await f.request(ep, 'GET', undefined, f.admin)).status).toBe(403);
  expect(
    (
      await f.bindings.DB.prepare(
        'SELECT count(*) AS count FROM trust_incident_evidence WHERE incident_id=?',
      )
        .bind(id)
        .first<{ count: number }>()
    )?.count,
  ).toBe(5);
}, 60000);
it('R2 failure writes no metadata; later D1 failure leaves only a private unlinked object', async () => {
  const f = await slice3Fixture();
  await f.accept();
  const incident = await f.json<{ resource: { id: string } }>(
      await f.call('/incidents', f.buyer, {
        target: { type: 'AGREEMENT', id: f.agreementId },
        reason: 'Prueba de fallo',
      }),
      201,
    ),
    id = incident.resource.id;
  const repo = new D1Slice3Repository(f.bindings.DB, [], slice3Projections),
    security = {
      id: () => crypto.randomUUID(),
      hash: (v: string) => f.security.abuseKey(v),
      encrypt: (v: string) => f.security.encrypt(v),
      decrypt: (v: string) => f.security.decrypt(v),
    },
    inspector = new PrivateEvidenceInspector(),
    actor = await f.users.authenticate(f.buyer.cookie.split('=')[1]!);
  const call = {
    operation: 'attachPrivateIncidentEvidence' as const,
    actor,
    params: { incidentId: id },
    query: {},
    body: { expectedVersion: 1 },
    key: crypto.randomUUID(),
  };
  let objectKey = '';
  const storage = {
    inspect: (b: Uint8Array, m: string) => inspector.inspect(b, m),
    async put() {
      throw new Error('R2 unavailable');
    },
    async get() {
      return null;
    },
  };
  const service = new TrustService(repo, f.s3uow, security, { now: f.now }, storage);
  await expect(service.attach(call, png, 'image/png')).rejects.toThrow('R2 unavailable');
  const orphan = new TrustService(
    repo,
    {
      async replay() {
        return null;
      },
      async execute() {
        throw new Error('D1 unavailable');
      },
    },
    security,
    { now: f.now },
    {
      ...storage,
      async put(key, bytes, mime) {
        objectKey = key;
        await f.bindings.MEDIA.put(key, new Uint8Array(bytes).buffer, {
          customMetadata: { visibility: 'PRIVATE' },
          httpMetadata: { contentType: mime },
        });
      },
    },
  );
  await expect(
    orphan.attach({ ...call, key: crypto.randomUUID() }, png, 'image/png'),
  ).rejects.toThrow('D1 unavailable');
  expect((await f.bindings.MEDIA.head(objectKey))?.customMetadata?.visibility).toBe('PRIVATE');
  expect(
    (
      await f.bindings.DB.prepare(
        'SELECT count(*) AS count FROM trust_incident_evidence WHERE incident_id=?',
      )
        .bind(id)
        .first<{ count: number }>()
    )?.count,
  ).toBe(0);
});
