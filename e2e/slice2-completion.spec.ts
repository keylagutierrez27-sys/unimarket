import { test, expect, openAgreement } from './support/operations';
test('dinero, cumplimiento y recepción son independientes antes del cierre explícito', async ({
  operation: f,
}) => {
  await f.accept();
  await f.report();
  await f.confirm();
  await openAgreement(f.seller, f.agreementId);
  await expect(f.seller.getByRole('button', { name: 'Completar operación' })).toHaveCount(0);
  await f.seller.getByRole('button', { name: 'Informar cumplimiento' }).click();
  await expect(
    f.seller.locator('.operation-states').getByText('Cumplimiento informado', { exact: true }),
  ).toBeVisible();
  await openAgreement(f.buyer, f.agreementId);
  await f.buyer.getByRole('button', { name: 'Confirmar recepción', exact: true }).click();
  await f.buyer.getByRole('button', { name: 'Completar operación' }).click();
  await expect(f.buyer.getByText('Completado', { exact: true })).toBeVisible();
  await expect(f.buyer.getByRole('button', { name: 'Completar operación' })).toHaveCount(0);
});
