import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { OfferSchema, OffersPageSchema } from '@unimarket/contracts/slice3';
async function setup() {
  const f = await fixture(),
    tutor = await f.student();
  const school = (await f.bindings.DB.prepare(
    'SELECT id,name FROM users_schools ORDER BY id LIMIT 1',
  ).first<{ id: string; name: string }>())!;
  await f.request(
    '/me',
    'PATCH',
    {
      expectedVersion: tutor.version,
      displayName: 'Tutor UNSCH',
      schoolId: school.id,
      bio: 'Apoyo académico.',
    },
    tutor,
  );
  const input = {
    type: 'SERVICE',
    title: 'Tutorías de Física y Álgebra lineal',
    description: 'Clases de física y álgebra lineal para estudiantes universitarios.',
    categoryId: 'cat-tutorias',
    pricingMode: 'QUOTE',
    priceCents: null,
    serviceKind: 'TUTORING',
    modality: 'ONLINE',
    imageIds: [],
  };
  const created = await f.request('/me/listings', 'POST', input, tutor);
  expect(created.status).toBe(201);
  const { listing } = (await created.json()) as { listing: { id: string; version: number } };
  return { ...f, tutor, school, input, listing };
}
it('shows a catalog tutoring listing immediately with public author/school metadata and no GET side effects', async () => {
  const f = await setup();
  const catalog = (await (
    await f.request('/catalog?q=' + encodeURIComponent('Física'))
  ).json()) as { items: { id: string }[] };
  expect(catalog.items.some((x) => x.id === f.listing.id)).toBe(true);
  const get = async () =>
    OffersPageSchema.parse(
      await (await f.request('/tutoring/offers?q=' + encodeURIComponent('fisica'))).json(),
    );
  const offers = await get();
  expect(offers.items).toHaveLength(1);
  expect(offers.items[0]).toMatchObject({
    listingId: f.listing.id,
    tutorId: f.tutor.id,
    tutorName: 'Tutor UNSCH',
    title: f.input.title,
    course: f.input.title,
    schoolId: f.school.id,
    schoolName: f.school.name,
    durationMinutes: null,
    version: 0,
    legacyIncomplete: true,
  });
  expect(JSON.stringify(offers)).not.toContain('a@unsch.edu.pe');
  expect((await get()).items).toEqual(offers.items);
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) AS n FROM tutoring_offers').first<{
      n: number;
    }>())!.n,
  ).toBe(0);
  const filtered = OffersPageSchema.parse(
    await (await f.request('/tutoring/offers?course=fisica&schoolId=' + f.school.id)).json(),
  );
  expect(filtered.items.map((o) => o.listingId)).toEqual([f.listing.id]);
});
it('keeps explicit specialization authoritative and permits the existing initial editor version zero', async () => {
  const f = await setup();
  OfferSchema.parse(await (await f.request('/tutoring/offers/' + f.listing.id)).json());
  const auth = await f.users.authenticate(f.tutor.cookie.split('=')[1]!);
  const result = await f.app.fetch(
    new Request(f.bindings.APP_ORIGIN + '/api/v1/me/tutoring/offers/' + f.listing.id, {
      method: 'PUT',
      headers: {
        Origin: f.bindings.APP_ORIGIN,
        Cookie: f.tutor.cookie,
        'X-CSRF-Token': f.tutor.csrf,
        'Idempotency-Key': crypto.randomUUID(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        expectedVersion: 0,
        course: 'Física I',
        topic: 'Mecánica y vectores',
        schoolId: f.school.id,
        durationMinutes: 45,
        allowedModalities: ['ONLINE'],
      }),
    }),
    f.bindings,
  );
  expect(auth.id).toBe(f.tutor.id);
  expect(result.status).toBe(200);
  const detail = OfferSchema.parse(
    await (await f.request('/tutoring/offers/' + f.listing.id)).json(),
  );
  expect(detail).toMatchObject({
    course: 'Física I',
    topic: 'Mecánica y vectores',
    durationMinutes: 45,
    legacyIncomplete: false,
    version: 1,
  });
  const list = OffersPageSchema.parse(await (await f.request('/tutoring/offers')).json());
  expect(list.items).toHaveLength(1);
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) AS n FROM tutoring_offers').first<{
      n: number;
    }>())!.n,
  ).toBe(1);
});
it('uses the same public availability/category/owner restrictions as catalog', async () => {
  const f = await setup();
  const list = async () =>
    OffersPageSchema.parse(await (await f.request('/tutoring/offers')).json());
  expect((await list()).items).toHaveLength(1);
  await f.request(
    '/me/listings/' + f.listing.id + '/status',
    'POST',
    { expectedVersion: 1, status: 'PAUSED' },
    f.tutor,
  );
  expect((await list()).items).toEqual([]);
  expect((await f.request('/tutoring/offers/' + f.listing.id)).status).toBe(404);
  await f.request(
    '/me/listings/' + f.listing.id + '/status',
    'POST',
    { expectedVersion: 2, status: 'AVAILABLE' },
    f.tutor,
  );
  expect((await list()).items).toHaveLength(1);
  for (const query of [
    "UPDATE catalog_categories SET active=0 WHERE id='cat-tutorias'",
    'UPDATE catalog_listings SET restricted=1 WHERE id=?',
    "UPDATE catalog_listings SET status='SOLD' WHERE id=?",
    'UPDATE users_accounts SET enabled=0 WHERE id=?',
  ]) {
    await f.bindings.DB.prepare(
      "UPDATE catalog_categories SET active=1 WHERE id='cat-tutorias'",
    ).run();
    await f.bindings.DB.prepare(
      "UPDATE catalog_listings SET restricted=0,status='AVAILABLE' WHERE id=?",
    )
      .bind(f.listing.id)
      .run();
    const stmt = f.bindings.DB.prepare(query);
    await (
      query.includes('?')
        ? stmt.bind(query.includes('users_accounts') ? f.tutor.id : f.listing.id)
        : stmt
    ).run();
    f.advance(21); // Direct SQL changes become visible after the revision TTL.
    expect((await list()).items).toEqual([]);
  }
});
