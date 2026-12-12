import type { S3Offer, S3Reservation, S3Incident, S3Dashboard } from '@unimarket/contracts/slice3';
import { mockApi, response, page, authenticated, user, listingId } from './support';
import { agreement } from './operations-support';
export const offer: S3Offer = {
  listingId,
  tutorId: user.id,
  title: 'Tutoría de cálculo',
  course: 'Cálculo',
  topic: 'Integrales',
  schoolId: 'esc-ing-civil',
  schoolName: 'Ingeniería Civil',
  durationMinutes: 60,
  allowedModalities: ['ONLINE'],
  version: 1,
  updatedAt: null,
  legacyIncomplete: false,
  pricingMode: 'FIXED',
  priceCents: 1000,
};
export const reservation: S3Reservation = {
  id: '90000000-0000-4000-8000-000000000001',
  listingId,
  agreementId: agreement.id,
  tutorId: user.id,
  studentId: agreement.sellerId,
  status: 'CONFIRMED',
  version: 2,
  startAt: '2099-01-01T15:00:00Z',
  endAt: '2099-01-01T16:00:00Z',
  modality: 'ONLINE',
  agreementVersionNumber: 1,
  rescheduleCount: 0,
  proposalDeadlineAt: '2099-01-01T03:00:00Z',
  paymentStatus: 'CONFIRMED',
  lastConfirmationCode: 'CONFIRMED',
  lastConfirmationAttemptAt: null,
  legacyTermsUnavailable: false,
  allowedActions: ['PROPOSE_RESCHEDULE', 'GET_SESSION_ACCESS', 'SET_SESSION_ACCESS'],
};
export const incident: S3Incident = {
  id: '91000000-0000-4000-8000-000000000001',
  target: { type: 'AGREEMENT', id: agreement.id },
  status: 'OPEN',
  version: 1,
  createdAt: '2026-12-11T10:00:00Z',
  updatedAt: null,
  accessScope: 'AGREEMENT_PARTIES',
  reporterId: user.id,
  reason: 'Incidente documentado',
  resolvedAt: null,
  evidence: [],
  resolutions: [],
  allowedActions: ['ATTACH_EVIDENCE', 'READ_EVIDENCE'],
};
export const dashboard: S3Dashboard = {
  asOf: '2026-12-11T12:00:00Z',
  facultyAttribution: 'CURRENT',
  metrics: [{ name: 'payments.confirmed', count: 1, amountCents: 1000, state: 'CONFIRMED' }],
  reports: [{ kind: 'payments', fingerprint: 'fresh', rowCount: 20, exportable: true }],
  notes: ['Medidas no aditivas.'],
};
export function slice3Api(
  handler?: (p: string, o: RequestInit) => Response | Promise<Response> | undefined,
  admin = false,
) {
  return mockApi(
    (p, o) => {
      const result = handler?.(p, o);
      if (result) return result;
      if (p === '/admin/categories')
        return response({
          items: [
            {
              id: 'cat-libros',
              slug: 'libros',
              name: 'Libros',
              listingType: 'PRODUCT',
              active: true,
              version: 1,
            },
          ],
        });
      if (p === '/me/notifications/unread-count') return response({ count: 0 });
      if (p.startsWith('/me/notifications?')) return response(page([]));
      if (p.startsWith('/users/') && p.includes('/reviews'))
        return response({ ...page([]), reputation: { average: null, count: 0 } });
      if (p === '/agreements/' + agreement.id)
        return response({ ...agreement, status: 'ACCEPTED', allowedActions: [] });
      if (p === '/tutoring/reservations/' + reservation.id) return response(reservation);
      if (p.endsWith('/reschedules')) return response({ items: [] });
      if (p.startsWith('/tutoring/tutors/'))
        return response({
          items: [
            {
              availabilityId: 'slot',
              startAt: '2099-01-02T15:00:00Z',
              endAt: '2099-01-02T17:00:00Z',
            },
          ],
        });
      if (p.startsWith('/me/tutoring/availability?')) return response(page([]));
      if (p.startsWith('/tutoring/offers?')) return response(page([offer]));
      if (p.startsWith('/tutoring/offers/')) return response(offer);
      if (p.startsWith('/admin/dashboard?')) return response(dashboard);
      if (p.startsWith('/admin/users'))
        return response(
          page([
            {
              id: user.id,
              displayName: user.displayName,
              role: admin ? 'ADMIN' : 'STUDENT',
              enabled: true,
              emailVerified: true,
              authVersion: 1,
              version: 1,
            },
          ]),
        );
      if (p === '/incidents/' + incident.id) return response(incident);
      if (p.startsWith('/me/incidents?')) return response(page([incident]));
      return undefined;
    },
    admin ? { ...authenticated, user: { ...user, role: 'ADMIN' } } : authenticated,
  );
}
