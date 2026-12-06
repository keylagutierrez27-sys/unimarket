import { test, expect, login } from './support/fixtures';
test('servicio cotizado, modalidad y exclusión por rango de precio', async ({ page, local }) => {
  const a = await local.seed(),
    title = 'Diseño ' + crypto.randomUUID().slice(0, 8);
  await login(page, a.email);
  await page.goto('/mis-publicaciones/nueva');
  await page
    .getByRole('combobox', { name: 'Tipo de publicación', exact: true })
    .selectOption('SERVICE');
  await page.getByLabel('Título', { exact: true }).fill(title);
  await page
    .getByLabel('Descripción', { exact: true })
    .fill('Diseño de afiches para estudiantes de la universidad.');
  await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('cat-diseno');
  await page.getByRole('combobox', { name: 'Modalidad', exact: true }).selectOption('ONLINE');
  await page.getByLabel('Por cotización', { exact: true }).check();
  await page.getByRole('button', { name: 'Publicar oferta', exact: true }).click();
  await expect(page.getByText('Publicación creada.', { exact: true })).toBeVisible();
  const path = '/api/v1/catalog?q=' + encodeURIComponent(title) + '&type=SERVICE&modality=ONLINE';
  const data = await (await page.request.get(path)).json();
  expect(data.items[0].priceCents).toBeNull();
  expect((await (await page.request.get(path + '&minPriceCents=1')).json()).pagination.total).toBe(
    0,
  );
  await page.goto('/?q=' + encodeURIComponent(title));
  await expect(page.getByText('Por cotización', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/catalog-desktop.png', fullPage: true });
});
