import type { S3Command } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
import type { OperationCommand } from '../../../platform/application/operation-ports';
export class D1TutoringMutations {
  constructor(
    private db: Database,
    private keyVersion: string,
  ) {}
  async build(c: S3Command) {
    const d = c.data,
      query = (s: string, ...v: (string | number | null)[]) => sql(this.db, s, ...v),
      str = (k: string) => String(d[k] ?? ''),
      num = (k: string) => Number(d[k]);
    const rows: D1PreparedStatement[] = [];
    switch (c.operation) {
      case 'upsertTutoringOffer':
        rows.push(
          query(
            `INSERT INTO tutoring_offers(listing_id,tutor_id,course,topic,duration_minutes,school_id,allowed_modalities_json,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(listing_id) DO UPDATE SET course=excluded.course,topic=excluded.topic,duration_minutes=excluded.duration_minutes,school_id=excluded.school_id,allowed_modalities_json=excluded.allowed_modalities_json,updated_at=excluded.updated_at,lock_version=tutoring_offers.lock_version+1`,
            c.id,
            c.actor.id,
            str('course'),
            str('topic'),
            num('durationMinutes'),
            str('schoolId'),
            JSON.stringify(d.allowedModalities),
            c.now,
          ),
        );
        break;
      case 'createAvailability':
        rows.push(
          query(
            'INSERT INTO tutoring_availability(id,tutor_id,starts_at,ends_at,updated_at) VALUES(?,?,?,?,?)',
            c.id,
            c.actor.id,
            num('startsAt'),
            num('endsAt'),
            c.now,
          ),
        );
        break;
      case 'updateAvailability':
        rows.push(
          query(
            'UPDATE tutoring_availability SET starts_at=?,ends_at=?,active=?,lock_version=lock_version+1,updated_at=? WHERE id=?',
            num('startsAt'),
            num('endsAt'),
            d.active ? 1 : 0,
            c.now,
            c.id,
          ),
        );
        break;
      case 'deactivateAvailability':
        rows.push(
          query(
            'UPDATE tutoring_availability SET active=0,lock_version=lock_version+1,updated_at=? WHERE id=?',
            c.now,
            c.id,
          ),
        );
        break;
      case 'createAcceptedAgreementReservation':
        rows.push(
          query(
            `INSERT INTO tutoring_reservations(id,listing_id,agreement_id,tutor_id,student_id,starts_at,ends_at,modality,status,created_at,availability_id,agreement_version,duration_minutes,reschedule_count,updated_at) SELECT ?,a.listing_id,a.id,a.seller_id,a.buyer_id,v.tutoring_starts_at,v.tutoring_ends_at,v.tutoring_modality,'PENDING_PAYMENT',?,v.tutoring_availability_id,v.version,v.tutoring_duration_minutes,0,? FROM agreements_agreements a JOIN agreements_versions v ON v.agreement_id=a.id AND v.version=a.current_version WHERE a.id=?`,
            c.id,
            c.now,
            c.now,
            str('agreementId'),
          ),
        );
        rows.push(...this.confirmation(str('agreementId'), c.now));
        break;
      case 'confirmPaidReservation':
        rows.push(...this.confirmationById(c.id, c.now));
        break;
      case 'setSessionAccess':
        rows.push(
          query(
            `INSERT INTO tutoring_session_access(reservation_id,access_encrypted,key_version,updated_by,updated_at,not_before) SELECT r.id,?,?,?,?,v.tutoring_access_not_before FROM tutoring_reservations r JOIN agreements_versions v ON v.agreement_id=r.agreement_id AND v.version=r.agreement_version WHERE r.id=? ON CONFLICT(reservation_id) DO UPDATE SET access_encrypted=excluded.access_encrypted,key_version=excluded.key_version,updated_by=excluded.updated_by,updated_at=excluded.updated_at,not_before=excluded.not_before,lock_version=tutoring_session_access.lock_version+1`,
            str('encrypted'),
            this.keyVersion,
            c.actor.id,
            c.now,
            c.id,
          ),
        );
        break;
      case 'proposeReschedule':
        rows.push(
          query(
            `INSERT INTO tutoring_reschedules(id,reservation_id,proposed_by,starts_at,ends_at,created_at,reservation_version,previous_starts_at,previous_ends_at,availability_id) SELECT ?,id,?,?,?,?,version,starts_at,ends_at,? FROM tutoring_reservations WHERE id=?`,
            c.id,
            c.actor.id,
            num('startsAt'),
            num('endsAt'),
            c.now,
            str('availabilityId'),
            str('reservationId'),
          ),
        );
        break;
      case 'decideReschedule': {
        if (d.decision === 'ACCEPT')
          rows.push(
            query(
              `UPDATE tutoring_reservations SET starts_at=(SELECT starts_at FROM tutoring_reschedules WHERE id=?),ends_at=(SELECT ends_at FROM tutoring_reschedules WHERE id=?),availability_id=(SELECT availability_id FROM tutoring_reschedules WHERE id=?),reschedule_count=reschedule_count+1,version=version+1,updated_at=? WHERE id=?`,
              c.id,
              c.id,
              c.id,
              c.now,
              str('reservationId'),
            ),
          );
        rows.push(
          query(
            'UPDATE tutoring_reschedules SET status=?,resolved_by=?,resolved_at=?,lock_version=lock_version+1 WHERE id=?',
            d.decision === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED',
            c.actor.id,
            c.now,
            c.id,
          ),
        );
        break;
      }
    }
    return rows;
  }
  private confirmationById(id: string, now: number) {
    return this.confirmation(null, now, id);
  }
  confirmation(agreementId: string | null, now: number, id: string | null = null) {
    // Conditional predicate is the final scheduling decision. Expected business conflicts never abort a recorded payment.
    return [
      sql(
        this.db,
        `UPDATE tutoring_reservations AS r SET last_confirmation_attempt_at=?,last_confirmation_code=CASE WHEN r.status IN ('CANCELLED','REJECTED') THEN 'RESERVATION_TERMINAL' WHEN NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=r.agreement_id AND a.status='ACCEPTED') THEN 'AGREEMENT_NOT_ACCEPTED' WHEN NOT EXISTS(SELECT 1 FROM tutoring_availability av WHERE av.id=r.availability_id AND av.active=1 AND av.starts_at<=r.starts_at AND av.ends_at>=r.ends_at) THEN 'AVAILABILITY_CHANGED' WHEN EXISTS(SELECT 1 FROM tutoring_reservations busy WHERE busy.id<>r.id AND busy.tutor_id=r.tutor_id AND busy.status='CONFIRMED' AND busy.starts_at<r.ends_at AND r.starts_at<busy.ends_at) THEN 'SCHEDULE_CONFLICT' ELSE 'CONFIRMED' END WHERE ((? IS NOT NULL AND r.agreement_id=?) OR (? IS NOT NULL AND r.id=?)) AND EXISTS(SELECT 1 FROM payments_records p WHERE p.agreement_id=r.agreement_id AND p.status='RECEIVED')`,
        now,
        agreementId,
        agreementId,
        id,
        id,
      ),
      sql(
        this.db,
        `UPDATE tutoring_reservations AS r SET status='CONFIRMED',version=version+1,updated_at=? WHERE ((? IS NOT NULL AND r.agreement_id=?) OR (? IS NOT NULL AND r.id=?)) AND r.last_confirmation_code='CONFIRMED' AND r.status='PENDING_PAYMENT' AND r.starts_at>? AND r.agreement_version=(SELECT current_version FROM agreements_agreements WHERE id=r.agreement_id) AND EXISTS(SELECT 1 FROM payments_records p WHERE p.agreement_id=r.agreement_id AND p.status='RECEIVED')`,
        now,
        agreementId,
        agreementId,
        id,
        id,
        now,
      ),
    ];
  }
}
export class D1TutoringPaymentCoordination {
  constructor(
    private db: Database,
    private tutoring: D1TutoringMutations,
  ) {}
  async build(c: OperationCommand) {
    if (c.action === 'CONFIRM_PAYMENT')
      return this.tutoring.confirmation(c.agreementId ?? String(c.data.agreementId ?? ''), c.now);
    if (
      (c.action === 'CANCEL' && c.data.mode === 'UNILATERAL') ||
      (c.action === 'DECIDE_CANCELLATION' && c.data.decision === 'ACCEPT')
    )
      return [
        sql(
          this.db,
          "UPDATE tutoring_reservations SET status='CANCELLED',version=version+1,updated_at=? WHERE agreement_id=? AND status NOT IN ('CANCELLED','REJECTED')",
          c.now,
          c.agreementId!,
        ),
      ];
    return [];
  }
}
