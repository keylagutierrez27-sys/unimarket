import { tutoringSearchText } from '../domain/rules';
import type { Input, Row } from '../../../platform/application/slice3-operation-ports';
import type { Actor } from '../../../platform/domain/actor';
import { sql, type Database } from '../../../platform/d1';
import { iso, page } from '../../../platform/infrastructure/d1-slice3-repository';
import { AppError } from '../../../platform/application/errors';
export class D1TutoringRepository {
  constructor(
    private db: Database,
    private now: () => number,
  ) {}
  async list(
    view: string,
    actor: Actor | null,
    p: Record<string, string>,
    q: Input,
  ): Promise<unknown> {
    const all = async (query: string, ...v: (string | number | null)[]) =>
      (await sql(this.db, query, ...v).all<Row>()).results;
    if (view === 'listTutoringOffers' || view === 'getTutoringOffer') {
      const rows = await all(
        `SELECT o.*,l.id AS public_listing_id,l.owner_id AS public_tutor_id,l.title,l.description,l.search_text,
          l.modality AS listing_modality,l.price_kind,l.price_cents,p.display_name AS tutor_name,
          COALESCE(o.school_id,p.school_id) AS public_school_id,s.name AS school_name
        FROM catalog_listings l
        JOIN catalog_categories c ON c.id=l.category_id
        JOIN users_accounts u ON u.id=l.owner_id
        JOIN users_profiles p ON p.user_id=l.owner_id
        LEFT JOIN tutoring_offers o ON o.listing_id=l.id AND o.tutor_id=l.owner_id
        LEFT JOIN users_schools s ON s.id=COALESCE(o.school_id,p.school_id)
        WHERE l.type='SERVICE' AND (l.service_kind='TUTORING' OR c.slug='tutorias')
          AND l.status='AVAILABLE' AND l.restricted=0 AND c.active=1
          AND u.enabled=1 AND u.verified_at IS NOT NULL
          AND (? IS NULL OR l.id=?)
          AND (? IS NULL OR COALESCE(o.school_id,p.school_id)=?)
        ORDER BY l.created_at DESC,l.id DESC`,
        p.listingId ?? null,
        p.listingId ?? null,
        (q.schoolId as string) ?? null,
        (q.schoolId as string) ?? null,
      );
      const search = typeof q.q === 'string' ? tutoringSearchText(q.q) : '',
        course = typeof q.course === 'string' ? tutoringSearchText(q.course) : '';
      // Public projection only: no fabricated duration, persistent offer or reservation on GET.
      // An explicit specialization always wins over catalog/profile display fallbacks.
      const offers = rows
        .filter((r) => {
          const announcedCourse = String(r.course || r.title);
          return (
            (!course || tutoringSearchText(announcedCourse).includes(course)) &&
            (!search ||
              tutoringSearchText(
                String(r.search_text) + ' ' + announcedCourse + ' ' + String(r.topic ?? ''),
              ).includes(search))
          );
        })
        .map((r) => ({
          listingId: r.public_listing_id,
          tutorId: r.public_tutor_id,
          tutorName: r.tutor_name,
          title: r.title,
          course: r.course || r.title,
          topic: r.topic || String(r.description).slice(0, 300),
          schoolId: r.public_school_id,
          durationMinutes: r.duration_minutes ?? null,
          allowedModalities: r.allowed_modalities_json
            ? JSON.parse(String(r.allowed_modalities_json))
            : r.listing_modality === 'BOTH'
              ? ['ONLINE', 'IN_PERSON']
              : [r.listing_modality],
          version: r.lock_version ?? 0,
          updatedAt: iso(r.updated_at),
          legacyIncomplete: !r.listing_id || !r.school_id || !r.allowed_modalities_json,
          pricingMode: r.price_kind,
          priceCents: r.price_cents,
          schoolName: r.school_name,
        }));
      if (view === 'getTutoringOffer') {
        if (!offers[0]) throw new AppError(404, 'NOT_FOUND', 'Oferta no encontrada');
        return offers[0];
      }
      return page(offers, q);
    }
    if (view === 'listOwnAvailability' || view === 'listPublicFreeAvailability') {
      const tutor = actor?.id ?? p.tutorId!;
      let rows = await all(
        'SELECT a.* FROM tutoring_availability a JOIN users_accounts u ON u.id=a.tutor_id WHERE a.tutor_id=? AND u.enabled=1 AND (?=1 OR a.active=1) AND a.ends_at>? AND a.starts_at<? ORDER BY a.starts_at',
        tutor,
        actor ? 1 : 0,
        Math.floor(new Date(String(q.from)).getTime() / 1000),
        Math.floor(new Date(String(q.to)).getTime() / 1000),
      );
      if (view === 'listOwnAvailability')
        return page(
          rows.map((r) => ({
            id: r.id,
            tutorId: r.tutor_id,
            startAt: iso(r.starts_at),
            endAt: iso(r.ends_at),
            active: !!r.active,
            version: r.lock_version,
          })),
          q,
        );
      const busy = await all(
        "SELECT starts_at,ends_at FROM tutoring_reservations WHERE tutor_id=? AND status='CONFIRMED'",
        tutor,
      );
      const items: unknown[] = [];
      for (const r of rows) {
        let segments = [[Number(r.starts_at), Number(r.ends_at)]];
        for (const b of busy) {
          segments = segments.flatMap(([s, e]) =>
            Number(b.starts_at) >= e! || Number(b.ends_at) <= s!
              ? [[s!, e!]]
              : [
                  [s!, Math.min(e!, Number(b.starts_at))],
                  [Math.max(s!, Number(b.ends_at)), e!],
                ].filter(([x, y]) => y! > x!),
          );
        }
        for (const [s, e] of segments)
          items.push({ availabilityId: r.id, startAt: iso(s), endAt: iso(e) });
      }
      return { items };
    }
    if (view === 'listOwnReservations' || view === 'getOwnReservation') {
      const rows = await all(
        `SELECT r.*,p.status AS payment_status,a.status AS agreement_status,sx.lock_version AS access_version,sx.not_before AS access_not_before,EXISTS(SELECT 1 FROM tutoring_reschedules rp WHERE rp.reservation_id=r.id AND rp.status='PROPOSED' AND rp.proposed_by<>?) AS pending_decision FROM tutoring_reservations r JOIN agreements_agreements a ON a.id=r.agreement_id LEFT JOIN payments_records p ON p.agreement_id=r.agreement_id LEFT JOIN tutoring_session_access sx ON sx.reservation_id=r.id WHERE (r.tutor_id=? OR r.student_id=?) AND (? IS NULL OR r.id=?) AND (? IS NULL OR r.status=?) AND (? IS NULL OR (?='tutor' AND r.tutor_id=?) OR (?='student' AND r.student_id=?)) ORDER BY r.starts_at DESC`,
        actor!.id,
        actor!.id,
        actor!.id,
        p.reservationId ?? null,
        p.reservationId ?? null,
        (q.status as string) ?? null,
        (q.status as string) ?? null,
        (q.role as string) ?? null,
        (q.role as string) ?? null,
        actor!.id,
        (q.role as string) ?? null,
        actor!.id,
      );
      const items = rows.map((r) => ({
        id: r.id,
        listingId: r.listing_id,
        agreementId: r.agreement_id,
        tutorId: r.tutor_id,
        studentId: r.student_id,
        status: r.status,
        version: r.version,
        startAt: iso(r.starts_at),
        endAt: iso(r.ends_at),
        modality: r.modality,
        agreementVersionNumber: r.agreement_version,
        rescheduleCount: r.reschedule_count,
        proposalDeadlineAt: iso(Number(r.starts_at) - 43200),
        paymentStatus:
          r.payment_status === 'RECEIVED' ? 'CONFIRMED' : (r.payment_status ?? 'UNREPORTED'),
        lastConfirmationCode: r.last_confirmation_code,
        lastConfirmationAttemptAt: iso(r.last_confirmation_attempt_at),
        legacyTermsUnavailable: r.agreement_version === null,
        allowedActions:
          r.agreement_status === 'ACCEPTED' && !['CANCELLED', 'REJECTED'].includes(String(r.status))
            ? [
                'CANCEL_VIA_AGREEMENT',
                ...(r.tutor_id === actor!.id && r.agreement_version !== null
                  ? ['SET_SESSION_ACCESS']
                  : []),
                ...(r.status === 'PENDING_PAYMENT' && r.payment_status === 'RECEIVED'
                  ? ['CONFIRM_RESERVATION']
                  : []),
                ...(r.status === 'CONFIRMED' && r.payment_status === 'RECEIVED'
                  ? [
                      ...(Number(r.reschedule_count) < 2 &&
                      Number(r.starts_at) - this.now() >= 43200
                        ? ['PROPOSE_RESCHEDULE']
                        : []),
                      ...(r.pending_decision ? ['DECIDE_RESCHEDULE'] : []),
                      ...(r.access_version &&
                      (r.access_not_before === null || Number(r.access_not_before) <= this.now())
                        ? ['GET_SESSION_ACCESS']
                        : []),
                    ]
                  : []),
              ]
            : [],
      }));
      if (view === 'getOwnReservation') {
        if (!items[0]) throw new AppError(404, 'NOT_FOUND', 'Reserva no encontrada');
        return items[0];
      }
      return page(items, q);
    }
    if (view === 'listReschedules') {
      const rows = await all(
        'SELECT * FROM tutoring_reschedules WHERE reservation_id=? ORDER BY created_at DESC',
        p.reservationId!,
      );
      return {
        items: rows.map((r) => ({
          id: r.id,
          reservationId: r.reservation_id,
          version: r.lock_version,
          reservationVersion: r.reservation_version,
          proposedBy: r.proposed_by,
          startAt: iso(r.starts_at),
          endAt: iso(r.ends_at),
          previousStartAt: iso(r.previous_starts_at),
          previousEndAt: iso(r.previous_ends_at),
          status: r.status,
          createdAt: iso(r.created_at),
          resolvedBy: r.resolved_by,
          resolvedAt: iso(r.resolved_at),
        })),
      };
    }
  }
}
