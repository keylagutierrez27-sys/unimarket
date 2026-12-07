import { it, expect } from 'vitest';
import { fixture, png } from '../support/fixture';
it('el esquema de reservas impide solapamiento entre ofertas y conserva pago recibido', async () => {
  const f = await fixture(),
    seller = await f.student(),
    buyer = await f.student('buyer@unsch.edu.pe');
  const service = {
    type: 'SERVICE',
    title: 'Tutoría universitaria',
    description: 'Sesión de tutoría para estudiantes',
    categoryId: 'cat-tutorias',
    pricingMode: 'FIXED',
    priceCents: 1000,
    serviceKind: 'TUTORING',
    modality: 'ONLINE',
    imageIds: [],
  };
  const listing1 = (await (await f.request('/me/listings', 'POST', service, seller)).json()) as {
    listing: { id: string };
  };
  const listing2 = (await (await f.request('/me/listings', 'POST', service, seller)).json()) as {
    listing: { id: string };
  };
  for (const listing of [listing1, listing2])
    await f.bindings.DB.prepare(
      'INSERT INTO tutoring_offers(listing_id,tutor_id,course,topic,duration_minutes) VALUES(?,?,?,?,?)',
    )
      .bind(listing.listing.id, seller.id, 'Curso', 'Tema', 60)
      .run();
  async function agreement(listing: string) {
    async function post(path: string, auth: typeof buyer, body: unknown) {
      const form = body instanceof FormData;
      const headers = new Headers({
        Origin: f.bindings.APP_ORIGIN,
        Cookie: auth.cookie,
        'X-CSRF-Token': auth.csrf,
        'Idempotency-Key': crypto.randomUUID(),
      });
      if (!form) headers.set('Content-Type', 'application/json');
      const response = await f.app.fetch(
        new Request(f.bindings.APP_ORIGIN + '/api/v1' + path, {
          method: 'POST',
          headers,
          body: form ? (body as FormData) : JSON.stringify(body),
        }),
        f.bindings,
      );
      const value = (await response.json()) as { resource: { id: string }; mediaId: string };
      expect(response.ok).toBe(true);
      return value;
    }
    const r = await post('/requests', buyer, { listingId: listing });
    await post('/requests/' + r.resource.id + '/decision', seller, {
      expectedVersion: 1,
      decision: 'CONTINUE',
    });
    const created = await post('/requests/' + r.resource.id + '/agreements', seller, {
      expectedRequestVersion: 2,
      amountCents: 1000,
      conditions: 'Condiciones aceptadas para tutoría',
      dueAt: new Date((f.now() + 3600) * 1000).toISOString(),
    });
    const id = created.resource.id;
    await post('/agreements/' + id + '/acceptances', buyer, {
      expectedVersion: 1,
      versionNumber: 1,
    });
    await post('/agreements/' + id + '/acceptances', seller, {
      expectedVersion: 2,
      versionNumber: 1,
    });
    const details = await post('/me/payment-details', seller, {
      method: 'YAPE',
      holderName: 'Tutor de prueba',
      destination: '999888777',
      qrMediaId: null,
    });
    const form = new FormData();
    form.set('purpose', 'PAYMENT_PROOF');
    form.set('agreementId', id);
    form.set('file', new File([png], 'proof.png', { type: 'image/png' }));
    const proof = await post('/payments/media', buyer, form);
    const p = await post('/agreements/' + id + '/payment-reports', buyer, {
      expectedVersion: 3,
      expectedPaymentVersion: 1,
      expectedReportVersion: 0,
      paymentDetailsId: details.resource.id,
      expectedDetailsVersion: 1,
      amountCents: 1000,
      paidAt: new Date(f.now() * 1000).toISOString(),
      evidenceId: proof.mediaId,
    });
    await post('/payments/' + p.resource.id + '/confirmation', seller, {
      expectedVersion: 4,
      expectedPaymentVersion: 2,
      expectedReportVersion: 1,
    });
    return id;
  }
  const a = await agreement(listing1.listing.id),
    b = await agreement(listing2.listing.id),
    c = await agreement(listing2.listing.id);
  const reserve = (agreementId: string, listing: string, start: number, end: number) =>
    f.bindings.DB.prepare(
      "INSERT INTO tutoring_reservations(id,listing_id,agreement_id,tutor_id,student_id,starts_at,ends_at,modality,status,created_at) VALUES(?,?,?,?,?,?,?,'ONLINE','CONFIRMED',?)",
    )
      .bind(crypto.randomUUID(), listing, agreementId, seller.id, buyer.id, start, end, f.now())
      .run();
  await reserve(a, listing1.listing.id, 1000, 2000);
  await expect(reserve(b, listing2.listing.id, 1500, 2500)).rejects.toThrow('RESERVATION_OVERLAP');
  expect(
    (await f.bindings.DB.prepare('SELECT status FROM payments_records WHERE agreement_id=?')
      .bind(b)
      .first<{ status: string }>())!.status,
  ).toBe('RECEIVED');
  await reserve(c, listing2.listing.id, 2000, 3000);
  expect(
    (await f.bindings.DB.prepare(
      "SELECT count(*) n FROM tutoring_reservations WHERE status='CONFIRMED'",
    ).first<{ n: number }>())!.n,
  ).toBe(2);
});
