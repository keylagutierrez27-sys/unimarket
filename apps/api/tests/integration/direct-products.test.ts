import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
import type { S2Request, S2MutationResult } from '@unimarket/contracts/agreements';

it('producto: solicitar y aceptar crea acuerdo, consentimientos, pago y avisos atómicos sin negociar', async () => {
  const f = await slice2Fixture('PRODUCT');
  const a = await f.get();
  expect(a).toMatchObject({
    listingType: 'PRODUCT',
    status: 'ACCEPTED',
    amountCents: 1000,
    currentVersionNumber: 1,
    payment: { status: 'UNREPORTED' },
    deliveryStatus: 'PENDING',
  });
  expect(a.allowedActions).toContain('REPORT_PAYMENT');
  expect(a.allowedActions).not.toContain('CREATE_VERSION');
  expect(a.allowedActions).not.toContain('ACCEPT_VERSION');
  const versions = await f.json<{ items: { acceptances: unknown[] }[] }>(
    await f.request('/agreements/' + a.id + '/versions', 'GET', undefined, f.buyer),
  );
  expect(versions.items).toHaveLength(1);
  expect(versions.items[0]!.acceptances).toHaveLength(2);
  expect(
    (await f.request('/agreements/' + a.id + '/payment-details', 'GET', undefined, f.buyer)).status,
  ).toBe(200);
  expect(
    (await f.call('/agreements/' + a.id + '/fulfillment', f.seller, { expectedVersion: a.version }))
      .status,
  ).toBe(409);
  expect(
    (
      await f.call('/agreements/' + a.id + '/versions', f.seller, {
        expectedVersion: a.version,
        amountCents: 2000,
        conditions: 'Cambiar condiciones del producto.',
        dueAt: a.dueAt,
      })
    ).status,
  ).toBe(409);
  expect(
    (await f.bindings.DB.prepare(
      'SELECT count(*) n FROM notifications_notifications WHERE target_path=?',
    )
      .bind('/acuerdos/' + a.id)
      .first<{ n: number }>())!.n,
  ).toBeGreaterThan(0);
});

it('precio fijo se congela con consentimiento, rechaza precios obsoletos y decisión duplicada es idempotente', async () => {
  const f = await slice2Fixture('PRODUCT');
  expect(
    (await f.call('/requests', f.buyer, { listingId: f.listingId, expectedPriceCents: 999 }))
      .status,
  ).toBe(409);
  const created = await f.json<S2MutationResult>(
    await f.call('/requests', f.buyer, { listingId: f.listingId, expectedPriceCents: 1000 }),
    201,
  );
  const r = await f.json<S2Request>(
    await f.request('/requests/' + created.resource.id, 'GET', undefined, f.buyer),
  );
  expect(r).toMatchObject({ status: 'PENDING', agreementId: null, productAmountCents: 1000 });
  await expect(
    f.bindings.DB.prepare('UPDATE agreements_requests SET product_amount_cents=1 WHERE id=?')
      .bind(r.id)
      .run(),
  ).rejects.toThrow();
  const key = crypto.randomUUID(),
    body = { expectedVersion: r.version, decision: 'CONTINUE' };
  await f.json(await f.call('/requests/' + r.id + '/decision', f.seller, body, key));
  const replay = await f.json<S2MutationResult>(
    await f.call('/requests/' + r.id + '/decision', f.seller, body, key),
  );
  expect(replay.replayed).toBe(true);
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) n FROM agreements_agreements WHERE request_id=?')
      .bind(r.id)
      .first<{ n: number }>())!.n,
  ).toBe(1);
  const accepted = await f.json<S2Request>(
    await f.request('/requests/' + r.id, 'GET', undefined, f.buyer),
  );
  const a = await f.json<{ version: number; dueAt: string }>(
    await f.request('/agreements/' + accepted.agreementId, 'GET', undefined, f.buyer),
  );
  expect(
    (
      await f.call('/requests/' + r.id + '/agreements', f.buyer, {
        expectedRequestVersion: 2,
        amountCents: 1,
        conditions: 'No puede renegociar el producto.',
        dueAt: a.dueAt,
      })
    ).status,
  ).toBe(409);
});

it('aceptar producto revierte todo si falla un participante de la transacción', async () => {
  const f = await slice2Fixture('PRODUCT');
  const r = await f.json<S2MutationResult>(
    await f.call('/requests', f.buyer, { listingId: f.listingId }),
    201,
  );
  await f.bindings.DB.exec(
    "CREATE TRIGGER fail_direct_payment BEFORE INSERT ON payments_records BEGIN SELECT RAISE(ABORT,'FORCED_INVALID'); END",
  );
  expect(
    (
      await f.call('/requests/' + r.resource.id + '/decision', f.seller, {
        expectedVersion: 1,
        decision: 'CONTINUE',
      })
    ).status,
  ).toBe(409);
  expect(
    await f.json(await f.request('/requests/' + r.resource.id, 'GET', undefined, f.buyer)),
  ).toMatchObject({ status: 'PENDING', agreementId: null, version: 1 });
});

it('servicio negociable conserva nueva versión y aceptación bilateral vigente', async () => {
  const f = await slice2Fixture('SERVICE', 'TUTORING');
  let a = await f.get();
  expect(a.status).toBe('PENDING_ACCEPTANCE');
  expect(a.serviceKind).toBe('TUTORING');
  expect(a.allowedActions).toContain('CREATE_VERSION');
  await f.json(
    await f.call('/agreements/' + a.id + '/versions', f.seller, {
      expectedVersion: a.version,
      amountCents: 1500,
      conditions: 'Condiciones revisadas para la sesión.',
      dueAt: a.dueAt,
    }),
    201,
  );
  a = await f.get();
  expect(a.currentVersionNumber).toBe(2);
  expect(a.status).toBe('PENDING_ACCEPTANCE');
  await f.accept();
  expect((await f.get()).status).toBe('ACCEPTED');
});
