import { it, expect, vi } from 'vitest';
import api from '../../../../specs/003-tutorias-confianza-gestion/contracts/openapi.json';
import { slice3Fixture } from '../support/slice3-fixture';
import { upload, png } from '../support/fixture';
import * as dto from '@unimarket/contracts/slice3';
import type { S2MutationResult, S2Agreement } from '@unimarket/contracts/agreements';
const mutation = (r: Response, status = 200) =>
  r.json().then((v) => {
    expect(r.status, JSON.stringify(v)).toBe(status);
    return dto.MutationSchema.parse(v);
  });
it('US1-US8 real D1/R2: tutoring, bilateral reschedule, private incidents, notifications, moderation and real Excel', async () => {
  const f = await slice3Fixture(),
    db = f.bindings.DB;
  const fetchSpy = vi.spyOn(f.app, 'fetch');
  const j = async <T>(r: Response, status = 200): Promise<T> => {
    const v = await r.json();
    expect(r.status, JSON.stringify(v)).toBe(status);
    return v as T;
  };
  const image = await upload(f, f.seller);
  const created = await j<{ listing: { id: string } }>(
    await f.request(
      '/me/listings',
      'POST',
      {
        type: 'SERVICE',
        title: 'Tutoría académica de cálculo',
        description: 'Asesoría por curso con sesiones programadas.',
        categoryId: 'cat-tutorias',
        pricingMode: 'FIXED',
        priceCents: 1000,
        serviceKind: 'TUTORING',
        modality: 'BOTH',
        imageIds: [image],
      },
      f.seller,
    ),
    201,
  );
  const listing = created.listing.id;
  const school = await db.prepare('SELECT id FROM users_schools LIMIT 1').first<{ id: string }>();
  const start = f.now() + 86400,
    end = start + 3600,
    iso = (v: number) => new Date(v * 1000).toISOString();
  const av = await mutation(
    await f.call('/me/tutoring/availability', f.seller, {
      startAt: iso(start),
      endAt: iso(end + 86400),
    }),
    201,
  );
  const ownRange =
    '?from=' + encodeURIComponent(iso(f.now())) + '&to=' + encodeURIComponent(iso(end + 172800));
  dto.AvailabilityPageSchema.parse(
    await j(await f.request('/me/tutoring/availability' + ownRange, 'GET', undefined, f.seller)),
  );
  expect(
    (
      await f.call('/me/tutoring/availability', f.seller, {
        startAt: iso(start + 1),
        endAt: iso(end),
      })
    ).status,
  ).toBe(409);
  const offerInput = {
    expectedVersion: 0,
    course: 'Cálculo I',
    topic: 'Integrales',
    schoolId: school!.id,
    durationMinutes: 60,
    allowedModalities: ['ONLINE', 'IN_PERSON'],
  };
  const key = crypto.randomUUID();
  await mutation(await f.call('/me/tutoring/offers/' + listing, f.seller, offerInput, key, 'PUT'));
  expect(
    (
      await mutation(
        await f.call('/me/tutoring/offers/' + listing, f.seller, offerInput, key, 'PUT'),
      )
    ).replayed,
  ).toBe(true);
  dto.OfferSchema.parse(await j(await f.request('/tutoring/offers/' + listing)));
  dto.OffersPageSchema.parse(await j(await f.request('/tutoring/offers')));
  const accented = dto.OffersPageSchema.parse(
    await j(await f.request('/tutoring/offers?q=' + encodeURIComponent('Tutoría académica'))),
  );
  expect(accented.items.some((o) => o.listingId === listing)).toBe(true);
  dto.FreeAvailabilityListSchema.parse(
    await j(await f.request('/tutoring/tutors/' + f.seller.id + '/availability' + ownRange)),
  );
  const req = await j<S2MutationResult>(
    await f.call('/requests', f.buyer, {
      listingId: listing,
      tutoringSelection: {
        availabilityId: av.resource.id,
        startAt: iso(start),
        endAt: iso(end),
        modality: 'ONLINE',
      },
    }),
    201,
  );
  await j(
    await f.call('/requests/' + req.resource.id + '/decision', f.seller, {
      expectedVersion: 1,
      decision: 'CONTINUE',
    }),
  );
  const agreement = await j<S2MutationResult>(
    await f.call('/requests/' + req.resource.id + '/agreements', f.seller, {
      expectedRequestVersion: 2,
      amountCents: 1000,
      conditions: 'Tutoría sobre integrales, una hora.',
      dueAt: iso(end),
    }),
    201,
  );
  const getAgreement = async () =>
    j<S2Agreement>(
      await f.request('/agreements/' + agreement.resource.id, 'GET', undefined, f.buyer),
    );
  let a = await getAgreement();
  for (const who of [f.buyer, f.seller]) {
    await f.call('/agreements/' + a.id + '/acceptances', who, {
      expectedVersion: a.version,
      versionNumber: 1,
    });
    a = await getAgreement();
  }
  const reserve = await mutation(
    await f.call('/tutoring/reservations', f.buyer, {
      agreementId: a.id,
      expectedAgreementVersion: a.version,
    }),
    201,
  );
  await f.tutoring.run({
    operation: 'getOwnReservation',
    actor: await f.users.authenticate(f.buyer.cookie.split('=')[1]!),
    params: { reservationId: reserve.resource.id },
    body: {},
    query: {},
    key: '',
  });
  let r = dto.ReservationSchema.parse(
    await j(
      await f.request('/tutoring/reservations/' + reserve.resource.id, 'GET', undefined, f.buyer),
    ),
  );
  expect(r.status).toBe('PENDING_PAYMENT');
  expect(
    (await f.request('/tutoring/reservations/' + r.id, 'GET', undefined, f.outsider)).status,
  ).toBe(403);
  dto.ReservationsPageSchema.parse(
    await j(await f.request('/me/tutoring/reservations', 'GET', undefined, f.seller)),
  );
  const accessBody = {
    expectedVersion: 0,
    expectedReservationVersion: r.version,
    accessType: 'EXTERNAL_LINK',
    value: 'https://example.test/sesion-privada',
  };
  await mutation(
    await f.call(
      '/tutoring/reservations/' + r.id + '/session-access',
      f.seller,
      accessBody,
      undefined,
      'PUT',
    ),
  );
  expect(
    (
      await f.request(
        '/tutoring/reservations/' + r.id + '/session-access',
        'GET',
        undefined,
        f.seller,
      )
    ).status,
  ).toBe(403);
  // Seed a genuine private financial proof, then use ordinary payment endpoints.
  const details = await f.details();
  // S2 helper uploads against the product agreement, so upload against this accepted tutoring agreement explicitly.
  const form = new FormData();
  form.set('purpose', 'PAYMENT_PROOF');
  form.set('agreementId', a.id);
  form.set('file', new File([png], 'p.jfif', { type: 'image/png' }));
  const proof2 = await j<{ mediaId: string }>(await f.call('/payments/media', f.buyer, form), 201);
  await j(
    await f.call('/agreements/' + a.id + '/payment-reports', f.buyer, {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: 0,
      paymentDetailsId: details.resource.id,
      expectedDetailsVersion: 1,
      amountCents: 1000,
      paidAt: iso(f.now()),
      evidenceId: proof2.mediaId,
    }),
    201,
  );
  // Route name is read from existing S2 contract below if an error occurs.
  a = await getAgreement();
  expect(a.payment.status).toBe('REPORTED');
  await j(
    await f.call('/payments/' + a.payment.id + '/confirmation', f.seller, {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: 1,
    }),
  );
  r = dto.ReservationSchema.parse(
    await j(await f.request('/tutoring/reservations/' + r.id, 'GET', undefined, f.buyer)),
  );
  expect(r.status).toBe('CONFIRMED');
  dto.SessionAccessSchema.parse(
    await j(
      await f.request(
        '/tutoring/reservations/' + r.id + '/session-access',
        'GET',
        undefined,
        f.buyer,
      ),
    ),
  );
  expect(
    (
      await f.request(
        '/tutoring/reservations/' + r.id + '/session-access',
        'GET',
        undefined,
        f.admin,
      )
    ).status,
  ).toBe(403);
  await mutation(
    await f.call('/tutoring/reservations/' + r.id + '/confirmation', f.buyer, {
      expectedVersion: r.version,
    }),
  );
  const proposal = await mutation(
    await f.call('/tutoring/reservations/' + r.id + '/reschedules', f.seller, {
      expectedVersion: r.version,
      availabilityId: av.resource.id,
      startAt: iso(start + 3600),
      endAt: iso(end + 3600),
    }),
    201,
  );
  dto.ReschedulesListSchema.parse(
    await j(
      await f.request('/tutoring/reservations/' + r.id + '/reschedules', 'GET', undefined, f.buyer),
    ),
  );
  await mutation(
    await f.call(
      '/tutoring/reservations/' + r.id + '/reschedules/' + proposal.resource.id + '/decision',
      f.buyer,
      { expectedVersion: 1, expectedReservationVersion: r.version, decision: 'ACCEPT' },
    ),
  );
  const incident = await mutation(
    await f.call('/incidents', f.buyer, {
      target: { type: 'AGREEMENT', id: a.id },
      reason: 'Incidente de prueba documentado',
    }),
    201,
  );
  const ip = '/incidents/' + incident.resource.id;
  dto.IncidentsPageSchema.parse(
    await j(await f.request('/me/incidents', 'GET', undefined, f.seller)),
  );
  expect((await f.request(ip, 'GET', undefined, f.outsider)).status).toBe(403);
  const evidence = new FormData();
  evidence.set('expectedVersion', '1');
  evidence.set('file', new File([png], 'e.png', { type: 'image/png' }));
  const attached = await mutation(await f.call(ip + '/evidence', f.buyer, evidence), 201);
  dto.IncidentSchema.parse(await j(await f.request(ip, 'GET', undefined, f.seller)));
  const ep = ip + '/evidence/' + attached.resource.id;
  expect((await f.request(ep, 'GET', undefined, f.seller)).status).toBe(200);
  expect((await f.request(ep, 'GET', undefined, f.outsider)).status).toBe(403);
  expect((await f.request('/media/' + attached.resource.id)).status).toBe(404);
  expect(
    (await f.request('/admin/incidents/' + incident.resource.id, 'GET', undefined, f.admin)).status,
  ).toBe(403);
  dto.IncidentsPageSchema.parse(
    await j(await f.request('/admin/incidents', 'GET', undefined, f.admin)),
  );
  await mutation(
    await f.call('/admin/incidents/' + incident.resource.id + '/review', f.admin, {
      expectedVersion: 2,
      reason: 'Revisión justificada',
    }),
  );
  const ai = dto.AssignedAdminIncidentSchema.parse(
    await j(await f.request('/admin/incidents/' + incident.resource.id, 'GET', undefined, f.admin)),
  );
  expect(ai.version).toBe(3);
  expect((await f.request(ep, 'GET', undefined, f.admin)).status).toBe(200);
  await mutation(
    await f.call('/admin/incidents/' + incident.resource.id + '/assignments', f.admin, {
      expectedVersion: 3,
      adminId: f.admin.id,
      reason: 'Seguimiento',
    }),
    201,
  );
  await mutation(
    await f.call('/admin/incidents/' + incident.resource.id + '/resolutions', f.admin, {
      expectedVersion: 4,
      reason: 'Resolución documentada sin alterar el pago',
    }),
    201,
  );
  dto.ResolutionsListSchema.parse(
    await j(
      await f.request(
        '/admin/incidents/' + incident.resource.id + '/resolutions',
        'GET',
        undefined,
        f.admin,
      ),
    ),
  );
  // Reviews become eligible only after the ordinary paid delivery cycle completes.
  a = await getAgreement();
  await j(
    await f.call('/agreements/' + a.id + '/fulfillment', f.seller, { expectedVersion: a.version }),
  );
  a = await getAgreement();
  await j(
    await f.call('/agreements/' + a.id + '/receipt', f.buyer, { expectedVersion: a.version }),
  );
  a = await getAgreement();
  if (a.status !== 'COMPLETED') {
    await j(
      await f.call('/agreements/' + a.id + '/completion', f.buyer, { expectedVersion: a.version }),
    );
    a = await getAgreement();
  }
  expect(a.status).toBe('COMPLETED');
  expect(a.canReview).toBe(true);
  await mutation(
    await f.call('/agreements/' + a.id + '/reviews', f.buyer, {
      rating: 5,
      comment: 'Muy buena tutoría',
    }),
    201,
  );
  expect(
    (await f.call('/agreements/' + a.id + '/reviews', f.buyer, { rating: 4, comment: 'Duplicada' }))
      .status,
  ).toBe(409);
  expect((await getAgreement()).canReview).toBe(false);
  dto.ReviewPageSchema.parse(await j(await f.request('/users/' + f.seller.id + '/reviews')));
  // Revoke an assignment on a second unresolved case; revoked ADMIN loses details/evidence.
  const second = await mutation(
    await f.call('/incidents', f.buyer, {
      target: { type: 'AGREEMENT', id: a.id },
      reason: 'Seguimiento',
    }),
    201,
  );
  await mutation(
    await f.call('/admin/incidents/' + second.resource.id + '/assignments', f.admin, {
      expectedVersion: 1,
      adminId: f.admin.id,
      reason: 'Asignación',
    }),
    201,
  );
  await mutation(
    await f.call(
      '/admin/incidents/' + second.resource.id + '/assignments/' + f.admin.id,
      f.admin,
      { expectedVersion: 2, reason: 'Fin de asignación' },
      undefined,
      'DELETE',
    ),
  );
  expect(
    (await f.request('/admin/incidents/' + second.resource.id, 'GET', undefined, f.admin)).status,
  ).toBe(403);
  // Availability edit and logical deactivation operate on a separate unused block.
  const free = await mutation(
    await f.call('/me/tutoring/availability', f.seller, {
      startAt: iso(start + 172800),
      endAt: iso(end + 172800),
    }),
    201,
  );
  await mutation(
    await f.call(
      '/me/tutoring/availability/' + free.resource.id,
      f.seller,
      { expectedVersion: 1, startAt: iso(start + 172801), endAt: iso(end + 172801), active: true },
      undefined,
      'PATCH',
    ),
  );
  await mutation(
    await f.call(
      '/me/tutoring/availability/' + free.resource.id,
      f.seller,
      { expectedVersion: 2 },
      undefined,
      'DELETE',
    ),
  );
  const notices = dto.NotificationsPageSchema.parse(
    await j(await f.request('/me/notifications', 'GET', undefined, f.seller)),
  );
  expect(notices.items.length).toBeGreaterThan(0);
  dto.UnreadCountSchema.parse(
    await j(await f.request('/me/notifications/unread-count', 'GET', undefined, f.seller)),
  );
  await mutation(await f.call('/me/notifications/' + notices.items[0]!.id + '/read', f.seller));
  dto.ReadResultSchema.parse(
    await j(await f.call('/me/notifications/read-all', f.seller, { readBefore: iso(f.now()) })),
  );
  dto.AdminListingsPageSchema.parse(
    await j(await f.request('/admin/listings', 'GET', undefined, f.admin)),
  );
  dto.AdminUsersPageSchema.parse(
    await j(await f.request('/admin/users', 'GET', undefined, f.admin)),
  );
  const category = await mutation(
    await f.call('/admin/categories', f.admin, {
      name: 'Materiales académicos',
      listingType: 'PRODUCT',
      reason: 'Catálogo',
    }),
    201,
  );
  await mutation(
    await f.call(
      '/admin/categories/' + category.resource.id,
      f.admin,
      { expectedVersion: 1, name: 'Materiales académicos 2', active: true, reason: 'Corrección' },
      undefined,
      'PATCH',
    ),
  );
  await mutation(
    await f.call(
      '/admin/categories/' + category.resource.id,
      f.admin,
      { expectedVersion: 2, reason: 'Retirada' },
      undefined,
      'DELETE',
    ),
  );
  dto.CategoriesListSchema.parse(
    await j(await f.request('/admin/categories', 'GET', undefined, f.admin)),
  );
  const l = await db
    .prepare('SELECT version FROM catalog_listings WHERE id=?')
    .bind(listing)
    .first<{ version: number }>();
  await mutation(
    await f.call('/admin/listings/' + listing + '/moderation', f.admin, {
      expectedVersion: l!.version,
      action: 'RESTRICT',
      reason: 'Revisión',
    }),
  );
  await mutation(
    await f.call('/admin/users/' + f.outsider.id + '/moderation', f.admin, {
      expectedVersion: 1,
      action: 'RESTRICT',
      reason: 'Incumplimiento',
    }),
  );
  expect((await f.request('/me', 'GET', undefined, f.outsider)).status).toBeGreaterThanOrEqual(401);
  dto.AuditPageSchema.parse(
    await j(
      await f.request(
        '/admin/audit?from=' +
          encodeURIComponent(iso(f.now() - 86400)) +
          '&to=' +
          encodeURIComponent(iso(f.now() + 172800)),
        'GET',
        undefined,
        f.admin,
      ),
    ),
  );
  const dashboard = dto.DashboardSchema.parse(
    await j(
      await f.request(
        '/admin/dashboard?from=' +
          encodeURIComponent(iso(f.now() - 86400)) +
          '&to=' +
          encodeURIComponent(iso(f.now() + 172800)),
        'GET',
        undefined,
        f.admin,
      ),
    ),
  );
  for (const preview of dashboard.reports) {
    const xlsx = await f.request(
      '/admin/reports/' +
        preview.kind +
        '/export.xlsx?from=' +
        encodeURIComponent(iso(f.now() - 86400)) +
        '&to=' +
        encodeURIComponent(iso(f.now() + 172800)) +
        '&fingerprint=' +
        encodeURIComponent(preview.fingerprint),
      'GET',
      undefined,
      f.admin,
    );
    expect(xlsx.status).toBe(200);
    expect(new Uint8Array(await xlsx.arrayBuffer()).slice(0, 2)).toEqual(new Uint8Array([80, 75]));
  }
  const failed = await db
    .prepare(
      "SELECT id FROM notifications_email_tasks WHERE template='BUSINESS_NOTIFICATION' LIMIT 1",
    )
    .first<{ id: string }>();
  await db
    .prepare(
      "UPDATE notifications_email_tasks SET status='FAILED',last_error_code='DELIVERY_FAILED' WHERE id=?",
    )
    .bind(failed!.id)
    .run();
  await mutation(
    await f.call('/admin/mail/tasks/' + failed!.id + '/retry', f.admin, {
      reason: 'Reintento revisado',
    }),
  );
  await f.mail.flush();
  const tasks = dto.EmailTasksPageSchema.parse(
    await j(await f.request('/admin/mail/tasks', 'GET', undefined, f.admin)),
  );
  expect(tasks.items.some((t) => t.deliveryMode === 'TEST' && t.simulatedAt)).toBe(true);
  const succeeded = new Set<string>();
  for (let i = 0; i < fetchSpy.mock.calls.length; i++) {
    const req = fetchSpy.mock.calls[i]![0],
      outcome = fetchSpy.mock.results[i];
    if (outcome?.type !== 'return') continue;
    const response = await outcome.value;
    if (!response.ok) continue;
    const path = new URL(req.url).pathname.replace('/api/v1', '');
    for (const [pattern, methods] of Object.entries(api.paths)) {
      const regex = new RegExp(
        '^' + pattern.replace(/\{[^}]+\}/g, '[^/]+').replace('.xlsx', '\\.xlsx') + '$',
      );
      if (!regex.test(path)) continue;
      for (const [method, operation] of Object.entries(methods))
        if (method.toUpperCase() === req.method)
          succeeded.add((operation as { operationId: string }).operationId);
    }
  }
  const required = Object.values(api.paths).flatMap((methods) =>
    Object.entries(methods)
      .filter(([m]) => ['get', 'post', 'put', 'patch', 'delete'].includes(m))
      .map(([, o]) => (o as { operationId: string }).operationId),
  );
  expect(required.filter((id) => !succeeded.has(id))).toEqual([]);
  fetchSpy.mockRestore();
}, 60000);
