import { PDFDocument } from 'pdf-lib';
import { AppError } from '../../../platform/application/errors';
export class PdfInspector {
  async inspect(bytes: Uint8Array) {
    try {
      const head = new TextDecoder().decode(bytes.subarray(0, 8)),
        tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 1024)));
      if (!/^%PDF-\d\.\d/.test(head) || !tail.trimEnd().endsWith('%%EOF'))
        throw new Error('Invalid PDF envelope');
      const pdf = await PDFDocument.load(bytes, {
        ignoreEncryption: false,
        throwOnInvalidObject: true,
        updateMetadata: false,
      });
      if (pdf.isEncrypted || pdf.getPageCount() < 1) throw new Error('Invalid pages');
    } catch {
      throw new AppError(415, 'UNSUPPORTED_FILE', 'PDF inválido, truncado o cifrado');
    }
  }
}
