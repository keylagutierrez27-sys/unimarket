import { test, expect, api, openAgreement, reportUI } from './support/operations';
test('reporte, observación, aclaración y confirmación manual conservan revisiones privadas', async ({
  operation: f,
}) => {
  await f.accept();
  await api(f.seller, '/me/payment-details', {
    method: 'YAPE',
    holderName: 'Vendedor prueba',
    destination: '999888777',
    qrMediaId: null,
  });
  await openAgreement(f.buyer, f.agreementId);
  await reportUI(f.buyer);
  await openAgreement(f.seller, f.agreementId);
  await f.seller.getByLabel('Motivo de observación').fill('La referencia no es legible.');
  await f.seller.getByRole('button', { name: 'Observar pago', exact: true }).click();
  await expect(f.seller.getByText('Observado', { exact: true })).toBeVisible();
  await f.buyer.reload();
  await reportUI(f.buyer, true);
  await f.buyer.getByText('Comprobantes e historial de pago', { exact: true }).click();
  for (const reportVersion of [1, 2]) {
    await expect(
      f.buyer.getByRole('button', {
        name: 'Ver comprobante del reporte ' + reportVersion,
        exact: true,
      }),
    ).toBeVisible();
  }
  await f.seller.reload();
  await f.seller.getByRole('button', { name: 'Ver comprobante del reporte 2' }).click();
  await expect(f.seller.getByAltText('comprobante del reporte 2')).toBeVisible();
  await f.seller.getByRole('button', { name: 'Confirmar dinero recibido' }).click();
  await expect(f.seller.getByText('Confirmado', { exact: true })).toBeVisible();
  expect((await f.get()).deliveryStatus).toBe('PENDING');
});
