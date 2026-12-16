import { PDFDocument } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, api, openAgreement, reportUI } from './support/operations';
test('PDF privado se descarga autenticado y aclaración admite JFIF real', async ({
  operation: f,
}) => {
  await f.accept();
  await api(f.seller, '/me/payment-details', {
    method: 'YAPE',
    holderName: 'Titular sintético',
    destination: '999888777',
    qrMediaId: null,
  });
  const pdf = await PDFDocument.create();
  pdf.addPage();
  await openAgreement(f.buyer, f.agreementId);
  await reportUI(f.buyer, false, {
    name: 'prueba.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await openAgreement(f.seller, f.agreementId);
  await f.seller.getByRole('button', { name: 'Ver comprobante del reporte 1' }).click();
  await expect(f.seller.getByRole('link', { name: 'Descargar PDF' })).toBeVisible();
  await f.seller.getByLabel('Motivo de observación').fill('Añadir referencia corregida.');
  await f.seller.getByRole('button', { name: 'Observar pago', exact: true }).click();
  await expect(
    f.seller.locator('.operation-states').getByText('Observado', { exact: true }),
  ).toBeVisible();
  const images = JSON.parse(
    readFileSync(resolve('apps/api/tests/fixtures/valid-images.json'), 'utf8'),
  );
  await f.buyer.reload();
  await reportUI(f.buyer, true, {
    name: 'prueba.jfif',
    mimeType: 'image/pjpeg',
    buffer: Buffer.from(images['image/jpeg'], 'base64'),
  });
  await f.buyer.getByText('Comprobantes e historial de pago', { exact: true }).click();
  const updatedProof = f.buyer.getByRole('button', {
    name: 'Ver comprobante del reporte 2',
    exact: true,
  });
  await expect(updatedProof).toBeVisible();
  await updatedProof.click();
  await expect(f.buyer.getByAltText('comprobante del reporte 2', { exact: true })).toBeVisible();
  await f.buyer.screenshot({
    path: test.info().outputPath('acuerdo-reportes.png'),
    fullPage: true,
  });
});
