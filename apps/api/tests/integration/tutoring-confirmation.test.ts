import { it, expect } from 'vitest';
import { slice3Fixture } from '../support/slice3-fixture';
import { png } from '../support/fixture';
import type { S2Agreement } from '@unimarket/contracts/agreements';
import { ReservationSchema } from '@unimarket/contracts/slice3';
it('two external payments remain CONFIRMED when only one concurrent reservation fits the tutor slot', async () => {
  const f = await slice3Fixture(),
    db = f.bindings.DB,
    start = f.now() + 86400,
    end = start + 3600,
    listing = crypto.randomUUID(),
    av = crypto.randomUUID(),
    school = await db.prepare('SELECT id FROM users_schools LIMIT 1').first<{ id: string }>();
  await db.batch([
    db
      .prepare(
        "INSERT INTO catalog_listings(id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,service_kind,modality,status,created_at,updated_at) VALUES(?,?,'SERVICE','cat-tutorias','Tutoría de cálculo','Sesiones de cálculo universitario','calculo','FIXED',1000,'TUTORING','ONLINE','AVAILABLE',?,?)",
      )
      .bind(listing, f.seller.id, f.now(), f.now()),
    db
      .prepare(
        `INSERT INTO tutoring_offers(listing_id,tutor_id,course,topic,duration_minutes,school_id,allowed_modalities_json) VALUES(?,?,'Cálculo','Integrales',60,?,'["ONLINE"]')`,
      )
      .bind(listing, f.seller.id, school!.id),
    db
      .prepare('INSERT INTO tutoring_availability(id,tutor_id,starts_at,ends_at) VALUES(?,?,?,?)')
      .bind(av, f.seller.id, start, end),
  ]);
  const ids: string[] = [],
    reservations: string[] = [];
  const buyers = [f.buyer, f.outsider];
  for (const buyer of buyers) {
    const agreement = crypto.randomUUID(),
      request = crypto.randomUUID(),
      payment = crypto.randomUUID();
    ids.push(agreement);
    await db.batch([
      db
        .prepare(
          "INSERT INTO agreements_requests(id,listing_id,buyer_id,seller_id,status,created_at) VALUES(?,?,?,?,'CONTINUE',?)",
        )
        .bind(request, listing, buyer.id, f.seller.id, f.now()),
      db
        .prepare(
          'INSERT INTO agreements_agreements(id,request_id,listing_id,buyer_id,seller_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
        )
        .bind(agreement, request, listing, buyer.id, f.seller.id, f.now(), f.now()),
      db
        .prepare(
          "INSERT INTO agreements_versions(agreement_id,version,amount_cents,conditions,due_at,created_by,created_at,tutoring_availability_id,tutoring_starts_at,tutoring_ends_at,tutoring_modality,tutoring_duration_minutes) VALUES(?,1,1000,'Tutoría durante una hora',?,?,?,?,?,?,'ONLINE',60)",
        )
        .bind(agreement, end, f.seller.id, f.now(), av, start, end),
      ...[buyer.id, f.seller.id].map((id) =>
        db
          .prepare(
            'INSERT INTO agreements_acceptances(agreement_id,version,user_id,accepted_at) VALUES(?,1,?,?)',
          )
          .bind(agreement, id, f.now()),
      ),
      db.prepare("UPDATE agreements_agreements SET status='ACCEPTED' WHERE id=?").bind(agreement),
      db.prepare('INSERT INTO agreements_deliveries(agreement_id) VALUES(?)').bind(agreement),
      db
        .prepare(
          'INSERT INTO payments_records(id,agreement_id,receiver_id,created_at) VALUES(?,?,?,?)',
        )
        .bind(payment, agreement, f.seller.id, f.now()),
    ]);
    const r = await f.json<{ resource: { id: string } }>(
      await f.call('/tutoring/reservations', buyer, {
        agreementId: agreement,
        expectedAgreementVersion: 1,
      }),
      201,
    );
    reservations.push(r.resource.id);
  }
  const details = await f.details();
  for (let i = 0; i < 2; i++) {
    const buyer = buyers[i]!,
      id = ids[i]!;
    let a = await f.json<S2Agreement>(
      await f.request('/agreements/' + id, 'GET', undefined, buyer),
    );
    const form = new FormData();
    form.set('purpose', 'PAYMENT_PROOF');
    form.set('agreementId', id);
    form.set('file', new File([png], 'private.png', { type: 'image/png' }));
    const m = await f.json<{ mediaId: string }>(await f.call('/payments/media', buyer, form), 201);
    await f.json(
      await f.call('/agreements/' + id + '/payment-reports', buyer, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 0,
        paymentDetailsId: details.resource.id,
        expectedDetailsVersion: 1,
        amountCents: 1000,
        paidAt: new Date(f.now() * 1000).toISOString(),
        evidenceId: m.mediaId,
      }),
      201,
    );
    a = await f.json<S2Agreement>(await f.request('/agreements/' + id, 'GET', undefined, buyer));
    await f.json(
      await f.call('/payments/' + a.payment.id + '/confirmation', f.seller, {
        expectedVersion: a.version,
        expectedPaymentVersion: a.payment.version,
        expectedReportVersion: 1,
      }),
    );
  }
  const r1 = ReservationSchema.parse(
      await f.json(
        await f.request('/tutoring/reservations/' + reservations[0], 'GET', undefined, f.buyer),
      ),
    ),
    r2 = ReservationSchema.parse(
      await f.json(
        await f.request('/tutoring/reservations/' + reservations[1], 'GET', undefined, f.outsider),
      ),
    );
  expect(r1.status).toBe('CONFIRMED');
  expect(r2.status).toBe('PENDING_PAYMENT');
  expect(r2.paymentStatus).toBe('CONFIRMED');
  expect(r2.lastConfirmationCode).toBe('SCHEDULE_CONFLICT');
  await f.json(
    await f.call('/tutoring/reservations/' + r2.id + '/confirmation', f.outsider, {
      expectedVersion: r2.version,
    }),
  );
  expect(
    (
      await db
        .prepare(
          "SELECT count(*) AS count FROM payments_records WHERE agreement_id IN (?,?) AND status='RECEIVED'",
        )
        .bind(ids[0], ids[1])
        .first<{ count: number }>()
    )?.count,
  ).toBe(2);
  expect(
    (
      await f.call(
        '/me/tutoring/availability/' + av,
        f.seller,
        { expectedVersion: 1 },
        undefined,
        'DELETE',
      )
    ).status,
  ).toBe(409);
}, 60000);
