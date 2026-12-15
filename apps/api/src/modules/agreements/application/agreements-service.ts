import type { ReviewEligibilityReader } from '../../trust/application/review-eligibility';
import type { TutoringTermsPort } from '../../tutoring/application/public-contracts';
import type { Actor } from '../../../platform/domain/actor';
import { notFound, requireThat } from '../../../platform/domain/errors';
import type { Clock } from '../../../platform/application/ports';
import type {
  OperationSecurity,
  OperationUnitOfWork,
} from '../../../platform/application/operation-ports';
import {
  OperationService,
  assertActor,
  assertState,
  iso,
  numberInput as n,
  stringInput as str,
} from '../../../platform/application/operation-service';
import type {
  AgreementsRepository,
  ListingReader,
  ListQuery,
  AgreementContext,
  CancellationRecord,
} from './public-contracts';
import type { PaymentsRepository } from '../../payments/application/public-contracts';
import {
  canNegotiate,
  directProductTerms,
  canCancelUnilateral,
  canComplete,
  deliveryStatus,
  validateConditions,
} from '../domain/agreement';
import { canRequest, canDecideRequest } from '../domain/request';
import { canResolveMutual } from '../domain/cancellation';
export class AgreementsService extends OperationService {
  constructor(
    private repo: AgreementsRepository,
    private listings: ListingReader,
    private payments: PaymentsRepository,
    uow: OperationUnitOfWork,
    security: OperationSecurity,
    clock: Clock,
    private tutoringTerms?: TutoringTermsPort,
    private reviews?: ReviewEligibilityReader,
  ) {
    super(uow, security, clock);
  }
  async request(actor: Actor, id: string) {
    const r = await this.repo.request(id);
    if (!r || ![r.buyerId, r.sellerId].includes(actor.id)) notFound();
    return {
      ...r,
      createdAt: iso(r.createdAt),
      resolvedAt: iso(r.resolvedAt),
      productDueAt: iso(r.productDueAt),
      allowedActions:
        r.status === 'PENDING' && actor.id === r.sellerId
          ? ['DECIDE_REQUEST']
          : r.listingType !== 'PRODUCT' && r.status === 'CONTINUE' && !r.agreementId
            ? ['CREATE_AGREEMENT']
            : [],
    };
  }
  requests(actor: Actor, q: ListQuery) {
    return this.repo.requests(actor.id, q);
  }
  createRequest(actor: Actor, key: string, b: Record<string, unknown>) {
    return this.perform('CREATE_REQUEST', actor, key, '', b, async ({ now }) => {
      const l = await this.listings.available(str(b, 'listingId'));
      if (!l) notFound();
      assertActor(canRequest(actor.id, l.ownerId, true));
      const productTerms = l.type === 'PRODUCT' ? directProductTerms(l.priceCents!, now) : null;
      if (productTerms && b.expectedPriceCents !== undefined)
        assertState(
          b.expectedPriceCents === productTerms.amountCents,
          'El precio cambió; revisa la publicación antes de solicitar.',
        );
      const selection =
        b.tutoringSelection && this.tutoringTerms
          ? await this.tutoringTerms.validate(l.id, b.tutoringSelection)
          : null;
      return {
        resourceType: 'REQUEST',
        data: { ...b, productTerms, tutoringSelection: selection, sellerId: l.ownerId },
      };
    });
  }
  decide(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('DECIDE_REQUEST', actor, key, id, b, async ({ id: agreementId, now }) => {
      const r = await this.request(actor, id);
      assertActor(r.sellerId === actor.id);
      assertState(canDecideRequest(r.status, actor.id, r.sellerId));
      const direct = r.listingType === 'PRODUCT' && b.decision === 'CONTINUE';
      if (direct) {
        assertState(
          r.productAmountCents &&
            r.productConditions &&
            r.productDueAt &&
            Date.parse(r.productDueAt) / 1000 > now,
          'Solicitud antigua o vencida: el comprador debe solicitar nuevamente desde la publicación.',
        );
      }
      return {
        id,
        requestId: id,
        expectedRequestVersion: n(b, 'expectedVersion'),
        resourceType: 'REQUEST',
        data: {
          ...b,
          ...(direct
            ? {
                directAgreementId: agreementId,
                paymentId: this.security.id(),
                listingId: r.listingId,
                buyerId: r.buyerId,
                sellerId: r.sellerId,
                amountCents: r.productAmountCents,
                conditions: r.productConditions,
                dueAt: Date.parse(r.productDueAt!) / 1000,
                buyerAcceptedAt: Date.parse(r.createdAt!) / 1000,
              }
            : {}),
        },
      };
    });
  }
  create(actor: Actor, requestId: string, key: string, b: Record<string, unknown>) {
    return this.perform('CREATE_AGREEMENT', actor, key, requestId, b, async () => {
      const r = await this.request(actor, requestId);
      assertState(
        canNegotiate(r.listingType),
        'Los productos se confirman directamente al aceptar la solicitud.',
      );
      assertState(r.status === 'CONTINUE' && !r.agreementId);
      const due = Math.floor(Date.parse(str(b, 'dueAt')) / 1000);
      validateConditions(n(b, 'amountCents'), str(b, 'conditions'), due);
      return {
        requestId,
        expectedRequestVersion: n(b, 'expectedRequestVersion'),
        resourceType: 'AGREEMENT',
        data: {
          ...b,
          dueAt: due,
          listingId: r.listingId,
          tutoringTerms:
            b.tutoringTerms && this.tutoringTerms
              ? await this.tutoringTerms.validate(r.listingId, b.tutoringTerms)
              : null,
          buyerId: r.buyerId,
          sellerId: r.sellerId,
          paymentId: this.security.id(),
        },
      };
    });
  }
  async detail(actor: Actor, id: string) {
    const a = await this.repo.authorize(actor, id),
      p = await this.payments.payment(id);
    if (!p) notFound();
    const d = deliveryStatus(a.fulfilledAt, a.receivedAt),
      f = await this.payments.refundForPayment(p.id),
      c = await this.repo.latestCancellation(id),
      versions = await this.repo.versions(id);
    const ownAccepted = versions
      .find((v) => v.versionNumber === a.currentVersionNumber)
      ?.acceptances.some((x) => x.userId === actor.id);
    const actions: string[] = [];
    if (a.status === 'PENDING_ACCEPTANCE') {
      if (canNegotiate(a.listingType)) actions.push('CREATE_VERSION');
      if (!ownAccepted) actions.push('ACCEPT_VERSION');
    }
    if (a.status === 'ACCEPTED') {
      if (actor.id === a.buyerId) {
        if (p.status === 'UNREPORTED') actions.push('REPORT_PAYMENT');
        if (p.status === 'OBSERVED') actions.push('CLARIFY_PAYMENT');
        if (d === 'FULFILLMENT_REPORTED') actions.push('CONFIRM_RECEIPT');
      }
      if (actor.id === a.sellerId) {
        if (p.status === 'REPORTED') actions.push('CONFIRM_PAYMENT', 'OBSERVE_PAYMENT');
        if (d === 'PENDING' && (a.listingType !== 'PRODUCT' || p.status === 'CONFIRMED'))
          actions.push('REPORT_FULFILLMENT');
      }
      if (canComplete(a.status, p.status, d)) actions.push('COMPLETE');
    }
    if (['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(a.status)) {
      if (canCancelUnilateral(a.status, p.status, d)) actions.push('CANCEL_UNILATERAL');
      if (!c || c.status !== 'REQUESTED') actions.push('PROPOSE_MUTUAL_CANCELLATION');
      if (c?.status === 'REQUESTED' && c.requestedBy !== actor.id)
        actions.push('DECIDE_MUTUAL_CANCELLATION');
    }
    if (a.status === 'CANCELLED') {
      if (
        !f &&
        actor.id === a.sellerId &&
        ['REPORTED', 'CONFIRMED'].includes(p.status) &&
        c?.sourceReportVersion
      )
        actions.push('REPORT_REFUND');
      if (
        f?.status === 'REPORTED' &&
        actor.id === a.buyerId &&
        f.evidenceId &&
        f.sourceReportVersion
      )
        actions.push('CONFIRM_REFUND');
    }
    return {
      id: a.id,
      requestId: a.requestId,
      listingId: a.listingId,
      listingTitle: a.listingTitle,
      listingType: a.listingType,
      serviceKind: a.serviceKind,
      canReview:
        a.status === 'COMPLETED' && this.reviews
          ? await this.reviews.canReview(a.id, actor.id)
          : false,
      buyerId: a.buyerId,
      sellerId: a.sellerId,
      status: a.status,
      version: a.version,
      currentVersionNumber: a.currentVersionNumber,
      tutoringTerms:
        (
          versions.find((v) => v.versionNumber === a.currentVersionNumber) as
            { tutoringTerms?: unknown } | undefined
        )?.tutoringTerms ?? null,
      amountCents: a.amountCents,
      currency: 'PEN',
      dueAt: iso(a.dueAt),
      deliveryStatus: d,
      fulfilledAt: iso(a.fulfilledAt),
      receivedAt: iso(a.receivedAt),
      payment: {
        id: p.id,
        status: p.status,
        version: p.version,
        currentReportVersion: p.currentReportVersion,
        confirmedReportVersion: p.confirmedReportVersion,
        reportedAmountCents: p.reportedAmountCents,
        confirmedAmountCents: p.confirmedAmountCents,
      },
      refund: {
        id: f?.id ?? null,
        status: f?.status ?? 'NONE',
        version: f?.version ?? null,
        amountCents: f?.amountCents ?? null,
        confirmedAt: iso(f?.confirmedAt ?? null),
      },
      cancellation: c ? this.cancelDto(c) : null,
      allowedActions: actions,
      createdAt: iso(a.createdAt),
      updatedAt: iso(a.updatedAt),
    };
  }
  private cancelDto(c: CancellationRecord) {
    return {
      id: c.id,
      mode: c.mode,
      status: c.status,
      version: c.version,
      requestedBy: c.requestedBy,
      reason: c.reason,
      createdAt: iso(c.createdAt),
      resolvedBy: c.resolvedBy,
      resolvedAt: iso(c.resolvedAt),
      agreementVersionNumber: c.agreementVersionNumber,
      agreementLockSnapshot: c.agreementLockSnapshot,
      paymentLockSnapshot: c.paymentLockSnapshot,
      sourceReportVersion: c.sourceReportVersion,
      sourceAmountCents: c.sourceAmountCents,
    };
  }
  async list(actor: Actor, q: ListQuery) {
    const page = await this.repo.agreements(actor.id, q);
    return {
      ...page,
      items: await Promise.all(page.items.map((r) => this.detail(actor, String(r.id)))),
    };
  }
  async versions(actor: Actor, id: string) {
    await this.repo.authorize(actor, id);
    return { items: await this.repo.versions(id) };
  }
  async history(actor: Actor, id: string, q: ListQuery) {
    await this.repo.authorize(actor, id);
    return this.repo.history(id, q);
  }
  propose(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('PROPOSE_VERSION', actor, key, id, b, async () => {
      const a = await this.repo.authorize(actor, id);
      assertState(
        canNegotiate(a.listingType),
        'Los productos tienen precio y condiciones fijos; no admiten nuevas versiones.',
      );
      assertState(a.status === 'PENDING_ACCEPTANCE');
      const due = Math.floor(Date.parse(str(b, 'dueAt')) / 1000);
      validateConditions(n(b, 'amountCents'), str(b, 'conditions'), due);
      return {
        id,
        agreementId: id,
        expectedVersion: n(b, 'expectedVersion'),
        targetVersion: a.currentVersionNumber + 1,
        data: {
          ...b,
          dueAt: due,
          tutoringTerms:
            b.tutoringTerms && this.tutoringTerms
              ? await this.tutoringTerms.validate(a.listingId, b.tutoringTerms)
              : null,
        },
      };
    });
  }
  accept(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('ACCEPT_VERSION', actor, key, id, b, async () => {
      const a = await this.repo.authorize(actor, id);
      assertState(
        a.status === 'PENDING_ACCEPTANCE' && a.currentVersionNumber === n(b, 'versionNumber'),
      );
      return {
        id,
        agreementId: id,
        expectedVersion: n(b, 'expectedVersion'),
        targetVersion: n(b, 'versionNumber'),
      };
    });
  }
  delivery(
    actor: Actor,
    id: string,
    key: string,
    b: Record<string, unknown>,
    action: 'FULFILLMENT' | 'RECEIPT' | 'COMPLETE',
  ) {
    return this.perform(action, actor, key, id, b, async () => {
      const a = await this.repo.authorize(actor, id),
        p = await this.payments.payment(id);
      assertState(a.status === 'ACCEPTED');
      const d = deliveryStatus(a.fulfilledAt, a.receivedAt);
      if (action === 'FULFILLMENT') {
        assertActor(actor.id === a.sellerId);
        assertState(d === 'PENDING');
        if (a.listingType === 'PRODUCT')
          assertState(p?.status === 'CONFIRMED', 'Confirma el pago antes de informar la entrega.');
      }
      if (action === 'RECEIPT') {
        assertActor(actor.id === a.buyerId);
        assertState(d === 'FULFILLMENT_REPORTED');
      }
      if (action === 'COMPLETE') assertState(p && canComplete(a.status, p.status, d));
      return {
        id,
        agreementId: id,
        expectedVersion: n(b, 'expectedVersion'),
        ...(action === 'COMPLETE' ? { data: { ...b, listingId: a.listingId } } : {}),
      };
    });
  }
  cancel(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('CANCEL', actor, key, id, b, async ({ id: newId }) => {
      const a = await this.repo.authorize(actor, id),
        p = await this.payments.payment(id);
      assertState(p && ['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(a.status));
      const reason = str(b, 'reason').trim();
      requireThat(reason.length > 0 && reason.length <= 1000, 'Motivo obligatorio');
      const mode = str(b, 'mode');
      if (mode === 'UNILATERAL')
        assertState(
          canCancelUnilateral(a.status, p.status, deliveryStatus(a.fulfilledAt, a.receivedAt)),
          'No procede cancelación unilateral',
        );
      const source = this.source(p);
      return {
        id: newId,
        agreementId: id,
        expectedVersion: n(b, 'expectedVersion'),
        expectedPaymentVersion: p.version,
        resourceType: 'CANCELLATION',
        data: {
          ...b,
          reason,
          agreementVersion: a.currentVersionNumber,
          paymentStatus: p.status,
          ...source,
        },
      };
    });
  }
  decideCancellation(
    actor: Actor,
    id: string,
    cancellationId: string,
    key: string,
    b: Record<string, unknown>,
  ) {
    return this.perform('DECIDE_CANCELLATION', actor, key, cancellationId, b, async () => {
      const a = await this.repo.authorize(actor, id),
        c = await this.repo.cancellation(cancellationId),
        p = await this.payments.payment(id);
      if (!c || c.agreementId !== id) notFound();
      assertActor(c.requestedBy !== actor.id);
      assertState(
        p &&
          c.status === 'REQUESTED' &&
          c.mode === 'MUTUAL' &&
          ['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(a.status),
      );
      assertState(
        canResolveMutual({
          mode: c.mode,
          cancellationStatus: c.status,
          agreementStatus: a.status,
          decision: str(b, 'decision'),
          agreementVersion: a.version,
          paymentVersion: p.version,
          conditionsVersion: a.currentVersionNumber,
          agreementSnapshot: c.agreementLockSnapshot,
          paymentSnapshot: c.paymentLockSnapshot,
          conditionsSnapshot: c.agreementVersionNumber,
        }),
      );
      return {
        id: cancellationId,
        cancellationId,
        agreementId: id,
        expectedVersion: n(b, 'expectedVersion'),
        expectedPaymentVersion: p.version,
        resourceType: 'CANCELLATION',
        data: { ...b, paymentStatus: p.status, ...this.source(p) },
      };
    });
  }
  private source(p: {
    status: string;
    confirmedReportVersion: number | null;
    currentReportVersion: number;
    confirmedAmountCents: number | null;
    reportedAmountCents: number | null;
  }) {
    return p.status === 'CONFIRMED'
      ? { sourceReportVersion: p.confirmedReportVersion, sourceAmountCents: p.confirmedAmountCents }
      : p.status === 'REPORTED'
        ? { sourceReportVersion: p.currentReportVersion, sourceAmountCents: p.reportedAmountCents }
        : { sourceReportVersion: null, sourceAmountCents: null };
  }
}
