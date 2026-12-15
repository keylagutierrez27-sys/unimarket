import { test, expect, openAgreement } from './support/operations';
test('bandeja propia, historial y ruta directa mantienen permisos y navegación por teclado', async ({
  operation: f,
  context,
}) => {
  await f.buyer.goto('/operaciones?tab=agreements&role=buyer');
  await expect(f.buyer.getByRole('link', { name: 'Aceptar propuesta', exact: true })).toBeVisible();
  await f.buyer.getByRole('link', { name: 'Aceptar propuesta', exact: true }).focus();
  await f.buyer.keyboard.press('Enter');
  await f.buyer.getByText('Historial de la operación', { exact: true }).click();
  await expect(f.buyer.getByRole('heading', { name: 'Eventos registrados' })).toBeVisible();
  await f.buyer.reload();
  await expect(f.buyer.getByRole('heading', { name: 'Seguimiento del acuerdo' })).toBeVisible();
  await f.seller.goto('/operaciones?tab=agreements&role=buyer');
  await expect(
    f.seller.getByRole('heading', { name: 'Todavía no hay operaciones con estos filtros' }),
  ).toBeVisible();
  const anonymous = await context.browser()!.newContext({ baseURL: 'http://127.0.0.1:5189' });
  const visitor = await anonymous.newPage();
  try {
    await visitor.goto('/acuerdos/' + f.agreementId);
    await expect(visitor).toHaveURL(/\/login\?returnTo=/);
    expect((await visitor.request.get('/api/v1/agreements/' + f.agreementId)).status()).toBe(401);
  } finally {
    await anonymous.close();
  }
  await openAgreement(f.seller, f.agreementId);
});
