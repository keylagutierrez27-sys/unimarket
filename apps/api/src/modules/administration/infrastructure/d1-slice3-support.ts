import type { S3Command } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1Slice3Support {
  constructor(private db: Database) {}
  async build(c: S3Command) {
    const d = c.data,
      q = (s: string, ...v: (string | number | null)[]) => sql(this.db, s, ...v),
      s = (k: string) => String(d[k] ?? '');
    const rows: D1PreparedStatement[] = [];
    switch (c.operation) {
      case 'moderateListing':
        rows.push(
          q(
            'INSERT INTO administration_moderation_actions(id,admin_id,listing_id,action,reason,created_at,operation_id) VALUES(?,?,?,?,?,?,?)',
            c.operationId,
            c.actor.id,
            c.id,
            s('action'),
            s('reason'),
            c.now,
            c.operationId,
          ),
        );
        break;
      case 'moderateStudentAccount':
        rows.push(
          q(
            'INSERT INTO administration_moderation_actions(id,admin_id,user_id,action,reason,created_at,operation_id) VALUES(?,?,?,?,?,?,?)',
            c.operationId,
            c.actor.id,
            c.id,
            s('action'),
            s('reason'),
            c.now,
            c.operationId,
          ),
        );
        break;
      case 'retryFailedEmailTask':
        rows.push(
          q(
            "UPDATE notifications_email_tasks SET status='PENDING',next_attempt_at=?,lease_until=NULL,lease_token=NULL,last_error_code=NULL,first_attempt_at=CASE WHEN ?=1 THEN NULL ELSE first_attempt_at END WHERE id=? AND attempts=? AND status=?",
            c.now,
            d.acknowledgeDuplicateRisk ? 1 : 0,
            c.id,
            Number(d.attempts),
            s('status'),
          ),
        );
        break;
    }
    if (!['readOwnNotification', 'readAllOwnNotifications'].includes(c.operation))
      rows.push(
        q(
          'INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,metadata_json,created_at) VALUES(?,?,?,?,?,?,?)',
          c.operationId,
          c.actor.id,
          'S3.' + c.operation,
          c.resourceType,
          c.id,
          JSON.stringify({
            ...(d.reason && !['createIncident', 'resolveIncident'].includes(c.operation)
              ? { reason: s('reason') }
              : {}),
            result: 'SUCCESS',
            ...(d.acknowledgeDuplicateRisk ? { acknowledgeDuplicateRisk: true } : {}),
          }),
          c.now,
        ),
      );
    return rows;
  }
}
