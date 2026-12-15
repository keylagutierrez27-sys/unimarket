import type { OperationCommand } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1OperationEvents {
  constructor(
    private db: Database,
    private id: () => string,
  ) {}
  async build(c: OperationCommand) {
    const agreementId =
      (c.data.directAgreementId as string | undefined) ??
      c.agreementId ??
      (c.action === 'CREATE_AGREEMENT' ? c.id : null);
    const requestId = c.requestId ?? (c.action === 'CREATE_REQUEST' ? c.id : null);
    const aggregateId = agreementId ?? requestId ?? c.id;
    const aggregateType = agreementId ? 'AGREEMENT' : requestId ? 'REQUEST' : 'PAYMENT_DETAILS';
    const payload = JSON.stringify({
      actorId: c.actor.id,
      ...(typeof c.data.reason === 'string' ? { reason: c.data.reason } : {}),
      ...(c.targetVersion ? { versionNumber: c.targetVersion } : {}),
    });
    const statements = [
      sql(
        this.db,
        'INSERT INTO notifications_events(id,event_type,aggregate_type,aggregate_id,payload_json,created_at,published_at) VALUES(?,?,?,?,?,?,?)',
        c.operationId,
        c.action,
        aggregateType,
        aggregateId,
        payload,
        c.now,
        c.now,
      ),
    ];
    if (agreementId && c.action !== 'CREATE_AGREEMENT' && c.action !== 'UPLOAD_MEDIA') {
      statements.push(
        sql(
          this.db,
          'INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) SELECT ?,?,CASE WHEN buyer_id=? THEN seller_id ELSE buyer_id END,?,?,? FROM agreements_agreements WHERE id=?',
          this.id(),
          c.operationId,
          c.actor.id,
          c.action,
          '/acuerdos/' + agreementId,
          c.now,
          agreementId,
        ),
      );
    } else if (c.action === 'CREATE_REQUEST') {
      statements.push(
        sql(
          this.db,
          'INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) VALUES(?,?,?,?,?,?)',
          this.id(),
          c.operationId,
          String(c.data.sellerId),
          c.action,
          '/solicitudes/' + c.id,
          c.now,
        ),
      );
    } else if (c.action === 'DECIDE_REQUEST') {
      statements.push(
        sql(
          this.db,
          'INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) SELECT ?,?,buyer_id,?,?,? FROM agreements_requests WHERE id=?',
          this.id(),
          c.operationId,
          c.action,
          '/solicitudes/' + c.id,
          c.now,
          c.id,
        ),
      );
    } else if (c.action === 'CREATE_AGREEMENT') {
      statements.push(
        sql(
          this.db,
          'INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) VALUES(?,?,?,?,?,?)',
          this.id(),
          c.operationId,
          c.actor.id === c.data.buyerId ? String(c.data.sellerId) : String(c.data.buyerId),
          c.action,
          '/acuerdos/' + c.id,
          c.now,
        ),
      );
    }
    if (c.action === 'ACCEPT_VERSION')
      statements.push(
        sql(
          this.db,
          "INSERT INTO notifications_notifications(id,event_id,user_id,type,target_path,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=? AND a.status='ACCEPTED')",
          this.id(),
          c.operationId,
          c.actor.id,
          c.action,
          '/acuerdos/' + c.agreementId,
          c.now,
          c.agreementId!,
        ),
      );
    return statements;
  }
}
