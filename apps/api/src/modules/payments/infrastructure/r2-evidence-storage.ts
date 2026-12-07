import type { EvidenceInspector, EvidenceStoragePort } from '../application/public-contracts';
import type { EvidencePurpose } from '../domain/payment';
import { validateEvidence } from '../domain/payment';
import { StructuralImageInspector } from '../../../platform/media/r2-image-storage';
import { PdfInspector } from './pdf-inspector';
export class FinancialEvidenceInspector implements EvidenceInspector {
  async inspect(bytes: Uint8Array, mime: string, purpose: EvidencePurpose) {
    validateEvidence(bytes.length, mime, purpose);
    mime = mime === 'image/pjpeg' ? 'image/jpeg' : mime;
    if (mime === 'application/pdf') {
      await new PdfInspector().inspect(bytes);
      const digest = new Uint8Array(
        await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer),
      );
      return { mime, hash: Array.from(digest, (v) => v.toString(16).padStart(2, '0')).join('') };
    }
    const inspected = await new StructuralImageInspector().inspect(bytes, mime);
    return { mime, hash: inspected.hash };
  }
}
export class R2EvidenceStorage implements EvidenceStoragePort {
  constructor(private bucket: R2Bucket) {}
  async putPrivate(key: string, bytes: Uint8Array, mime: string) {
    await this.bucket.put(key, new Uint8Array(bytes).buffer, {
      customMetadata: { visibility: 'PRIVATE' },
      httpMetadata: { contentType: mime, cacheControl: 'no-store' },
    });
  }
  async getPrivate(key: string) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      bytes: new Uint8Array(await obj.arrayBuffer()),
      mime: obj.httpMetadata?.contentType ?? 'application/octet-stream',
    };
  }
}
