import type { OperationCommand } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1AgreementMutations {
  constructor(private db: Database) {}
  async build(c: OperationCommand): Promise<D1PreparedStatement[]> {
    const d = c.data,
      s: D1PreparedStatement[] = [];
    const q = (query: string, ...v: (string | number | null)[]) => sql(this.db, query, ...v);
    const text = (k: string) => String(d[k] ?? '');
    const num = (k: string) => Number(d[k]);
    const product = (d.productTerms ?? null) as Record<string, unknown> | null;
    const selection = (d.tutoringSelection ?? null) as Record<string, unknown> | null;
    const terms = (d.tutoringTerms ?? null) as Record<string, unknown> | null;
    const term = (r: Record<string, unknown> | null, k: string) =>
      (r?.[k] as string | number | null) ?? null;
    switch (c.action) {
      case 'CREATE_REQUEST':
        s.push(
          q(
            'INSERT INTO agreements_requests(id,listing_id,buyer_id,seller_id,created_at,tutoring_availability_id,tutoring_starts_at,tutoring_ends_at,tutoring_modality,product_amount_cents,product_conditions,product_due_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
            c.id,
            text('listingId'),
            c.actor.id,
            text('sellerId'),
            c.now,
            term(selection, 'availabilityId'),
            term(selection, 'startsAt'),
            term(selection, 'endsAt'),
            term(selection, 'modality'),
            term(product, 'amountCents'),
            term(product, 'conditions'),
            term(product, 'dueAt'),
          ),
        );
        break;
      case 'DECIDE_REQUEST':
        s.push(
          q(
            'UPDATE agreements_requests SET status=?,resolved_at=?,lock_version=lock_version+1 WHERE id=?',
            text('decision') === 'CONTINUE' ? 'CONTINUE' : 'REJECTED',
            c.now,
            c.id,
          ),
        );
        if (d.directAgreementId) {
          const agreementId = text('directAgreementId');
          s.push(
            ...(await this.build({
              ...c,
              action: 'CREATE_AGREEMENT',
              id: agreementId,
              requestId: c.id,
            })),
          );
          s.push(
            q(
              'INSERT INTO agreements_acceptances(agreement_id,version,user_id,accepted_at) VALUES(?,1,?,?),(?,1,?,?)',
              agreementId,
              text('buyerId'),
              num('buyerAcceptedAt'),
              agreementId,
              c.actor.id,
              c.now,
            ),
          );
          s.push(q("UPDATE agreements_agreements SET status='ACCEPTED' WHERE id=?", agreementId));
        }
        break;
      case 'CREATE_AGREEMENT':
        s.push(
          q(
            'INSERT INTO agreements_agreements(id,request_id,listing_id,buyer_id,seller_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
            c.id,
            c.requestId!,
            text('listingId'),
            text('buyerId'),
            text('sellerId'),
            c.now,
            c.now,
          ),
          q(
            `INSERT INTO agreements_versions(agreement_id,version,amount_cents,conditions,due_at,created_by,created_at,tutoring_availability_id,tutoring_starts_at,tutoring_ends_at,tutoring_modality,tutoring_duration_minutes,tutoring_access_not_before) SELECT ?,1,?,?,?,?,?,COALESCE(?,r.tutoring_availability_id),COALESCE(?,r.tutoring_starts_at),COALESCE(?,r.tutoring_ends_at),COALESCE(?,r.tutoring_modality),COALESCE(?,(r.tutoring_ends_at-r.tutoring_starts_at)/60),? FROM agreements_requests r WHERE r.id=?`,
            c.id,
            num('amountCents'),
            text('conditions'),
            num('dueAt'),
            c.actor.id,
            c.now,
            term(terms, 'availabilityId'),
            term(terms, 'startsAt'),
            term(terms, 'endsAt'),
            term(terms, 'modality'),
            term(terms, 'durationMinutes'),
            term(terms, 'accessNotBefore'),
            c.requestId!,
          ),
          q('INSERT INTO agreements_deliveries(agreement_id) VALUES(?)', c.id),
        );
        break;
      case 'PROPOSE_VERSION':
        s.push(
          q(
            'INSERT INTO agreements_versions(agreement_id,version,amount_cents,conditions,due_at,created_by,created_at,tutoring_availability_id,tutoring_starts_at,tutoring_ends_at,tutoring_modality,tutoring_duration_minutes,tutoring_access_not_before) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            c.id,
            c.targetVersion!,
            num('amountCents'),
            text('conditions'),
            num('dueAt'),
            c.actor.id,
            c.now,
            term(terms, 'availabilityId'),
            term(terms, 'startsAt'),
            term(terms, 'endsAt'),
            term(terms, 'modality'),
            term(terms, 'durationMinutes'),
            term(terms, 'accessNotBefore'),
          ),
          q(
            'UPDATE agreements_agreements SET current_version=? WHERE id=?',
            c.targetVersion!,
            c.id,
          ),
        );
        break;
      case 'ACCEPT_VERSION':
        s.push(
          q(
            'INSERT INTO agreements_acceptances(agreement_id,version,user_id,accepted_at) VALUES(?,?,?,?)',
            c.id,
            c.targetVersion!,
            c.actor.id,
            c.now,
          ),
          q(
            "UPDATE agreements_agreements SET status='ACCEPTED' WHERE id=? AND (SELECT count(*) FROM agreements_acceptances x WHERE x.agreement_id=agreements_agreements.id AND x.version=agreements_agreements.current_version)=2",
            c.id,
          ),
        );
        break;
      case 'FULFILLMENT':
        s.push(
          q(
            'UPDATE agreements_deliveries SET fulfilled_by=?,fulfilled_at=? WHERE agreement_id=?',
            c.actor.id,
            c.now,
            c.id,
          ),
        );
        break;
      case 'RECEIPT':
        s.push(
          q(
            'UPDATE agreements_deliveries SET received_by=?,received_at=? WHERE agreement_id=?',
            c.actor.id,
            c.now,
            c.id,
          ),
        );
        break;
      case 'COMPLETE':
        s.push(q("UPDATE agreements_agreements SET status='COMPLETED' WHERE id=?", c.id));
        break;
      case 'CANCEL': {
        const unilateral = d.mode === 'UNILATERAL';
        s.push(
          q(
            'INSERT INTO agreements_cancellations(id,agreement_id,requested_by,reason,status,resolved_by,created_at,resolved_at,mode,agreement_version,agreement_lock_snapshot,payment_lock_snapshot,payment_status_snapshot,source_report_version,source_amount_cents) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
            c.id,
            c.agreementId!,
            c.actor.id,
            text('reason'),
            unilateral ? 'ACCEPTED' : 'REQUESTED',
            unilateral ? c.actor.id : null,
            c.now,
            unilateral ? c.now : null,
            text('mode'),
            num('agreementVersion'),
            c.expectedVersion! + 1,
            c.expectedPaymentVersion!,
            text('paymentStatus'),
            unilateral ? (d.sourceReportVersion as number | null) : null,
            unilateral ? (d.sourceAmountCents as number | null) : null,
          ),
        );
        if (unilateral)
          s.push(
            q("UPDATE agreements_agreements SET status='CANCELLED' WHERE id=?", c.agreementId!),
          );
        break;
      }
      case 'DECIDE_CANCELLATION': {
        const accept = d.decision === 'ACCEPT';
        s.push(
          q(
            'UPDATE agreements_cancellations SET status=?,resolved_by=?,resolved_at=?,lock_version=lock_version+1,payment_status_snapshot=?,source_report_version=?,source_amount_cents=? WHERE id=?',
            accept ? 'ACCEPTED' : 'REJECTED',
            c.actor.id,
            c.now,
            text('paymentStatus'),
            accept ? (d.sourceReportVersion as number | null) : null,
            accept ? (d.sourceAmountCents as number | null) : null,
            c.id,
          ),
        );
        if (accept)
          s.push(
            q("UPDATE agreements_agreements SET status='CANCELLED' WHERE id=?", c.agreementId!),
          );
        break;
      }
    }
    if (c.agreementId && c.action !== 'UPLOAD_MEDIA')
      s.push(
        q(
          'UPDATE agreements_agreements SET lock_version=lock_version+1,updated_at=? WHERE id=?',
          c.now,
          c.agreementId,
        ),
      );
    return s;
  }
}
