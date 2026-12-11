import { AppError } from '../application/errors';
import { StructuralImageInspector } from './r2-image-storage';
import { PdfInspector } from './pdf-inspector';
export class PrivateEvidenceInspector {
  async inspect(bytes: Uint8Array, mime: string) {
    mime = mime === 'image/pjpeg' ? 'image/jpeg' : mime;
    if (bytes.length < 1 || bytes.length > 5000000)
      throw new AppError(413, 'FILE_TOO_LARGE', 'Máximo 5 MB');
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime))
      throw new AppError(415, 'UNSUPPORTED_FILE', 'Formato no permitido');
    if (mime !== 'application/pdf') {
      const r = await new StructuralImageInspector().inspect(bytes, mime);
      return { mime, hash: r.hash };
    }
    await new PdfInspector().inspect(bytes);
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer),
    );
    return { mime, hash: Array.from(digest, (v) => v.toString(16).padStart(2, '0')).join('') };
  }
}
