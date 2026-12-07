import { it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import images from '../fixtures/valid-images.json';
import { FinancialEvidenceInspector } from '../../src/modules/payments/infrastructure/r2-evidence-storage';
import { slice2Fixture } from '../support/slice2-fixture';
import { png } from '../support/fixture';
it('inspecciona bytes JPEG/JFIF, PNG, WebP y PDF; rechaza engaño, truncamiento y PDF en QR', async () => {
  const inspector = new FinancialEvidenceInspector();
  for (const [mime, base64] of Object.entries(images)) {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    expect((await inspector.inspect(bytes, mime, 'PAYMENT_PROOF')).hash).toMatch(/^[a-f0-9]{64}$/);
    if (mime === 'image/jpeg')
      expect((await inspector.inspect(bytes, 'image/pjpeg', 'PAYMENT_PROOF')).mime).toBe(
        'image/jpeg',
      );
  }
  const doc = await PDFDocument.create();
  doc.addPage();
  const pdf = await doc.save();
  expect((await inspector.inspect(pdf, 'application/pdf', 'PAYMENT_PROOF')).mime).toBe(
    'application/pdf',
  );
  await expect(
    inspector.inspect(pdf.slice(0, 80), 'application/pdf', 'PAYMENT_PROOF'),
  ).rejects.toThrow();
  await expect(inspector.inspect(png, 'application/pdf', 'PAYMENT_PROOF')).rejects.toThrow();
  await expect(inspector.inspect(pdf, 'application/pdf', 'PAYMENT_QR')).rejects.toThrow();
  await expect(inspector.inspect(pdf, 'image/jpeg', 'PAYMENT_PROOF')).rejects.toThrow();
  await expect(
    inspector.inspect(new Uint8Array(5000001), 'image/jpeg', 'PAYMENT_PROOF'),
  ).rejects.toThrow();
});
it('QR ajeno y proof de otro propósito no se pueden reclamar; staging es idempotente y privado', async () => {
  const f = await slice2Fixture();
  await f.accept();
  const form = new FormData();
  form.set('purpose', 'PAYMENT_PROOF');
  form.set('agreementId', f.agreementId);
  form.set('file', new File([png], 'prueba.jfif', { type: 'image/png' }));
  const key = crypto.randomUUID();
  const first = await f.json<{ mediaId: string }>(
    await f.call('/payments/media', f.buyer, form, key),
    201,
  );
  const replay = await f.json<{ mediaId: string }>(
    await f.call('/payments/media', f.buyer, form, key),
    201,
  );
  expect(replay.mediaId).toBe(first.mediaId);
  expect((await f.request('/media/' + first.mediaId)).status).toBe(404);
  expect(
    (await f.request('/me/payment-media/' + first.mediaId, 'GET', undefined, f.seller)).status,
  ).toBe(404);
  const invalid = await f.call('/me/payment-details', f.seller, {
    method: 'YAPE',
    holderName: 'Titular prueba',
    destination: '999888777',
    qrMediaId: first.mediaId,
  });
  expect(invalid.ok).toBe(false);
  expect(
    (await f.request('/me/payment-media/' + first.mediaId, 'GET', undefined, f.buyer)).headers.get(
      'Cache-Control',
    ),
  ).toBe('no-store');
});
