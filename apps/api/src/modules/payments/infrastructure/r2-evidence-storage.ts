import type { EvidencePurpose } from '../domain/payment';
import { validateEvidence } from '../domain/payment';
import { PrivateEvidenceInspector } from '../../../platform/media/private-evidence-inspector';
export class FinancialEvidenceInspector extends PrivateEvidenceInspector {
  async inspect(bytes: Uint8Array, mime: string, purpose?: EvidencePurpose) {
    validateEvidence(bytes.length, mime, purpose ?? 'PAYMENT_PROOF');
    return super.inspect(bytes, mime);
  }
}
export { R2PrivateEvidenceStorage as R2EvidenceStorage } from '../../../platform/media/r2-private-evidence-storage';
