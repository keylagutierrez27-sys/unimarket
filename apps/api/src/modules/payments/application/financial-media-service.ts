import type { Actor } from '../../../platform/domain/actor';
import { notFound } from '../../../platform/domain/errors';
import type { Clock } from '../../../platform/application/ports';
import type {
  OperationSecurity,
  OperationUnitOfWork,
} from '../../../platform/application/operation-ports';
import {
  OperationService,
  assertActor,
  assertState,
} from '../../../platform/application/operation-service';
import type { AgreementsRepository } from '../../agreements/application/public-contracts';
import type { EvidenceReadAudit } from '../../administration/application/evidence-read-audit';
import type {
  PaymentsRepository,
  EvidenceInspector,
  EvidenceStoragePort,
  AgreementEvidenceGrantReader,
} from './public-contracts';
import type { EvidencePurpose } from '../domain/payment';
import { canReadInstructions } from '../domain/payment';
export class FinancialMediaService extends OperationService {
  constructor(
    private repo: PaymentsRepository,
    private agreements: AgreementsRepository,
    private inspector: EvidenceInspector,
    private storage: EvidenceStoragePort,
    private grants: AgreementEvidenceGrantReader,
    private audit: EvidenceReadAudit,
    uow: OperationUnitOfWork,
    security: OperationSecurity,
    clock: Clock,
  ) {
    super(uow, security, clock);
  }
  async upload(
    actor: Actor,
    key: string,
    purpose: EvidencePurpose,
    agreementId: string | undefined,
    bytes: Uint8Array,
    mime: string,
  ) {
    const inspected = await this.inspector.inspect(bytes, mime, purpose);
    const result = await this.perform(
      'UPLOAD_MEDIA',
      actor,
      key,
      agreementId ?? '',
      {
        purpose,
        agreementId: agreementId ?? null,
        mime: inspected.mime,
        size: bytes.length,
        sha256: inspected.hash,
      },
      async ({ id }) => {
        let version: number | undefined;
        if (purpose === 'PAYMENT_QR') {
          assertState(!agreementId, 'QR no se vincula a un acuerdo al subir');
        } else {
          if (!agreementId) notFound();
          const a = await this.agreements.authorize(actor, agreementId),
            p = await this.repo.payment(agreementId);
          assertState(p);
          if (purpose === 'PAYMENT_PROOF') {
            assertActor(a.buyerId === actor.id);
            assertState(a.status === 'ACCEPTED' && ['UNREPORTED', 'OBSERVED'].includes(p.status));
          } else {
            assertActor(a.sellerId === actor.id);
            assertState(a.status === 'CANCELLED' && ['REPORTED', 'CONFIRMED'].includes(p.status));
          }
          version = a.version;
        }
        const objectKey = 'financial/' + id;
        await this.storage.putPrivate(objectKey, bytes, inspected.mime);
        return {
          id,
          mediaId: id,
          agreementId,
          expectedVersion: version,
          resourceType: 'MEDIA',
          data: {
            purpose,
            mime: inspected.mime,
            size: bytes.length,
            sha256: inspected.hash,
            objectKey,
          },
        };
      },
    );
    const m = await this.repo.media(result.resource.id);
    if (!m) notFound();
    return {
      mediaId: m.id,
      purpose: m.purpose,
      visibility: m.visibility,
      mime: m.mime,
      sizeBytes: m.size,
      state: m.state,
      previewUrl: '/api/v1/me/payment-media/' + m.id,
    };
  }
  async preview(actor: Actor, id: string) {
    const m = await this.repo.media(id);
    if (!m || m.ownerId !== actor.id || m.state === 'ABANDONED') notFound();
    return (await this.storage.getPrivate(m.objectKey)) ?? notFound();
  }
  async evidence(actor: Actor, agreementId: string, id: string) {
    const a = await this.agreements.context(agreementId),
      m = await this.repo.media(id);
    if (
      !a ||
      !m ||
      m.agreementId !== agreementId ||
      m.purpose === 'PAYMENT_QR' ||
      m.state !== 'CLAIMED' ||
      m.visibility !== 'PRIVATE'
    )
      notFound();
    const participant = [a.buyerId, a.sellerId].includes(actor.id);
    const admin =
      actor.role === 'ADMIN' &&
      actor.mfa &&
      (await this.grants.hasCurrentGrant(actor.id, agreementId));
    if (!participant && !admin) notFound();
    if (admin) await this.audit.read(actor.id, agreementId, id, this.clock.now());
    return (await this.storage.getPrivate(m.objectKey)) ?? notFound();
  }
  async qr(actor: Actor, agreementId: string, detailsId: string) {
    const a = await this.agreements.authorize(actor, agreementId);
    assertActor(canReadInstructions(a.status, a.buyerId, actor.id));
    const d = await this.repo.details(detailsId);
    if (!d || !d.active || d.ownerId !== a.sellerId || !d.qrMediaId) notFound();
    const m = await this.repo.media(d.qrMediaId);
    if (
      !m ||
      m.purpose !== 'PAYMENT_QR' ||
      m.ownerId !== a.sellerId ||
      m.detailsId !== d.id ||
      m.state !== 'CLAIMED'
    )
      notFound();
    return (await this.storage.getPrivate(m.objectKey)) ?? notFound();
  }
}
