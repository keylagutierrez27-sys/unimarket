import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import images from '../fixtures/valid-images.json';
import { PrivateEvidenceInspector } from '../../src/platform/media/private-evidence-inspector';
const inspector = new PrivateEvidenceInspector();
it.each(Object.entries(images))('inspects real private %s bytes', async (mime, base64) => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  expect((await inspector.inspect(bytes, mime)).hash).toMatch(/^[0-9a-f]{64}$/);
  if (mime === 'image/jpeg')
    expect((await inspector.inspect(bytes, 'image/pjpeg')).mime).toBe('image/jpeg');
  await expect(inspector.inspect(bytes.slice(0, 12), mime)).rejects.toThrow();
});
it('parses PDF pages, rejects fabricated MIME/empty/oversize before storage', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  expect((await inspector.inspect(await pdf.save(), 'application/pdf')).mime).toBe(
    'application/pdf',
  );
  await expect(
    inspector.inspect(new TextEncoder().encode('%PDF-1.7 fake %%EOF'), 'application/pdf'),
  ).rejects.toThrow();
  await expect(inspector.inspect(new Uint8Array(0), 'image/jpeg')).rejects.toThrow();
  await expect(inspector.inspect(new Uint8Array(5000001), 'image/jpeg')).rejects.toThrow();
  await expect(inspector.inspect(new Uint8Array(10), 'text/html')).rejects.toThrow();
});
