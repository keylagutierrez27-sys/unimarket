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
import type { AgreementsRepository } from '../../agreements/application/public-contracts';
import type {
  PaymentsRepository,
  SensitiveCipher,
  PaymentRecord,
  DetailsRecord,
} from './public-contracts';
import { canReadInstructions, canRefund, validateReason } from '../domain/payment';
export class PaymentsService extends OperationService {
  constructor(
    private repo: PaymentsRepository,
    private agreements: AgreementsRepository,
    private cipher: SensitiveCipher,
    private keyVersion: string,
    uow: OperationUnitOfWork,
    security: OperationSecurity,
    clock: Clock,
  ) {
    super(uow, security, clock);
  }
  private detailsDto(d: DetailsRecord) {
    return {
      id: d.id,
      method: d.method,
      holderName: d.holderName,
      destination: d.destination,
      qrMediaId: d.qrMediaId,
      active: d.active,
      version: d.version,
      updatedAt: iso(d.updatedAt),
    };
  }
  async ownDetails(actor: Actor) {
    return { items: (await this.repo.listDetails(actor.id)).map((d) => this.detailsDto(d)) };
  }
  async instructions(actor: Actor, id: string) {
    const a = await this.agreements.authorize(actor, id);
    assertActor(canReadInstructions(a.status, a.buyerId, actor.id));
    return {
      items: (await this.repo.listDetails(a.sellerId, true)).map((d) => this.detailsDto(d)),
    };
  }
  detailsMutation(
    actor: Actor,
    key: string,
    b: Record<string, unknown>,
    id?: string,
    deactivate = false,
  ) {
    const action = deactivate ? 'DEACTIVATE_DETAILS' : id ? 'UPDATE_DETAILS' : 'CREATE_DETAILS';
    return this.perform(action, actor, key, id ?? '', b, async ({ id: newId }) => {
      if (id) {
        const d = await this.repo.details(id);
        if (!d || d.ownerId !== actor.id) notFound();
      }
      if (deactivate)
        return { id: id!, detailsId: id, resourceType: 'PAYMENT_DETAILS', data: { ...b } };
      const holder = str(b, 'holderName').trim(),
        destination = str(b, 'destination').trim();
      requireThat(
        holder.length >= 2 &&
          holder.length <= 120 &&
          destination.length >= 3 &&
          destination.length <= 160 &&
          !/[<>]/.test(destination),
        'Datos de cobro inválidos',
      );
      return {
        id: id ?? newId,
        detailsId: id,
        resourceType: 'PAYMENT_DETAILS',
        data: {
          ...b,
          holderName: holder,
          destinationEncrypted: await this.cipher.encrypt(destination),
          keyVersion: this.keyVersion,
          destination: undefined,
        },
      };
    });
  }
  private summary(p: PaymentRecord) {
    return {
      id: p.id,
      status: p.status,
      version: p.version,
      currentReportVersion: p.currentReportVersion,
      confirmedReportVersion: p.confirmedReportVersion,
      reportedAmountCents: p.reportedAmountCents,
      confirmedAmountCents: p.confirmedAmountCents,
    };
  }
  async detail(actor: Actor, id: string) {
    await this.agreements.authorize(actor, id);
    const p = await this.repo.payment(id);
    if (!p) notFound();
    const f = await this.repo.refundForPayment(p.id);
    return {
      payment: this.summary(p),
      reports: await this.repo.reports(p.id),
      refund: f
        ? {
            ...f,
            createdAt: iso(f.createdAt),
            confirmedAt: iso(f.confirmedAt),
            legacyEvidenceUnavailable: !f.evidenceId,
            legacySourceUnavailable: f.sourceReportVersion === null,
          }
        : null,
    };
  }
  report(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('REPORT_PAYMENT', actor, key, id, b, async () => {
      const a = await this.agreements.authorize(actor, id),
        p = await this.repo.payment(id);
      assertActor(a.buyerId === actor.id);
      assertState(a.status === 'ACCEPTED' && p && ['UNREPORTED', 'OBSERVED'].includes(p.status));
      if (p.status === 'OBSERVED') validateReason(str(b, 'clarification'));
      const d = await this.repo.details(str(b, 'paymentDetailsId'));
      assertState(
        d && d.ownerId === a.sellerId && d.active && d.version === n(b, 'expectedDetailsVersion'),
        'El medio de cobro cambió',
      );
      const amount = n(b, 'amountCents');
      requireThat(amount > 0 && amount <= 100000000, 'Monto inválido');
      const evidence = await this.repo.media(str(b, 'evidenceId'));
      assertState(
        evidence &&
          evidence.ownerId === actor.id &&
          evidence.agreementId === id &&
          evidence.purpose === 'PAYMENT_PROOF' &&
          evidence.state === 'STAGED',
        'Comprobante no disponible',
      );
      return {
        id: p.id,
        agreementId: id,
        paymentId: p.id,
        expectedVersion: n(b, 'expectedVersion'),
        expectedPaymentVersion: n(b, 'expectedPaymentVersion'),
        expectedReportVersion: n(b, 'expectedReportVersion'),
        resourceType: 'PAYMENT',
        data: {
          ...b,
          method: d.method,
          paidAt: Math.floor(Date.parse(str(b, 'paidAt')) / 1000),
          snapshotEncrypted: await this.cipher.encrypt(
            JSON.stringify({
              method: d.method,
              holderName: d.holderName,
              destination: d.destination,
              qrMediaId: d.qrMediaId,
            }),
          ),
          keyVersion: this.keyVersion,
          reportVersion: p.currentReportVersion + 1,
          isClarification: p.status === 'OBSERVED',
        },
      };
    });
  }
  review(
    actor: Actor,
    paymentId: string,
    key: string,
    b: Record<string, unknown>,
    observe: boolean,
  ) {
    return this.perform(
      observe ? 'OBSERVE_PAYMENT' : 'CONFIRM_PAYMENT',
      actor,
      key,
      paymentId,
      b,
      async () => {
        const p = await this.repo.paymentById(paymentId);
        if (!p) notFound();
        const a = await this.agreements.authorize(actor, p.agreementId);
        assertActor(a.sellerId === actor.id);
        assertState(a.status === 'ACCEPTED' && p.status === 'REPORTED');
        if (observe) validateReason(str(b, 'reason'));
        return {
          id: paymentId,
          agreementId: a.id,
          paymentId,
          expectedVersion: n(b, 'expectedVersion'),
          expectedPaymentVersion: n(b, 'expectedPaymentVersion'),
          expectedReportVersion: n(b, 'expectedReportVersion'),
          resourceType: 'PAYMENT',
        };
      },
    );
  }
  reportRefund(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('REPORT_REFUND', actor, key, id, b, async () => {
      const a = await this.agreements.authorize(actor, id),
        p = await this.repo.payment(id),
        c = await this.agreements.latestCancellation(id);
      assertActor(a.sellerId === actor.id);
      assertState(
        p &&
          c &&
          c.status === 'ACCEPTED' &&
          c.sourceReportVersion !== null &&
          c.sourceAmountCents !== null,
      );
      assertState(canRefund(a.status, p.status, n(b, 'amountCents'), c.sourceAmountCents));
      validateReason(str(b, 'reason'));
      assertState(!(await this.repo.refundForPayment(p.id)), 'Ya existe una devolución');
      const e = await this.repo.media(str(b, 'evidenceId'));
      assertState(
        e &&
          e.ownerId === actor.id &&
          e.purpose === 'REFUND_PROOF' &&
          e.agreementId === id &&
          e.state === 'STAGED',
      );
      return {
        agreementId: id,
        paymentId: p.id,
        expectedVersion: n(b, 'expectedVersion'),
        expectedPaymentVersion: n(b, 'expectedPaymentVersion'),
        resourceType: 'REFUND',
        data: { ...b, sourceReportVersion: c.sourceReportVersion, sourcePaymentStatus: p.status },
      };
    });
  }
  confirmRefund(actor: Actor, id: string, key: string, b: Record<string, unknown>) {
    return this.perform('CONFIRM_REFUND', actor, key, id, b, async () => {
      const f = await this.repo.refund(id);
      if (!f) notFound();
      const p = await this.repo.paymentById(f.paymentId);
      if (!p) notFound();
      const a = await this.agreements.authorize(actor, p.agreementId);
      assertActor(a.buyerId === actor.id);
      assertState(
        a.status === 'CANCELLED' &&
          f.status === 'REPORTED' &&
          f.evidenceId &&
          f.sourceReportVersion !== null,
      );
      return {
        id,
        refundId: id,
        agreementId: a.id,
        paymentId: p.id,
        expectedVersion: n(b, 'expectedVersion'),
        expectedPaymentVersion: p.version,
        resourceType: 'REFUND',
      };
    });
  }
}
