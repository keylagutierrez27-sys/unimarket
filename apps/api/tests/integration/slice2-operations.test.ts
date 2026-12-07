import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { slice2Fixture } from '../support/slice2-fixture';
import { png } from '../support/fixture';
import { totp } from '../../src/modules/users/infrastructure/web-crypto-security';
import type {
  S2MutationResult,
  S2PaymentDetailsList,
  S2PaymentDetail,
  S2Agreement,
} from '@unimarket/contracts/agreements';
async function report(f: Awaited<ReturnType<typeof slice2Fixture>>, clarification?: string) {
  const details = await f.details(),
    proof = await f.stage(f.buyer, 'PAYMENT_PROOF', png),
    a = await f.get();
  const res = await f.call('/agreements/' + f.agreementId + '/payment-reports', f.buyer, {
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: a.payment.currentReportVersion,
    paymentDetailsId: details.resource.id,
    expectedDetailsVersion: 1,
    amountCents: 1000,
    paidAt: new Date(f.now() * 1000).toISOString(),
    evidenceId: proof.mediaId,
    ...(clarification ? { clarification } : {}),
  });
  await f.json(res, 201);
  return proof;
}
async function confirm(f: Awaited<ReturnType<typeof slice2Fixture>>) {
  const a = await f.get();
  await f.json(
    await f.call('/payments/' + a.payment.id + '/confirmation', f.seller, {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: a.payment.currentReportVersion,
    }),
  );
}
describe('Slice2 recorridos y concurrencia D1/R2', () => {
  it('versiones conservan consentimientos, bloquean QR y resuelven carrera de aceptar/versionar', async () => {
    const f = await slice2Fixture();
    expect(
      (
        await f.request(
          '/agreements/' + f.agreementId + '/payment-details',
          'GET',
          undefined,
          f.buyer,
        )
      ).status,
    ).toBe(403);
    let a = await f.get();
    await f.json(
      await f.call('/agreements/' + a.id + '/acceptances', f.buyer, {
        expectedVersion: a.version,
        versionNumber: 1,
      }),
    );
    a = await f.get();
    const results = await Promise.all([
      f.call('/agreements/' + a.id + '/versions', f.seller, {
        expectedVersion: a.version,
        amountCents: 1200,
        conditions: 'Nuevas condiciones para entrega.',
        dueAt: a.dueAt,
      }),
      f.call('/agreements/' + a.id + '/acceptances', f.seller, {
        expectedVersion: a.version,
        versionNumber: 1,
      }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(1);
    const after = await f.get();
    if (after.currentVersionNumber === 2) {
      expect(after.status).toBe('PENDING_ACCEPTANCE');
      const history = await f.agreements.versions(
        await f.users.authenticate(f.buyer.cookie.split('=')[1]),
        a.id,
      );
      expect(history.items[0].acceptances).toHaveLength(1);
    } else expect(after.status).toBe('ACCEPTED');
  });
  it('pago observado, aclaración, revisión, entrega y cierre explícito', async () => {
    const f = await slice2Fixture();
    await f.accept();
    const proof = await report(f);
    let a = await f.get();
    expect(a.payment.status).toBe('REPORTED');
    expect(a.deliveryStatus).toBe('PENDING');
    await f.json(
      await f.call('/payments/' + a.payment.id + '/observation', f.seller, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 1,
        reason: 'No se identifica la referencia.',
      }),
    );
    await report(f, 'Se adjunta referencia corregida.');
    a = await f.get();
    expect(a.payment.currentReportVersion).toBe(2);
    expect(
      (
        await f.call('/payments/' + a.payment.id + '/confirmation', f.buyer, {
          expectedVersion: a.version,
          expectedPaymentVersion: a.payment.version,
          expectedReportVersion: 2,
        })
      ).status,
    ).toBe(403);
    await confirm(f);
    a = await f.get();
    expect(a.payment.status).toBe('CONFIRMED');
    expect(a.deliveryStatus).toBe('PENDING');
    expect(
      (await f.call('/agreements/' + a.id + '/completion', f.buyer, { expectedVersion: a.version }))
        .status,
    ).toBe(409);
    await f.json(
      await f.call('/agreements/' + a.id + '/fulfillment', f.seller, {
        expectedVersion: a.version,
      }),
    );
    a = await f.get();
    expect(
      (await f.call('/agreements/' + a.id + '/receipt', f.seller, { expectedVersion: a.version }))
        .status,
    ).toBe(403);
    await f.json(
      await f.call('/agreements/' + a.id + '/receipt', f.buyer, { expectedVersion: a.version }),
    );
    a = await f.get();
    await f.json(
      await f.call('/agreements/' + a.id + '/completion', f.seller, { expectedVersion: a.version }),
    );
    expect((await f.get()).status).toBe('COMPLETED');
    expect((await f.request('/media/' + proof.mediaId)).status).toBe(404);
    const history = await f.json<{ items: unknown[] }>(
      await f.request('/agreements/' + a.id + '/history', 'GET', undefined, f.buyer),
    );
    expect(history.items.length).toBeGreaterThan(5);
  });
  it.each(['REPORTED', 'CONFIRMED'] as const)(
    'devolución de %s conserva pago, exige anulación adecuada y recepción buyer',
    async (status) => {
      const f = await slice2Fixture();
      await f.accept();
      await report(f);
      if (status === 'CONFIRMED') await confirm(f);
      let a = await f.get();
      if (status === 'CONFIRMED')
        expect(
          (
            await f.call('/agreements/' + a.id + '/cancellations', f.buyer, {
              expectedVersion: a.version,
              mode: 'UNILATERAL',
              reason: 'Solicito anulación.',
            })
          ).status,
        ).toBe(409);
      const cancellation = await f.json<S2MutationResult>(
        await f.call('/agreements/' + a.id + '/cancellations', f.buyer, {
          expectedVersion: a.version,
          mode: status === 'CONFIRMED' ? 'MUTUAL' : 'UNILATERAL',
          reason: 'Acordamos devolver el libro.',
        }),
        201,
      );
      if (status === 'CONFIRMED') {
        a = await f.get();
        await f.json(
          await f.call(
            '/agreements/' + a.id + '/cancellations/' + cancellation.resource.id + '/decision',
            f.seller,
            { expectedVersion: a.version, expectedCancellationVersion: 1, decision: 'ACCEPT' },
          ),
        );
      }
      a = await f.get();
      expect(a.status).toBe('CANCELLED');
      expect(a.payment.status).toBe(status);
      const proof = await f.stage(f.seller, 'REFUND_PROOF', png);
      a = await f.get();
      const refund = await f.json<S2MutationResult>(
        await f.call('/agreements/' + a.id + '/refunds', f.seller, {
          expectedVersion: a.version,
          expectedPaymentVersion: a.payment.version,
          amountCents: 1000,
          reason: 'Devolución externa total.',
          evidenceId: proof.mediaId,
        }),
        201,
      );
      a = await f.get();
      expect(
        (
          await f.call('/payments/refunds/' + refund.resource.id + '/confirmation', f.seller, {
            expectedVersion: a.version,
            expectedRefundVersion: 1,
          })
        ).status,
      ).toBe(403);
      const key = crypto.randomUUID(),
        body = { expectedVersion: a.version, expectedRefundVersion: 1 };
      await f.json(
        await f.call(
          '/payments/refunds/' + refund.resource.id + '/confirmation',
          f.buyer,
          body,
          key,
        ),
      );
      const replay = await f.json<S2MutationResult>(
        await f.call(
          '/payments/refunds/' + refund.resource.id + '/confirmation',
          f.buyer,
          body,
          key,
        ),
      );
      expect(replay.replayed).toBe(true);
      a = await f.get();
      expect(a.refund.status).toBe('REFUNDED');
      expect(a.payment.status).toBe(status);
      expect(a.status).toBe('CANCELLED');
    },
  );
  it('idempotencia, propietario y snapshot; ningún tercero ve historia o instrucciones', async () => {
    const f = await slice2Fixture(),
      key = crypto.randomUUID();
    let a = await f.get();
    const body = { expectedVersion: a.version, versionNumber: 1 };
    await f.json(await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key));
    expect(
      (
        await f.json<S2MutationResult>(
          await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key),
        )
      ).replayed,
    ).toBe(true);
    expect(
      (
        await f.call(
          '/agreements/' + a.id + '/acceptances',
          f.buyer,
          { ...body, versionNumber: 2 },
          key,
        )
      ).status,
    ).toBe(409);
    a = await f.get();
    await f.json(
      await f.call('/agreements/' + a.id + '/acceptances', f.seller, {
        expectedVersion: a.version,
        versionNumber: 1,
      }),
    );
    const d = await f.details(),
      proof = await f.stage(f.buyer, 'PAYMENT_PROOF', png);
    a = await f.get();
    await f.json(
      await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 0,
        paymentDetailsId: d.resource.id,
        expectedDetailsVersion: 1,
        amountCents: 1000,
        paidAt: new Date(f.now() * 1000).toISOString(),
        evidenceId: proof.mediaId,
      }),
      201,
    );
    await f.json(
      await f.call(
        '/me/payment-details/' + d.resource.id,
        f.seller,
        {
          expectedVersion: 1,
          method: 'PLIN',
          holderName: 'Nuevo titular',
          destination: '111222333',
          qrMediaId: null,
        },
        crypto.randomUUID(),
        'PATCH',
      ),
    );
    const detail = await f.json<S2PaymentDetail>(
      await f.request('/agreements/' + a.id + '/payment', 'GET', undefined, f.buyer),
    );
    expect(detail.reports[0].detailsSnapshot?.destination).toBe('999888777');
    const third = await f.student('third@unsch.edu.pe');
    for (const path of [
      '/agreements/' + a.id,
      '/agreements/' + a.id + '/history',
      '/agreements/' + a.id + '/evidence/' + proof.mediaId,
    ])
      expect((await f.request(path, 'GET', undefined, third)).status).toBe(404);
  });
  it('QR solo ACCEPTED, PDF privado y ADMIN requiere MFA más vínculo revocable', async () => {
    const f = await slice2Fixture(),
      qr = await f.stage(f.seller, 'PAYMENT_QR', png),
      d = await f.details(qr.mediaId);
    await f.accept();
    expect(
      (
        await f.request(
          '/agreements/' + f.agreementId + '/payment-details/' + d.resource.id + '/qr',
          'GET',
          undefined,
          f.buyer,
        )
      ).status,
    ).toBe(200);
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const proof = await f.stage(f.buyer, 'PAYMENT_PROOF', await pdf.save(), 'application/pdf');
    let a = await f.get();
    await f.json(
      await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 0,
        paymentDetailsId: d.resource.id,
        expectedDetailsVersion: 1,
        amountCents: 1000,
        paidAt: new Date(f.now() * 1000).toISOString(),
        evidenceId: proof.mediaId,
      }),
      201,
    );
    const direct = await f.request(
      '/agreements/' + a.id + '/evidence/' + proof.mediaId,
      'GET',
      undefined,
      f.seller,
    );
    expect(direct.status).toBe(200);
    expect(direct.headers.get('Content-Disposition')).toContain('attachment');
    expect(direct.headers.get('Cache-Control')).toBe('no-store');
    const originalAdmin = await f.student('admin@unsch.edu.pe'),
      secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    await f.bindings.DB.batch([
      f.bindings.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?").bind(
        originalAdmin.id,
      ),
      f.bindings.DB.prepare(
        'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at) VALUES(?,?,?,?)',
      ).bind(originalAdmin.id, await f.security.encrypt(secret), 'v1', f.now()),
    ]);
    const challenge = await f.json<{ challengeId: string }>(
      await f.request('/auth/login', 'POST', {
        email: 'admin@unsch.edu.pe',
        password: 'strong password 123',
      }),
      202,
    );
    const login = await f.request('/auth/mfa/verify', 'POST', {
      challengeId: challenge.challengeId,
      code: await totp(secret, Math.floor(f.now() / 30)),
    });
    const session = await f.json<{ csrfToken: string }>(login);
    const admin = {
      cookie: login.headers.get('Set-Cookie')!.split(';')[0],
      csrf: session.csrfToken,
    };
    const path = '/agreements/' + a.id + '/evidence/' + proof.mediaId;
    expect((await f.request(path, 'GET', undefined, admin)).status).toBe(404);
    const incident = crypto.randomUUID();
    await f.bindings.DB.batch([
      f.bindings.DB.prepare(
        'INSERT INTO trust_incidents(id,reporter_id,target_agreement_id,reason,created_at) VALUES(?,?,?,?,?)',
      ).bind(incident, f.buyer.id, a.id, 'Revisión de prueba', f.now()),
      f.bindings.DB.prepare(
        'INSERT INTO trust_incident_access(incident_id,user_id,granted_by,justification,granted_at) VALUES(?,?,?,?,?)',
      ).bind(
        incident,
        originalAdmin.id,
        originalAdmin.id,
        'Asignación controlada de prueba',
        f.now(),
      ),
    ]);
    expect((await f.request(path, 'GET', undefined, admin)).status).toBe(200);
    expect(
      (
        await f.request(
          '/agreements/' + a.id + '/payment-details/' + d.resource.id + '/qr',
          'GET',
          undefined,
          admin,
        )
      ).status,
    ).toBe(404);
    await f.bindings.DB.prepare('UPDATE trust_incident_access SET revoked_at=? WHERE incident_id=?')
      .bind(f.now(), incident)
      .run();
    expect((await f.request(path, 'GET', undefined, admin)).status).toBe(404);
  });
  it('cancelar contra confirmar dinero o informar entrega permite solo un ganador', async () => {
    const f = await slice2Fixture();
    await f.accept();
    await report(f);
    const a = await f.get();
    const result = await Promise.all([
      f.call('/agreements/' + a.id + '/cancellations', f.buyer, {
        expectedVersion: a.version,
        mode: 'UNILATERAL',
        reason: 'Cancelar antes de entregar.',
      }),
      f.call('/payments/' + a.payment.id + '/confirmation', f.seller, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 1,
      }),
    ]);
    expect(result.filter((r) => r.ok)).toHaveLength(1);
    expect(result.filter((r) => r.status === 409)).toHaveLength(1);
    const after = await f.get();
    expect(after.status === 'CANCELLED' && after.payment.status === 'CONFIRMED').toBe(false);
  });
});
