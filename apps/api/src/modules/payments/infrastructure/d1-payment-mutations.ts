import type { OperationCommand } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1PaymentMutations {
  constructor(private db: Database) {}
  async build(c: OperationCommand) {
    const d = c.data,
      s: D1PreparedStatement[] = [];
    const q = (query: string, ...v: (string | number | null)[]) => sql(this.db, query, ...v);
    const text = (k: string) => String(d[k] ?? '');
    const num = (k: string) => Number(d[k]);
    const claim = (mediaId: string, entity: string) =>
      q(
        "UPDATE media_objects SET state='CLAIMED',claimed_entity_id=?,claimed_at=? WHERE id=? AND state='STAGED'",
        entity,
        c.now,
        mediaId,
      );
    switch (c.action) {
      case 'DECIDE_REQUEST':
        if (d.directAgreementId)
          s.push(
            q(
              'INSERT INTO payments_records(id,agreement_id,receiver_id,created_at) VALUES(?,?,?,?)',
              text('paymentId'),
              text('directAgreementId'),
              text('sellerId'),
              c.now,
            ),
          );
        break;
      case 'CREATE_AGREEMENT':
        s.push(
          q(
            'INSERT INTO payments_records(id,agreement_id,receiver_id,created_at) VALUES(?,?,?,?)',
            text('paymentId'),
            c.id,
            text('sellerId'),
            c.now,
          ),
        );
        break;
      case 'CREATE_DETAILS':
        s.push(
          q(
            'INSERT INTO payments_details(id,owner_id,method,holder_name,destination_encrypted,key_version,qr_media_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
            c.id,
            c.actor.id,
            text('method'),
            text('holderName'),
            text('destinationEncrypted'),
            text('keyVersion'),
            d.qrMediaId as string | null,
            c.now,
            c.now,
          ),
        );
        break;
      case 'UPDATE_DETAILS':
        s.push(
          q(
            'UPDATE payments_details SET method=?,holder_name=?,destination_encrypted=?,key_version=?,qr_media_id=?,updated_at=?,lock_version=lock_version+1 WHERE id=?',
            text('method'),
            text('holderName'),
            text('destinationEncrypted'),
            text('keyVersion'),
            d.qrMediaId as string | null,
            c.now,
            c.id,
          ),
        );
        break;
      case 'DEACTIVATE_DETAILS':
        s.push(
          q(
            'UPDATE payments_details SET active=0,updated_at=?,lock_version=lock_version+1 WHERE id=?',
            c.now,
            c.id,
          ),
        );
        break;
      case 'REPORT_PAYMENT': {
        s.push(
          claim(text('evidenceId'), c.id + ':' + text('reportVersion')),
          q(
            'INSERT INTO payments_reports(payment_id,report_version,reporter_id,amount_cents,method,paid_at,reference,evidence_id,created_at,payment_details_id,details_version,details_snapshot_encrypted,snapshot_key_version,clarification) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            c.id,
            num('reportVersion'),
            c.actor.id,
            num('amountCents'),
            text('method'),
            num('paidAt'),
            (d.reference as string) ?? null,
            text('evidenceId'),
            c.now,
            text('paymentDetailsId'),
            num('expectedDetailsVersion'),
            text('snapshotEncrypted'),
            text('keyVersion'),
            (d.clarification as string) ?? null,
          ),
          q(
            "UPDATE payments_records SET status='REPORTED',lock_version=lock_version+1 WHERE id=?",
            c.id,
          ),
          q(
            'INSERT INTO payments_events(id,payment_id,event_type,actor_id,report_version,reason,created_at) VALUES(?,?,?,?,?,?,?)',
            c.operationId,
            c.id,
            d.isClarification ? 'CLARIFIED' : 'REPORTED',
            c.actor.id,
            num('reportVersion'),
            (d.clarification as string) ?? null,
            c.now,
          ),
        );
        break;
      }
      case 'CONFIRM_PAYMENT':
        s.push(
          q(
            "UPDATE payments_records SET status='RECEIVED',received_by=?,received_at=?,confirmed_report_version=?,lock_version=lock_version+1 WHERE id=?",
            c.actor.id,
            c.now,
            c.expectedReportVersion!,
            c.id,
          ),
          q(
            "INSERT INTO payments_events(id,payment_id,event_type,actor_id,report_version,created_at) VALUES(?,?,'RECEIVED',?,?,?)",
            c.operationId,
            c.id,
            c.actor.id,
            c.expectedReportVersion!,
            c.now,
          ),
        );
        break;
      case 'OBSERVE_PAYMENT':
        s.push(
          q(
            "UPDATE payments_records SET status='OBSERVED',lock_version=lock_version+1 WHERE id=?",
            c.id,
          ),
          q(
            "INSERT INTO payments_events(id,payment_id,event_type,actor_id,report_version,reason,created_at) VALUES(?,?,'OBSERVED',?,?,?,?)",
            c.operationId,
            c.id,
            c.actor.id,
            c.expectedReportVersion!,
            text('reason'),
            c.now,
          ),
        );
        break;
      case 'REPORT_REFUND':
        s.push(
          q(
            "INSERT INTO payments_refunds(id,payment_id,amount_cents,reason,status,evidence_id,reported_by,created_at,source_report_version,source_payment_status,cancelled_agreement_version) VALUES(?,?,?,?,'REPORTED',?,?,?,?,?,?)",
            c.id,
            c.paymentId!,
            num('amountCents'),
            text('reason'),
            text('evidenceId'),
            c.actor.id,
            c.now,
            num('sourceReportVersion'),
            text('sourcePaymentStatus'),
            c.expectedVersion!,
          ),
          claim(text('evidenceId'), c.id),
          q(
            "INSERT INTO payments_refund_events(id,refund_id,event_type,actor_id,created_at) VALUES(?,?,'REPORTED',?,?)",
            c.operationId,
            c.id,
            c.actor.id,
            c.now,
          ),
        );
        break;
      case 'CONFIRM_REFUND':
        s.push(
          q(
            "UPDATE payments_refunds SET status='CONFIRMED',confirmed_by=?,confirmed_at=?,lock_version=lock_version+1 WHERE id=?",
            c.actor.id,
            c.now,
            c.id,
          ),
          q(
            "INSERT INTO payments_refund_events(id,refund_id,event_type,actor_id,created_at) VALUES(?,?,'REFUNDED',?,?)",
            c.operationId,
            c.id,
            c.actor.id,
            c.now,
          ),
        );
        break;
      case 'UPLOAD_MEDIA':
        s.push(
          q(
            "INSERT INTO media_objects(id,owner_id,object_key,context,content_type,size_bytes,sha256,created_at,visibility) VALUES(?,?,?,'PAYMENT',?,?,?,?,'PRIVATE')",
            c.id,
            c.actor.id,
            text('objectKey'),
            text('mime'),
            num('size'),
            text('sha256'),
            c.now,
          ),
          q(
            'INSERT INTO payments_media_links(media_id,purpose,agreement_id,created_at) VALUES(?,?,?,?)',
            c.id,
            text('purpose'),
            c.agreementId ?? null,
            c.now,
          ),
        );
        break;
    }
    if (['CREATE_DETAILS', 'UPDATE_DETAILS'].includes(c.action) && d.qrMediaId) {
      s.push(
        claim(text('qrMediaId'), c.id),
        q(
          'UPDATE payments_media_links SET payment_details_id=? WHERE media_id=? AND payment_details_id IS NULL',
          c.id,
          text('qrMediaId'),
        ),
      );
    }
    return s;
  }
}
