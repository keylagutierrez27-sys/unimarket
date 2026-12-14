import type { S3Command, S3Security } from '../../../platform/application/slice3-operation-ports';
import type { BusinessEvent } from '../application/public-contracts';
import { sql, type Database } from '../../../platform/d1';
export class D1BusinessEvents {
  constructor(
    private db: Database,
    private security: S3Security,
    private mode: 'TEST' | 'RESEND' | 'BREVO',
    private keyVersion: string,
    private appOrigin?: string,
  ) {}
  async event(e: BusinessEvent) {
    const rows = [
      sql(
        this.db,
        'INSERT INTO notifications_events(id,event_type,aggregate_type,aggregate_id,payload_json,created_at,published_at) VALUES(?,?,?,?,?,?,?)',
        e.id,
        e.type,
        e.aggregateType,
        e.aggregateId,
        JSON.stringify({ actorId: e.actorId }),
        e.now,
        e.now,
      ),
    ];
    for (const recipient of [...new Set(e.recipients)]) {
      const user = await sql(
        this.db,
        'SELECT email,role FROM users_accounts WHERE id=?',
        recipient,
      ).first<{ email: string; role: string }>();
      if (!user) continue;
      const targetPath =
        e.aggregateType === 'INCIDENT' || e.aggregateType === 'ASSIGNMENT'
          ? (user.role === 'ADMIN' ? '/administracion/incidentes/' : '/incidentes/') + e.aggregateId
          : e.targetPath;
      const payload = await this.security.encrypt(
        JSON.stringify({
          kind: 'BUSINESS_NOTIFICATION',
          to: user.email,
          eventType: e.type,
          targetPath,
          ...(this.appOrigin ? { url: this.appOrigin + targetPath } : {}),
        }),
      );
      rows.push(
        sql(
          this.db,
          'INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) VALUES(?,?,?,?,?,?)',
          this.security.id(),
          e.id,
          recipient,
          e.type,
          targetPath,
          e.now,
        ),
        sql(
          this.db,
          "INSERT INTO notifications_email_tasks(id,event_id,user_id,template,encrypted_payload,key_version,next_attempt_at,created_at,delivery_mode) VALUES(?,?,?,'BUSINESS_NOTIFICATION',?,?,?,?,?)",
          this.security.id(),
          e.id,
          recipient,
          payload,
          this.keyVersion,
          e.now,
          e.now,
          this.mode,
        ),
      );
    }
    return rows;
  }
  async build(c: S3Command) {
    if (c.operation === 'readOwnNotification')
      return [
        sql(
          this.db,
          'UPDATE notifications_notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?',
          c.now,
          c.id,
          c.actor.id,
        ),
      ];
    if (c.operation === 'readAllOwnNotifications')
      return [
        sql(
          this.db,
          'UPDATE notifications_notifications SET read_at=? WHERE user_id=? AND read_at IS NULL AND created_at<=?',
          c.now,
          c.actor.id,
          Number(c.data.cutoff),
        ),
      ];
    if (!c.recipients.length || c.operation === 'attachPrivateIncidentEvidence') return [];
    const names: Record<string, string> = {
      createAcceptedAgreementReservation: 'RESERVATION_CREATED',
      confirmPaidReservation: 'RESERVATION_CONFIRMATION_RESULT',
      proposeReschedule: 'RESCHEDULE_PROPOSED',
      decideReschedule: 'RESCHEDULE_DECIDED',
      setSessionAccess: 'SESSION_ACCESS_UPDATED',
      submitCompletedAgreementReview: 'REVIEW_CREATED',
      createIncident: 'INCIDENT_CREATED',
      assignIncidentReviewer: 'INCIDENT_ASSIGNED',
      revokeIncidentReviewer: 'INCIDENT_ASSIGNMENT_REVOKED',
      startIncidentReview: 'REVIEW_STARTED',
      resolveIncident: 'INCIDENT_RESOLVED',
      moderateListing:
        c.data.action === 'RESTRICT' ? 'LISTING_RESTRICTED' : 'LISTING_REHABILITATED',
      moderateStudentAccount:
        c.data.action === 'RESTRICT' ? 'USER_RESTRICTED' : 'USER_REHABILITATED',
    };
    const path =
      c.resourceType === 'RESERVATION' || c.resourceType === 'SESSION_ACCESS'
        ? '/tutorias/reservas/' + c.id
        : c.resourceType === 'RESCHEDULE'
          ? '/tutorias/reservas/' + String(c.data.reservationId)
          : c.resourceType === 'REVIEW'
            ? '/oferentes/' + String(c.data.subject)
            : c.targetPath;
    return this.event({
      id: c.operationId,
      type: names[c.operation] ?? c.operation,
      aggregateType: c.resourceType,
      aggregateId: c.id,
      actorId: c.actor.id,
      recipients: c.recipients,
      targetPath: path,
      now: c.now,
    });
  }
}
