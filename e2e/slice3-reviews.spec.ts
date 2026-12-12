import { test, expect, api, noOverflow } from './support/slice3';
test('US4 reseña única después de cumplimiento y reputación pública', async ({ operation: f }) => {
  await f.accept();
  await f.report();
  await f.confirm();
  let a = await f.get();
  await api(f.seller, '/agreements/' + a.id + '/fulfillment', { expectedVersion: a.version });
  a = await f.get();
  await api(f.buyer, '/agreements/' + a.id + '/receipt', { expectedVersion: a.version });
  a = await f.get();
  if (a.status !== 'COMPLETED')
    await api(f.buyer, '/agreements/' + a.id + '/completion', { expectedVersion: a.version });
  await f.buyer.goto('/acuerdos/' + a.id);
  await f.buyer.getByRole('combobox', { name: 'Calificación', exact: true }).selectOption('5');
  await f.buyer
    .getByLabel('Comentario de la reseña')
    .fill('Operación completada satisfactoriamente.');
  await f.buyer.getByRole('button', { name: 'Enviar reseña' }).click();
  await expect(f.buyer.getByText('Tu reseña de este acuerdo ya está registrada.')).toBeVisible();
  await f.buyer.reload();
  await expect(f.buyer.getByRole('button', { name: 'Enviar reseña' })).toHaveCount(0);
  await f.buyer.goto('/oferentes/' + f.sellerId);
  await expect(f.buyer.getByText('Operación completada satisfactoriamente.')).toBeVisible();
  await noOverflow(f.buyer);
});
