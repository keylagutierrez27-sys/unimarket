import { it, expect } from 'vitest';
import { Validator, type Schema } from 'jsonschema';
import api from '../../../../specs/002-acuerdos-pagos-p2p/contracts/openapi.json';
import { slice2Fixture } from '../support/slice2-fixture';
import { png } from '../support/fixture';
type JsonObject = Record<string, unknown>;
function dereference(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(dereference);
  if (v && typeof v === 'object') {
    const o = v as JsonObject;
    if (typeof o.$ref === 'string') {
      let n: unknown = api;
      for (const part of o.$ref.slice(2).split('/')) n = (n as JsonObject)[part];
      return dereference(n);
    }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, dereference(x)]));
  }
  return v;
}
it('las31 operaciones montadas autentican y sus DTO de éxito respetan OpenAPI', async () => {
  const f = await slice2Fixture(),
    seen = new Set<string>();
  const definitions = Object.entries(api.paths).flatMap(([path, ops]) =>
    Object.entries(ops).map(([method, o]) => ({
      path,
      method: method.toUpperCase(),
      operation: o as unknown as {
        operationId: string;
        responses: Record<string, { content: Record<string, { schema: unknown }> }>;
      },
      re: new RegExp('^' + path.replace(/\{[^}]+\}/g, '[^/]+') + '$'),
    })),
  );
  const routes = f.app.routes.map((r) => r.method + ' ' + r.path);
  for (const d of definitions) {
    expect(routes).toContain(d.method + ' /api/v1' + d.path.replace(/\{([^}]+)\}/g, ':$1'));
    const path = d.path.replace(/\{[^}]+\}/g, crypto.randomUUID());
    const anonymous = await f.app.fetch(
      new Request(f.bindings.APP_ORIGIN + '/api/v1' + path, {
        method: d.method,
        headers: { Origin: f.bindings.APP_ORIGIN },
      }),
      f.bindings,
    );
    expect(anonymous.status).toBe(401);
  }
  async function run(path: string, auth: typeof f.buyer, body?: unknown, method = 'GET') {
    const d = definitions.find((x) => x.method === method && x.re.test(path.split('?')[0]))!;
    expect(d).toBeTruthy();
    const response =
      method === 'GET'
        ? await f.request(path, 'GET', undefined, auth)
        : await f.call(path, auth, body, crypto.randomUUID(), method);
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    seen.add(d.operation.operationId);
    if (response.headers.get('Content-Type')?.includes('application/json')) {
      const value = await response.json();
      const schema =
        d.operation.responses[String(response.status)].content['application/json'].schema;
      expect(
        new Validator().validate(value, dereference(schema) as Schema).errors.map((e) => e.stack),
      ).toEqual([]);
      return value as JsonObject;
    }
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
    return {};
  }
  const req = await run('/requests', f.buyer, { listingId: f.listingId }, 'POST'),
    rid = (req.resource as { id: string }).id;
  await run('/requests?role=buyer&pageSize=20', f.buyer);
  await run('/requests/' + rid, f.seller);
  await run(
    '/requests/' + rid + '/decision',
    f.seller,
    { expectedVersion: 1, decision: 'REJECT' },
    'POST',
  );
  // Fixture creates a full agreement; create another explicitly to cover the creation DTO.
  const r2 = await run('/requests', f.buyer, { listingId: f.listingId }, 'POST'),
    r2id = (r2.resource as { id: string }).id;
  await run(
    '/requests/' + r2id + '/decision',
    f.seller,
    { expectedVersion: 1, decision: 'CONTINUE' },
    'POST',
  );
  await run(
    '/requests/' + r2id + '/agreements',
    f.buyer,
    {
      expectedRequestVersion: 2,
      amountCents: 1000,
      conditions: 'Condiciones válidas de prueba.',
      dueAt: new Date((f.now() + 86400) * 1000).toISOString(),
    },
    'POST',
  );
  let a = await f.get();
  await run(
    '/agreements/' + a.id + '/versions',
    f.seller,
    {
      expectedVersion: a.version,
      amountCents: 1000,
      conditions: 'Versión dos con entrega acordada.',
      dueAt: a.dueAt,
    },
    'POST',
  );
  a = await f.get();
  await run(
    '/agreements/' + a.id + '/acceptances',
    f.buyer,
    { expectedVersion: a.version, versionNumber: 2 },
    'POST',
  );
  a = await f.get();
  await run(
    '/agreements/' + a.id + '/acceptances',
    f.seller,
    { expectedVersion: a.version, versionNumber: 2 },
    'POST',
  );
  await run('/agreements?role=buyer', f.buyer);
  await run('/agreements/' + a.id, f.buyer);
  await run('/agreements/' + a.id + '/versions', f.seller);
  const form = new FormData();
  form.set('purpose', 'PAYMENT_QR');
  form.set('file', new File([png], 'qr.png', { type: 'image/png' }));
  const qr = await run('/payments/media', f.seller, form, 'POST');
  await run('/me/payment-media/' + qr.mediaId, f.seller);
  const created = await run(
      '/me/payment-details',
      f.seller,
      {
        method: 'YAPE',
        holderName: 'Nombre del receptor',
        destination: '999888777',
        qrMediaId: qr.mediaId,
      },
      'POST',
    ),
    detailsId = (created.resource as { id: string }).id;
  await run('/me/payment-details', f.seller);
  await run(
    '/me/payment-details/' + detailsId,
    f.seller,
    {
      expectedVersion: 1,
      method: 'PLIN',
      holderName: 'Nombre del receptor',
      destination: '999888777',
      qrMediaId: qr.mediaId,
    },
    'PATCH',
  );
  await run('/agreements/' + a.id + '/payment-details', f.buyer);
  await run('/agreements/' + a.id + '/payment-details/' + detailsId + '/qr', f.buyer);
  const stage = async (purpose: string, actor: typeof f.buyer) => {
    const form = new FormData();
    form.set('purpose', purpose);
    form.set('agreementId', a.id);
    form.set('file', new File([png], 'proof.png', { type: 'image/png' }));
    return run('/payments/media', actor, form, 'POST');
  };
  let proof = await stage('PAYMENT_PROOF', f.buyer);
  a = await f.get();
  const reportBody = () => ({
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: a.payment.currentReportVersion,
    paymentDetailsId: detailsId,
    expectedDetailsVersion: 2,
    amountCents: 1000,
    paidAt: new Date(f.now() * 1000).toISOString(),
    evidenceId: proof.mediaId,
  });
  await run('/agreements/' + a.id + '/payment-reports', f.buyer, reportBody(), 'POST');
  await run('/agreements/' + a.id + '/evidence/' + proof.mediaId, f.seller);
  a = await f.get();
  await run(
    '/payments/' + a.payment.id + '/observation',
    f.seller,
    {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: 1,
      reason: 'Aclarar la referencia.',
    },
    'POST',
  );
  proof = await stage('PAYMENT_PROOF', f.buyer);
  a = await f.get();
  await run(
    '/agreements/' + a.id + '/payment-reports',
    f.buyer,
    { ...reportBody(), clarification: 'Referencia aclarada.' },
    'POST',
  );
  a = await f.get();
  await run(
    '/payments/' + a.payment.id + '/confirmation',
    f.seller,
    {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: 2,
    },
    'POST',
  );
  await run('/agreements/' + a.id + '/payment', f.buyer);
  // Second agreement supplies the delivery/completion branch; original supplies refund branch.
  const other = await f.json<{ items: { id: string; status: string }[] }>(
    await f.request('/agreements', 'GET', undefined, f.buyer),
  );
  const oid = other.items.find((x) => x.id !== a.id)!.id;
  let oa = await f.json<Awaited<ReturnType<typeof f.get>>>(
    await f.request('/agreements/' + oid, 'GET', undefined, f.buyer),
  );
  await run(
    '/agreements/' + oid + '/acceptances',
    f.buyer,
    { expectedVersion: oa.version, versionNumber: 1 },
    'POST',
  );
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run(
    '/agreements/' + oid + '/acceptances',
    f.seller,
    { expectedVersion: oa.version, versionNumber: 1 },
    'POST',
  );
  const oform = new FormData();
  oform.set('purpose', 'PAYMENT_PROOF');
  oform.set('agreementId', oid);
  oform.set('file', new File([png], 'proof.png', { type: 'image/png' }));
  const op = await run('/payments/media', f.buyer, oform, 'POST');
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run(
    '/agreements/' + oid + '/payment-reports',
    f.buyer,
    {
      expectedVersion: oa.version,
      expectedPaymentVersion: oa.payment.version,
      expectedReportVersion: 0,
      paymentDetailsId: detailsId,
      expectedDetailsVersion: 2,
      amountCents: 1000,
      paidAt: new Date(f.now() * 1000).toISOString(),
      evidenceId: op.mediaId,
    },
    'POST',
  );
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run(
    '/payments/' + oa.payment.id + '/confirmation',
    f.seller,
    {
      expectedVersion: oa.version,
      expectedPaymentVersion: oa.payment.version,
      expectedReportVersion: 1,
    },
    'POST',
  );
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run(
    '/agreements/' + oid + '/fulfillment',
    f.seller,
    { expectedVersion: oa.version },
    'POST',
  );
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run('/agreements/' + oid + '/receipt', f.buyer, { expectedVersion: oa.version }, 'POST');
  oa = await f.json(await f.request('/agreements/' + oid, 'GET', undefined, f.buyer));
  await run('/agreements/' + oid + '/completion', f.buyer, { expectedVersion: oa.version }, 'POST');
  a = await f.get();
  const cancellation = await run(
    '/agreements/' + a.id + '/cancellations',
    f.seller,
    { expectedVersion: a.version, mode: 'MUTUAL', reason: 'Anulación acordada.' },
    'POST',
  );
  a = await f.get();
  await run(
    '/agreements/' +
      a.id +
      '/cancellations/' +
      (cancellation.resource as { id: string }).id +
      '/decision',
    f.buyer,
    { expectedVersion: a.version, expectedCancellationVersion: 1, decision: 'ACCEPT' },
    'POST',
  );
  proof = await stage('REFUND_PROOF', f.seller);
  a = await f.get();
  const refund = await run(
    '/agreements/' + a.id + '/refunds',
    f.seller,
    {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      amountCents: 1000,
      reason: 'Devolución externa.',
      evidenceId: proof.mediaId,
    },
    'POST',
  );
  a = await f.get();
  await run(
    '/payments/refunds/' + (refund.resource as { id: string }).id + '/confirmation',
    f.buyer,
    { expectedVersion: a.version, expectedRefundVersion: 1 },
    'POST',
  );
  await run('/agreements/' + a.id, f.buyer);
  await run('/agreements/' + a.id + '/payment', f.buyer);
  await run('/agreements/' + a.id + '/history', f.buyer);
  await run('/me/payment-details/' + detailsId, f.seller, { expectedVersion: 2 }, 'DELETE');
  expect(seen.size).toBe(31);
}, 60000);
