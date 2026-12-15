import type { Actor } from '../../../platform/domain/actor';
import { notFound } from '../../../platform/domain/errors';
import { sql, type Database } from '../../../platform/d1';
import type {
  AgreementContext,
  AgreementsRepository,
  CancellationRecord,
  ListQuery,
  RequestRecord,
} from '../application/public-contracts';
const contextSelect = `SELECT a.id,a.request_id requestId,a.listing_id listingId,l.title listingTitle,l.type listingType,l.service_kind serviceKind,a.buyer_id buyerId,a.seller_id sellerId,a.status,a.lock_version version,a.current_version currentVersionNumber,v.amount_cents amountCents,v.conditions,v.due_at dueAt,d.fulfilled_at fulfilledAt,d.received_at receivedAt,a.created_at createdAt,a.updated_at updatedAt FROM agreements_agreements a JOIN catalog_listings l ON l.id=a.listing_id JOIN agreements_versions v ON v.agreement_id=a.id AND v.version=a.current_version LEFT JOIN agreements_deliveries d ON d.agreement_id=a.id`;
const requestSelect = `SELECT r.id,r.listing_id listingId,l.title listingTitle,l.type listingType,l.service_kind serviceKind,r.buyer_id buyerId,r.seller_id sellerId,r.status,r.lock_version version,r.created_at createdAt,r.resolved_at resolvedAt,r.product_amount_cents productAmountCents,r.product_conditions productConditions,r.product_due_at productDueAt,a.id agreementId FROM agreements_requests r JOIN catalog_listings l ON l.id=r.listing_id LEFT JOIN agreements_agreements a ON a.request_id=r.id`;
const cancelSelect = `SELECT id,agreement_id agreementId,mode,status,lock_version version,requested_by requestedBy,reason,created_at createdAt,resolved_by resolvedBy,resolved_at resolvedAt,agreement_version agreementVersionNumber,agreement_lock_snapshot agreementLockSnapshot,payment_lock_snapshot paymentLockSnapshot,source_report_version sourceReportVersion,source_amount_cents sourceAmountCents,payment_status_snapshot sourcePaymentStatus FROM agreements_cancellations`;
export class D1AgreementsRepository implements AgreementsRepository {
  constructor(private db: Database) {}
  context(id: string) {
    return sql(this.db, contextSelect + ' WHERE a.id=?', id).first<AgreementContext>();
  }
  async authorize(actor: Actor, id: string) {
    const a = await this.context(id);
    if (!a || ![a.buyerId, a.sellerId].includes(actor.id)) notFound();
    return a;
  }
  async request(id: string) {
    const r = await sql(this.db, requestSelect + ' WHERE r.id=?', id).first<RequestRecord>();
    return r ? { ...r, tutoringSelection: await this.selection(id) } : null;
  }
  async selection(id: string) {
    const r = await sql(
      this.db,
      'SELECT tutoring_availability_id,tutoring_starts_at,tutoring_ends_at,tutoring_modality FROM agreements_requests WHERE id=?',
      id,
    ).first<{
      tutoring_availability_id: string | null;
      tutoring_starts_at: number;
      tutoring_ends_at: number;
      tutoring_modality: string;
    }>();
    return r?.tutoring_availability_id
      ? {
          availabilityId: r.tutoring_availability_id,
          startAt: new Date(r.tutoring_starts_at * 1000).toISOString(),
          endAt: new Date(r.tutoring_ends_at * 1000).toISOString(),
          modality: r.tutoring_modality,
        }
      : null;
  }

  async requests(actor: string, q: ListQuery) {
    const where =
      q.role === 'buyer'
        ? 'r.buyer_id=?'
        : q.role === 'seller'
          ? 'r.seller_id=?'
          : '(r.buyer_id=? OR r.seller_id=?)';
    const args = q.role ? [actor] : [actor, actor];
    if (q.status) args.push(q.status);
    const cond = where + (q.status ? ' AND r.status=?' : '');
    const rows = await sql(
      this.db,
      requestSelect + ' WHERE ' + cond + ' ORDER BY r.created_at DESC,r.id DESC LIMIT ? OFFSET ?',
      ...args,
      q.pageSize,
      (q.page - 1) * q.pageSize,
    ).all<RequestRecord>();
    const total = (await sql(
      this.db,
      'SELECT count(*) n FROM agreements_requests r WHERE ' + cond,
      ...args,
    ).first<{ n: number }>())!.n;
    return {
      items: rows.results.map((r) => ({
        ...r,
        createdAt: new Date(r.createdAt * 1000).toISOString(),
        productDueAt:
          r.productDueAt === null ? null : new Date(r.productDueAt * 1000).toISOString(),
        resolvedAt: r.resolvedAt === null ? null : new Date(r.resolvedAt * 1000).toISOString(),
        allowedActions:
          actor === r.sellerId && r.status === 'PENDING'
            ? ['DECIDE_REQUEST']
            : r.listingType !== 'PRODUCT' && r.status === 'CONTINUE' && !r.agreementId
              ? ['CREATE_AGREEMENT']
              : [],
      })),
      pagination: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.ceil(total / q.pageSize),
      },
    };
  }
  async agreements(actor: string, q: ListQuery) {
    const where =
      q.role === 'buyer'
        ? 'a.buyer_id=?'
        : q.role === 'seller'
          ? 'a.seller_id=?'
          : '(a.buyer_id=? OR a.seller_id=?)';
    const args = q.role ? [actor] : [actor, actor];
    if (q.status) args.push(q.status);
    const cond = where + (q.status ? ' AND a.status=?' : '');
    const rows = await sql(
      this.db,
      'SELECT a.id FROM agreements_agreements a WHERE ' +
        cond +
        ' ORDER BY a.created_at DESC,a.id DESC LIMIT ? OFFSET ?',
      ...args,
      q.pageSize,
      (q.page - 1) * q.pageSize,
    ).all<{ id: string }>();
    const total = (await sql(
      this.db,
      'SELECT count(*) n FROM agreements_agreements a WHERE ' + cond,
      ...args,
    ).first<{ n: number }>())!.n;
    return {
      items: rows.results,
      pagination: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.ceil(total / q.pageSize),
      },
    };
  }
  async versions(id: string) {
    const rows = await sql(
      this.db,
      `SELECT version versionNumber,amount_cents amountCents,currency,conditions,due_at dueAt,created_by createdBy,created_at createdAt,CASE WHEN tutoring_availability_id IS NULL THEN NULL ELSE json_object('availabilityId',tutoring_availability_id,'startAt',strftime('%Y-%m-%dT%H:%M:%SZ',tutoring_starts_at,'unixepoch'),'endAt',strftime('%Y-%m-%dT%H:%M:%SZ',tutoring_ends_at,'unixepoch'),'modality',tutoring_modality,'durationMinutes',tutoring_duration_minutes,'accessNotBefore',CASE WHEN tutoring_access_not_before IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%SZ',tutoring_access_not_before,'unixepoch') END) END AS tutoringTermsJson FROM agreements_versions WHERE agreement_id=? ORDER BY version`,
      id,
    ).all<{
      tutoringTermsJson: string | null;
      versionNumber: number;
      amountCents: number;
      currency: string;
      conditions: string;
      dueAt: number;
      createdBy: string;
      createdAt: number;
    }>();
    const acc = await sql(
      this.db,
      'SELECT version,user_id userId,accepted_at acceptedAt FROM agreements_acceptances WHERE agreement_id=? ORDER BY accepted_at,user_id',
      id,
    ).all<{ version: number; userId: string; acceptedAt: number }>();
    return rows.results.map(({ tutoringTermsJson, ...v }) => ({
      ...v,
      tutoringTerms: tutoringTermsJson
        ? (JSON.parse(tutoringTermsJson) as Record<string, unknown>)
        : null,
      dueAt: new Date(v.dueAt * 1000).toISOString(),
      createdAt: new Date(v.createdAt * 1000).toISOString(),
      acceptances: acc.results
        .filter((a) => a.version === v.versionNumber)
        .map((a) => ({
          userId: a.userId,
          acceptedAt: new Date(a.acceptedAt * 1000).toISOString(),
        })),
    }));
  }
  cancellation(id: string) {
    return sql(this.db, cancelSelect + ' WHERE id=?', id).first<CancellationRecord>();
  }
  latestCancellation(id: string) {
    return sql(
      this.db,
      cancelSelect + ' WHERE agreement_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1',
      id,
    ).first<CancellationRecord>();
  }
  async history(id: string, q: ListQuery) {
    const total = (await sql(
      this.db,
      "SELECT count(*) n FROM notifications_events WHERE aggregate_type='AGREEMENT' AND aggregate_id=?",
      id,
    ).first<{ n: number }>())!.n;
    const rows = await sql(
      this.db,
      "SELECT id,event_type action,payload_json,created_at FROM notifications_events WHERE aggregate_type='AGREEMENT' AND aggregate_id=? ORDER BY created_at,id LIMIT ? OFFSET ?",
      id,
      q.pageSize,
      (q.page - 1) * q.pageSize,
    ).all<{ id: string; action: string; payload_json: string; created_at: number }>();
    return {
      items: rows.results.map((r) => {
        const p = JSON.parse(r.payload_json) as {
          actorId: string;
          reason?: string;
          versionNumber?: number;
        };
        return {
          id: r.id,
          action: r.action,
          actorId: p.actorId,
          entityId: id,
          createdAt: new Date(r.created_at * 1000).toISOString(),
          reason: p.reason ?? null,
          versionNumber: p.versionNumber ?? null,
        };
      }),
      pagination: {
        page: q.page,
        pageSize: q.pageSize,
        total,
        totalPages: Math.ceil(total / q.pageSize),
      },
    };
  }
}
