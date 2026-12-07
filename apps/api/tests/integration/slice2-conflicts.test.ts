import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
import { png } from '../support/fixture';
import type { S2MutationResult } from '@unimarket/contracts/agreements';

it('solicitudes derivan propietario, rechazan oferta propia/retirada y no duplican acuerdo', async () => {
  const f = await slice2Fixture();
  expect((await f.call('/requests', f.seller, { listingId: f.listingId })).status).toBe(403);
  expect(
    (
      await f.call('/requests/' + f.requestId + '/agreements', f.buyer, {
        expectedRequestVersion: 2,
        amountCents: 1000,
        conditions: 'Otras condiciones válidas',
        dueAt: new Date((f.now() + 3600) * 1000).toISOString(),
      })
    ).status,
  ).toBe(409);
  await f.bindings.DB.prepare("UPDATE catalog_listings SET status='PAUSED' WHERE id=?")
    .bind(f.listingId)
    .run();
  expect((await f.call('/requests', f.buyer, { listingId: f.listingId })).status).toBe(404);
});
it('propuesta mutua no congela hechos; aceptar snapshot obsoleto falla, rechazo conserva acuerdo', async () => {
  const f = await slice2Fixture();
  await f.accept();
  let a = await f.get();
  const c = await f.json<S2MutationResult>(
    await f.call('/agreements/' + a.id + '/cancellations', f.buyer, {
      expectedVersion: a.version,
      mode: 'MUTUAL',
      reason: 'Propongo cancelar la operación.',
    }),
    201,
  );
  a = await f.get();
  expect(
    (
      await f.call(
        '/agreements/' + a.id + '/cancellations/' + c.resource.id + '/decision',
        f.buyer,
        { expectedVersion: a.version, expectedCancellationVersion: 1, decision: 'ACCEPT' },
      )
    ).status,
  ).toBe(403);
  await f.json(
    await f.call('/agreements/' + a.id + '/fulfillment', f.seller, { expectedVersion: a.version }),
  );
  a = await f.get();
  expect(
    (
      await f.call(
        '/agreements/' + a.id + '/cancellations/' + c.resource.id + '/decision',
        f.seller,
        { expectedVersion: a.version, expectedCancellationVersion: 1, decision: 'ACCEPT' },
      )
    ).status,
  ).toBe(409);
  await f.json(
    await f.call(
      '/agreements/' + a.id + '/cancellations/' + c.resource.id + '/decision',
      f.seller,
      { expectedVersion: a.version, expectedCancellationVersion: 1, decision: 'REJECT' },
    ),
  );
  a = await f.get();
  expect(a.status).toBe('ACCEPTED');
  expect(a.deliveryStatus).toBe('FULFILLMENT_REPORTED');
  expect(
    (
      await f.call('/agreements/' + a.id + '/cancellations', f.buyer, {
        expectedVersion: a.version,
        mode: 'UNILATERAL',
        reason: 'Cancelar con entrega informada.',
      })
    ).status,
  ).toBe(409);
});
it('medio obsoleto no consume prueba; revisión concurrente tiene un ganador y conserva monto discrepante', async () => {
  const f = await slice2Fixture();
  await f.accept();
  const d = await f.details(),
    proof = await f.stage(f.buyer, 'PAYMENT_PROOF', png);
  let a = await f.get();
  await f.json(
    await f.call(
      '/me/payment-details/' + d.resource.id,
      f.seller,
      {
        expectedVersion: 1,
        method: 'PLIN',
        holderName: 'Titular vigente',
        destination: '123456789',
        qrMediaId: null,
      },
      crypto.randomUUID(),
      'PATCH',
    ),
  );
  const report = {
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: 0,
    paymentDetailsId: d.resource.id,
    expectedDetailsVersion: 1,
    amountCents: 800,
    paidAt: new Date(f.now() * 1000).toISOString(),
    evidenceId: proof.mediaId,
  };
  expect((await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, report)).status).toBe(
    409,
  );
  expect(
    (
      await f.bindings.DB.prepare('SELECT state FROM media_objects WHERE id=?')
        .bind(proof.mediaId)
        .first<{ state: string }>()
    )?.state,
  ).toBe('STAGED');
  await f.json(
    await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, {
      ...report,
      expectedDetailsVersion: 2,
    }),
    201,
  );
  a = await f.get();
  const body = {
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: 1,
  };
  const results = await Promise.all([
    f.call('/payments/' + a.payment.id + '/confirmation', f.seller, body),
    f.call('/payments/' + a.payment.id + '/observation', f.seller, {
      ...body,
      reason: 'Monto discrepante requiere revisión.',
    }),
  ]);
  expect(results.filter((r) => r.ok)).toHaveLength(1);
  expect(results.filter((r) => r.status === 409)).toHaveLength(1);
  expect((await f.get()).payment.reportedAmountCents).toBe(800);
});
