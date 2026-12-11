import type { OperationCommand } from '../../../platform/application/operation-ports';
import type { S3Security } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
import type { D1BusinessEvents } from './d1-business-events';
export class D1TutoringOperationEvents {
  constructor(
    private db: Database,
    private events: D1BusinessEvents,
    private security: S3Security,
  ) {}
  async build(c: OperationCommand) {
    const cancelling =
      (c.action === 'CANCEL' && c.data.mode === 'UNILATERAL') ||
      (c.action === 'DECIDE_CANCELLATION' && c.data.decision === 'ACCEPT');
    if (c.action !== 'CONFIRM_PAYMENT' && !cancelling) return [];
    const reservation = await sql(
      this.db,
      'SELECT id,tutor_id,student_id FROM tutoring_reservations WHERE agreement_id=?',
      c.agreementId!,
    ).first<{ id: string; tutor_id: string; student_id: string }>();
    if (!reservation) return [];
    const id = this.security.id(),
      type = cancelling ? 'RESERVATION_CANCELLED' : 'RESERVATION_CONFIRMATION_RESULT';
    const rows = await this.events.event({
      id,
      type,
      aggregateType: 'RESERVATION',
      aggregateId: reservation.id,
      actorId: c.actor.id,
      recipients: [reservation.tutor_id, reservation.student_id],
      targetPath: '/tutorias/reservas/' + reservation.id,
      now: c.now,
    });
    if (!cancelling) {
      rows[0] = sql(
        this.db,
        `INSERT INTO notifications_events(id,event_type,aggregate_type,aggregate_id,payload_json,created_at,published_at) SELECT ?,CASE WHEN status='CONFIRMED' THEN 'RESERVATION_CONFIRMED' ELSE 'RESERVATION_CONFLICT' END,'RESERVATION',id,json_object('actorId',?,'confirmationCode',last_confirmation_code),?,? FROM tutoring_reservations WHERE id=?`,
        id,
        c.actor.id,
        c.now,
        c.now,
        reservation.id,
      );
      rows.push(
        sql(
          this.db,
          'UPDATE notifications_notifications SET type=(SELECT event_type FROM notifications_events WHERE id=?) WHERE event_id=?',
          id,
          id,
        ),
      );
    }
    return rows;
  }
}
