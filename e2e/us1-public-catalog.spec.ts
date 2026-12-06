import { test, expect, login, product } from './support/fixtures';
test('catálogo sin cuenta, búsqueda, detalle y recarga directa', async ({
  page,
  local,
  browser,
}) => {
  const account = await local.seed(),
    title = 'Libro público ' + crypto.randomUUID().slice(0, 8);
  await login(page, account.email);
  await product(page, title);
  const guest = await browser.newContext({ viewport: page.viewportSize() }),
    p = await guest.newPage();
  await p.goto('/');
  const toggle = p.getByRole('button', { name: /Buscar y filtrar/ });
  if (await toggle.isVisible()) await toggle.click();
  await p.getByLabel('¿Qué estás buscando?', { exact: true }).fill(title);
  await p.getByRole('button', { name: /Buscar ofertas/ }).click();
  await p.getByRole('link', { name: title, exact: true }).click();
  await expect(p.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await p.reload();
  await expect(p.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await p.getByRole('link', { name: /Estudiante de prueba/ }).click();
  await expect(p.getByRole('heading', { name: 'Estudiante de prueba', exact: true })).toBeVisible();
  await expect(p.getByText(account.email, { exact: true })).toHaveCount(0);
  await guest.close();
});
test('móvil sin desborde y navegación de teclado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: /Buscar y filtrar/ }).click();
  await expect(page.getByLabel('¿Qué estás buscando?', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused();
  await page.screenshot({ path: 'test-results/catalog-mobile.png', fullPage: true });
});
