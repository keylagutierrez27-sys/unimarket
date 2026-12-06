import { test, expect, login, product } from './support/fixtures';
test('producto, edición, pausa, reactivación y vendido invalidan catálogo', async ({
  page,
  local,
}) => {
  const a = await local.seed(),
    title = 'Producto ' + crypto.randomUUID().slice(0, 8);
  await login(page, a.email);
  await product(page, title);
  const catalog = () => page.request.get('/api/v1/catalog?q=' + encodeURIComponent(title));
  expect((await (await catalog()).json()).pagination.total).toBe(1);
  await page.getByRole('button', { name: 'Pausar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reactivar', exact: true })).toBeVisible();
  expect((await (await catalog()).json()).pagination.total).toBe(0);
  await page.getByRole('button', { name: 'Reactivar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pausar', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Editar', exact: true }).click();
  await page.getByLabel('Precio (S/)', { exact: true }).fill('30.75');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Publicación actualizada.', { exact: true })).toBeVisible();
  expect((await (await catalog()).json()).items[0].priceCents).toBe(3075);
  await page.getByRole('button', { name: 'Marcar vendido', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar cambio', exact: true }).click();
  await expect(page.getByRole('article').getByText('Vendido', { exact: true })).toBeVisible();
  expect((await (await catalog()).json()).pagination.total).toBe(0);
  await expect(page.getByRole('button', { name: 'Reactivar', exact: true })).toHaveCount(0);
});
