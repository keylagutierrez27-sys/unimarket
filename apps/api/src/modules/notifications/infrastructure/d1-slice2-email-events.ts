import type { OperationCommand } from '../../../platform/application/operation-ports';
import type { S3Security, Row } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1Slice2EmailEvents {
  constructor(
    private db: Database,
    private security: S3Security,
    private mode: 'TEST' | 'RESEND' | 'BREVO',
    private keyVersion: string,
    private appOrigin?: string,
  ) {}
  async build(c: OperationCommand) {
    if (
      ['UPLOAD_MEDIA', 'CREATE_DETAILS', 'UPDATE_DETAILS', 'DEACTIVATE_DETAILS'].includes(c.action)
    )
      return [];
    let recipient: string | undefined, path: string;
    const agreementId = c.agreementId ?? (c.action === 'CREATE_AGREEMENT' ? c.id : undefined);
    if (agreementId) {
      const a = await sql(
        this.db,
        'SELECT buyer_id,seller_id FROM agreements_agreements WHERE id=?',
        agreementId,
      ).first<Row>();
      recipient =
        c.action === 'CREATE_AGREEMENT'
          ? String(c.data.buyerId === c.actor.id ? c.data.sellerId : c.data.buyerId)
          : a
            ? String(a.buyer_id === c.actor.id ? a.seller_id : a.buyer_id)
            : undefined;
      path = '/acuerdos/' + agreementId;
    } else if (c.action === 'CREATE_REQUEST') {
      recipient = String(c.data.sellerId);
      path = '/solicitudes/' + c.id;
    } else if (c.action === 'DECIDE_REQUEST') {
      const r = await sql(
        this.db,
        'SELECT buyer_id FROM agreements_requests WHERE id=?',
        c.id,
      ).first<Row>();
      recipient = String(r?.buyer_id ?? '');
      path = c.data.directAgreementId
        ? '/acuerdos/' + c.data.directAgreementId
        : '/solicitudes/' + c.id;
    } else return [];
    if (!recipient) return [];
    const recipients = [recipient];
    if (c.action === 'ACCEPT_VERSION' && agreementId) {
      const count = await sql(
        this.db,
        'SELECT count(*) AS count FROM agreements_acceptances WHERE agreement_id=? AND version=?',
        agreementId,
        c.targetVersion!,
      ).first<{ count: number }>();
      if (count?.count === 1) recipients.push(c.actor.id);
    }
    const rows: D1PreparedStatement[] = [];
    for (const target of recipients) {
      const user = await sql(this.db, 'SELECT email FROM users_accounts WHERE id=?', target).first<{
        email: string;
      }>();
      if (!user) continue;
      const encrypted = await this.security.encrypt(
        JSON.stringify({
          kind: 'BUSINESS_NOTIFICATION',
          to: user.email,
          eventType: c.action,
          targetPath: path,
          ...(this.appOrigin ? { url: this.appOrigin + path } : {}),
        }),
      );
      rows.push(
        sql(
          this.db,
          "INSERT INTO notifications_email_tasks(id,event_id,user_id,template,encrypted_payload,key_version,next_attempt_at,created_at,delivery_mode) VALUES(?,?,?,'BUSINESS_NOTIFICATION',?,?,?,?,?)",
          this.security.id(),
          c.operationId,
          target,
          encrypted,
          this.keyVersion,
          c.now,
          c.now,
          this.mode,
        ),
      );
    }
    return rows;
  }
}
