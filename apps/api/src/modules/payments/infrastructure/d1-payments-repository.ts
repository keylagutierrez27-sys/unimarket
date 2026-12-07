import type {
  PaymentsRepository,
  PaymentRecord,
  DetailsRecord,
  RefundRecord,
  FinancialMediaRecord,
  SensitiveCipher,
} from '../application/public-contracts';
import { sql, type Database } from '../../../platform/d1';
import { paymentStatus } from '../domain/payment';
const paySelect = `SELECT p.id,p.agreement_id agreementId,p.receiver_id receiverId,p.status,p.lock_version version,p.confirmed_report_version confirmedReportVersion,coalesce((SELECT max(r.report_version) FROM payments_reports r WHERE r.payment_id=p.id),0) currentReportVersion,(SELECT amount_cents FROM payments_reports r WHERE r.payment_id=p.id ORDER BY report_version DESC LIMIT 1) reportedAmountCents,(SELECT amount_cents FROM payments_reports r WHERE r.payment_id=p.id AND r.report_version=p.confirmed_report_version) confirmedAmountCents FROM payments_records p`;
const detailsSelect =
  'SELECT id,owner_id ownerId,method,holder_name holderName,destination_encrypted destination,qr_media_id qrMediaId,active,lock_version version,coalesce(updated_at,created_at) updatedAt FROM payments_details';
const refundSelect =
  'SELECT id,payment_id paymentId,lock_version version,status,amount_cents amountCents,reason,source_report_version sourceReportVersion,source_payment_status sourcePaymentStatus,evidence_id evidenceId,reported_by reportedBy,confirmed_by confirmedBy,created_at createdAt,confirmed_at confirmedAt FROM payments_refunds';
export class D1PaymentsRepository implements PaymentsRepository {
  constructor(
    private db: Database,
    private cipher: SensitiveCipher,
  ) {}
  private mapPayment(p: PaymentRecord | null) {
    return p && { ...p, status: paymentStatus(p.status) };
  }
  async payment(id: string) {
    return this.mapPayment(
      await sql(this.db, paySelect + ' WHERE p.agreement_id=?', id).first<PaymentRecord>(),
    );
  }
  async paymentById(id: string) {
    return this.mapPayment(
      await sql(this.db, paySelect + ' WHERE p.id=?', id).first<PaymentRecord>(),
    );
  }
  async details(id: string) {
    const d = await sql(this.db, detailsSelect + ' WHERE id=?', id).first<DetailsRecord>();
    return d && { ...d, active: !!d.active, destination: await this.cipher.decrypt(d.destination) };
  }
  async listDetails(owner: string, activeOnly = false) {
    const rows = await sql(
      this.db,
      detailsSelect +
        ' WHERE owner_id=?' +
        (activeOnly ? ' AND active=1' : '') +
        ' ORDER BY created_at,id',
      owner,
    ).all<DetailsRecord>();
    return Promise.all(
      rows.results.map(async (d) => ({
        ...d,
        active: !!d.active,
        destination: await this.cipher.decrypt(d.destination),
      })),
    );
  }
  async reports(paymentId: string) {
    const rows = await sql(
      this.db,
      'SELECT r.*,v.amount_cents agreed_amount FROM payments_reports r JOIN payments_records p ON p.id=r.payment_id JOIN agreements_agreements a ON a.id=p.agreement_id JOIN agreements_versions v ON v.agreement_id=a.id AND v.version=a.current_version WHERE r.payment_id=? ORDER BY report_version',
      paymentId,
    ).all<{
      report_version: number;
      reporter_id: string;
      amount_cents: number;
      agreed_amount: number;
      method: string;
      paid_at: number;
      reference: string | null;
      evidence_id: string;
      clarification: string | null;
      created_at: number;
      details_snapshot_encrypted: string | null;
    }>();
    return Promise.all(
      rows.results.map(async (r) => ({
        reportVersion: r.report_version,
        reporterId: r.reporter_id,
        amountCents: r.amount_cents,
        amountMismatch: r.amount_cents !== r.agreed_amount,
        method: r.method,
        paidAt: new Date(r.paid_at * 1000).toISOString(),
        reference: r.reference,
        evidenceId: r.evidence_id,
        clarification: r.clarification,
        createdAt: new Date(r.created_at * 1000).toISOString(),
        detailsSnapshot: r.details_snapshot_encrypted
          ? JSON.parse(await this.cipher.decrypt(r.details_snapshot_encrypted))
          : null,
        legacySnapshotUnavailable: !r.details_snapshot_encrypted,
      })),
    );
  }
  private mapRefund(f: RefundRecord | null) {
    return f && { ...f, status: f.status === 'CONFIRMED' ? 'REFUNDED' : f.status };
  }
  async refund(id: string) {
    return this.mapRefund(
      await sql(this.db, refundSelect + ' WHERE id=?', id).first<RefundRecord>(),
    );
  }
  async refundForPayment(id: string) {
    return this.mapRefund(
      await sql(this.db, refundSelect + ' WHERE payment_id=?', id).first<RefundRecord>(),
    );
  }
  media(id: string) {
    return sql(
      this.db,
      "SELECT m.id,m.owner_id ownerId,m.object_key objectKey,m.content_type mime,m.size_bytes size,m.state,m.visibility,l.purpose,l.agreement_id agreementId,l.payment_details_id detailsId FROM media_objects m JOIN payments_media_links l ON l.media_id=m.id WHERE m.id=? AND m.context='PAYMENT'",
      id,
    ).first<FinancialMediaRecord>();
  }
}
