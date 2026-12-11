import { test, expect, openAgreement } from './support/operations';
test('versionar invalida consentimiento previo y exige aceptación explícita de ambos', async ({
  operation: f,
}) => {
  await openAgreement(f.buyer, f.agreementId);
  await expect(f.buyer.getByRole('heading', { name: 'Datos de cobro del vendedor' })).toHaveCount(
    0,
  );
  await f.buyer.getByRole('button', { name: 'Aceptar versión 1', exact: true }).click();
  await expect(f.buyer.getByRole('button', { name: 'Aceptar versión 1', exact: true })).toHaveCount(
    0,
  );
  await openAgreement(f.seller, f.agreementId);
  await f.seller.getByLabel('Monto acordado (S/)').fill('12.50');
  await f.seller
    .getByLabel('Condiciones', { exact: true })
    .fill('Nuevas condiciones: entrega presencial en el campus.');
  await f.seller.getByLabel('Plazo de cumplimiento').fill('2027-01-02T10:00');
  await f.seller.getByRole('button', { name: 'Guardar nueva versión' }).click();
  await expect(f.seller.getByRole('button', { name: 'Aceptar versión 2' })).toBeVisible();
  await f.buyer.reload();
  await f.buyer.getByRole('button', { name: 'Aceptar versión 2' }).click();
  await expect(f.buyer.getByText('Pendiente de aceptación', { exact: true })).toBeVisible();
  await f.seller.reload();
  await f.seller.getByRole('button', { name: 'Aceptar versión 2' }).click();
  await expect(f.seller.getByText('Aceptado', { exact: true })).toBeVisible();
  await f.buyer.goto('/acuerdos/' + f.agreementId + '/versiones');
  await expect(
    f.buyer.getByRole('heading', { name: 'Historial y comparador de versiones' }),
  ).toBeVisible();
  await expect(f.buyer.locator('body')).toHaveJSProperty(
    'scrollWidth',
    await f.buyer.evaluate(() => document.documentElement.clientWidth),
  );
});
