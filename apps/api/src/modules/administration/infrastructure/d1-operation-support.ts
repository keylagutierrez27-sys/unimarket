import type { OperationCommand } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1OperationSupport {
  constructor(private db: Database) {}
  async build(c: OperationCommand) {
    return [
      ...(c.data.directAgreementId
        ? [
            sql(
              this.db,
              "INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,created_at) VALUES(?,?,'CREATE_DIRECT_PRODUCT_AGREEMENT','AGREEMENT',?,?)",
              String(c.data.directAgreementId),
              c.actor.id,
              String(c.data.directAgreementId),
              c.now,
            ),
          ]
        : []),
      sql(
        this.db,
        'INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)',
        c.operationId,
        c.actor.id,
        c.action,
        c.resourceType,
        c.id,
        c.now,
      ),
      sql(
        this.db,
        'INSERT INTO administration_idempotency_keys(actor_id,operation,request_key,request_hash,status_code,response_json,created_at) VALUES(?,?,?,?,?,?,?)',
        c.actor.id,
        c.action,
        c.key,
        c.hash,
        [
          'CREATE_REQUEST',
          'CREATE_AGREEMENT',
          'PROPOSE_VERSION',
          'CANCEL',
          'CREATE_DETAILS',
          'REPORT_PAYMENT',
          'REPORT_REFUND',
          'UPLOAD_MEDIA',
        ].includes(c.action)
          ? 201
          : 200,
        JSON.stringify({ resource: { type: c.resourceType, id: c.id } }),
        c.now,
      ),
    ];
  }
}
