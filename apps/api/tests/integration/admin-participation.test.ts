import { it, expect } from 'vitest';
import { slice3Fixture } from '../support/slice3-fixture';

it('ADMIN con MFA publica, solicita, cobra y ofrece tutorías sin acceso a operaciones ajenas', async () => {
  const f = await slice3Fixture();
  const own = await f.json<{ listing: { id: string } }>(
    await f.request(
      '/me/listings',
      'POST',
      {
        type: 'SERVICE',
        title: 'Tutoría del administrador',
        description: 'Asesoría académica de cálculo universitario.',
        categoryId: 'cat-tutorias',
        pricingMode: 'FIXED',
        priceCents: 1000,
        serviceKind: 'TUTORING',
        modality: 'ONLINE',
        imageIds: [],
      },
      f.admin,
    ),
    201,
  );
  await f.json(await f.call('/requests', f.admin, { listingId: f.listingId }), 201);
  const incoming = await f.json<{ resource: { id: string } }>(
    await f.call('/requests', f.buyer, { listingId: own.listing.id }),
    201,
  );
  await f.json(
    await f.call('/requests/' + incoming.resource.id + '/decision', f.admin, {
      expectedVersion: 1,
      decision: 'CONTINUE',
    }),
  );
  await f.json(
    await f.call('/requests/' + incoming.resource.id + '/agreements', f.admin, {
      expectedRequestVersion: 2,
      amountCents: 1000,
      conditions: 'Tutoría virtual con ejercicios de cálculo.',
      dueAt: new Date((f.now() + 86400) * 1000).toISOString(),
    }),
    201,
  );
  await f.json(
    await f.call('/me/payment-details', f.admin, {
      method: 'YAPE',
      holderName: 'Administrador tutor',
      destination: '999888777',
      qrMediaId: null,
    }),
    201,
  );
  await f.json(
    await f.call('/me/tutoring/availability', f.admin, {
      startAt: new Date((f.now() + 86400) * 1000).toISOString(),
      endAt: new Date((f.now() + 90000) * 1000).toISOString(),
    }),
    201,
  );
  expect((await f.call('/admin/categories', f.admin, undefined, undefined, 'GET')).status).toBe(
    200,
  );
  expect([403, 404]).toContain(
    (await f.request('/agreements/' + f.agreementId, 'GET', undefined, f.admin)).status,
  );
  expect((await f.request('/admin/categories', 'GET', undefined, f.buyer)).status).toBe(403);
});

it('ADMIN conserva sus incidentes personales sin asignación y no obtiene evidencia ajena por el rol', async () => {
  const f = await slice3Fixture();
  const own = await f.json<{ resource: { id: string } }>(
    await f.call('/incidents', f.admin, {
      target: { type: 'LISTING', id: f.listingId },
      reason: 'Incidencia personal del administrador.',
    }),
    201,
  );
  const detail = await f.json<{ allowedActions: string[] }>(
    await f.call('/incidents/' + own.resource.id, f.admin, undefined, undefined, 'GET'),
  );
  expect(detail.allowedActions).toContain('ATTACH_EVIDENCE');
  expect(detail.allowedActions).not.toContain('RESOLVE_INCIDENT');
  const other = await f.json<{ resource: { id: string } }>(
    await f.call('/incidents', f.buyer, {
      target: { type: 'LISTING', id: f.listingId },
      reason: 'Incidencia privada de otro participante.',
    }),
    201,
  );
  expect(
    (await f.call('/incidents/' + other.resource.id, f.admin, undefined, undefined, 'GET')).status,
  ).toBe(403);
});
