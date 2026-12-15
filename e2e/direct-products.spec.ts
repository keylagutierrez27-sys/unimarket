import { test, expect, api, openAgreement } from './support/operations';
test.use({ operationListingType: 'PRODUCT' });

test('solicitud y aceptación directa de producto sin editor ni aceptación extra de versiones', async ({
  operation: f,
}) => {
  await f.buyer.goto('/publicaciones/' + f.listingId);
  await expect(
    f.buyer.getByText('@unsch.edu.pe · Correo verificado', { exact: false }),
  ).toBeVisible();
  await f.buyer.screenshot({
    path: test.info().outputPath('producto-detalle.png'),
    fullPage: true,
  });
  expect(await f.buyer.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await f.buyer.getByRole('button', { name: 'Solicitar producto', exact: true }).click();
  await f.buyer.getByRole('button', { name: 'Confirmar solicitud', exact: true }).click();
  await expect(f.buyer).toHaveURL(/\/solicitudes\//);
  const requestId = f.buyer.url().split('/').pop()!;
  await f.seller.goto('/solicitudes/' + requestId);
  await expect(f.seller.getByLabel('Monto acordado (S/)')).toHaveCount(0);
  await f.seller.getByRole('button', { name: 'Aceptar solicitud', exact: true }).click();
  await f.seller.getByRole('link', { name: 'Ver acuerdo', exact: true }).click();
  await expect(f.seller.getByText('Aceptado', { exact: true })).toBeVisible();
  await expect(f.seller.getByRole('heading', { name: 'Proponer nueva versión' })).toHaveCount(0);
  await expect(f.seller.getByRole('button', { name: /Aceptar versión/ })).toHaveCount(0);
  await expect(
    f.seller.getByRole('list', { name: 'Etapas de la operación' }).getByRole('listitem'),
  ).toHaveCount(3);
  await f.seller.screenshot({
    path: test.info().outputPath('producto-acuerdo.png'),
    fullPage: true,
  });
});

test('producto recorre pago manual, entrega, recepción y cierre sin negociación', async ({
  operation: f,
}) => {
  expect((await f.get()).status).toBe('ACCEPTED');
  await f.report();
  await openAgreement(f.seller, f.agreementId);
  await f.seller.getByRole('button', { name: 'Confirmar dinero recibido', exact: true }).click();
  await expect(
    f.seller.locator('.operation-states').getByText('Confirmado', { exact: true }),
  ).toBeVisible();
  await f.seller.getByRole('button', { name: 'Informar entrega', exact: true }).click();
  await expect(
    f.seller.locator('.operation-states').getByText('Cumplimiento informado', { exact: true }),
  ).toBeVisible();
  await openAgreement(f.buyer, f.agreementId);
  await f.buyer.getByRole('button', { name: 'Confirmar entrega', exact: true }).click();
  await f.buyer.getByRole('button', { name: 'Completar operación', exact: true }).click();
  await expect(f.buyer.getByText('Completado', { exact: true })).toBeVisible();
  await f.buyer.goto('/operaciones?tab=agreements&role=buyer');
  await expect(
    f.buyer.getByRole('link', { name: 'Ver operación completada', exact: true }),
  ).toBeVisible();
  const catalogue = await api<{ items: { id: string }[] }>(f.buyer, '/catalog');
  expect(catalogue.items.some((x) => x.id === f.listingId)).toBe(false);
});
