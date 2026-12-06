import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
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
    const id = crypto.randomUUID(),
      request = crypto.randomUUID(),
      now = f.now();
    await f.bindings.DB.batch([
      f.bindings.DB.prepare(
        "INSERT INTO agreements_requests(id,listing_id,buyer_id,seller_id,status,created_at) VALUES(?,?,?,?,'CONTINUE',?)",
      ).bind(request, listing, buyer.id, seller.id, now),
      f.bindings.DB.prepare(
        'INSERT INTO agreements_agreements(id,request_id,listing_id,buyer_id,seller_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      ).bind(id, request, listing, buyer.id, seller.id, now, now),
      f.bindings.DB.prepare(
        'INSERT INTO agreements_versions(agreement_id,version,amount_cents,conditions,due_at,created_by,created_at) VALUES(?,1,1000,?,?,?,?)',
      ).bind(id, 'Condiciones aceptadas', now + 3600, seller.id, now),
      f.bindings.DB.prepare(
        'INSERT INTO agreements_acceptances(agreement_id,version,user_id,accepted_at) VALUES(?,1,?,?)',
      ).bind(id, seller.id, now),
      f.bindings.DB.prepare(
        'INSERT INTO agreements_acceptances(agreement_id,version,user_id,accepted_at) VALUES(?,1,?,?)',
      ).bind(id, buyer.id, now),
      f.bindings.DB.prepare("UPDATE agreements_agreements SET status='ACCEPTED' WHERE id=?").bind(
        id,
      ),
      f.bindings.DB.prepare(
        "INSERT INTO payments_records(id,agreement_id,receiver_id,status,received_by,received_at,created_at) VALUES(?,?,?,'RECEIVED',?,?,?)",
      ).bind(crypto.randomUUID(), id, seller.id, seller.id, now, now),
    ]);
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
