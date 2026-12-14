import { test, expect, login, image } from './support/fixtures';
test('edita perfil y vincula foto R2', async ({ page, local }) => {
  const a = await local.seed();
  await login(page, a.email);
  await page.getByRole('button', { name: /Menú de cuenta/ }).click();
  await page.getByRole('link', { name: 'Mi perfil', exact: true }).click();
  await page.getByLabel('Nombre visible', { exact: true }).fill('Mi perfil actualizado');
  await page
    .getByRole('textbox', { name: 'Sobre mí', exact: true })
    .fill('Estudiante de la UNSCH.');
  await page.getByLabel('Foto de perfil', { exact: true }).setInputFiles(image);
  await expect(page.getByRole('button', { name: 'Guardar perfil' })).toBeEnabled();
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page.getByText('Perfil actualizado.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Nombre visible', { exact: true })).toHaveValue(
    'Mi perfil actualizado',
  );
  await expect(
    page.getByRole('img', { name: 'Vista previa de imagen seleccionada' }),
  ).toBeVisible();
  await page.getByRole('textbox', { name: 'Sobre mí', exact: true }).fill('Texto sin foto nueva');
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page.getByText('Perfil actualizado.', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'Vista previa de imagen seleccionada' }),
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('perfil-foto.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  await page.getByRole('button', { name: /Menú de cuenta/ }).click();
  await page.screenshot({ path: test.info().outputPath('menu-cuenta.png'), fullPage: true });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quitar foto' }).click();
  await expect(page.getByText(/Foto quitada de la vista previa/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page.getByText('Perfil actualizado.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Nombre visible', { exact: true })).toHaveValue(
    'Mi perfil actualizado',
  );
  await expect(page.getByRole('img', { name: 'Vista previa de imagen seleccionada' })).toHaveCount(
    0,
  );
});
