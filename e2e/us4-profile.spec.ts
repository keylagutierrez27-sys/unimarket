import { test, expect, login, image } from './support/fixtures';
test('edita perfil y vincula foto R2', async ({ page, local }) => {
  const a = await local.seed();
  await login(page, a.email);
  await page.getByRole('link', { name: 'Mi perfil', exact: true }).click();
  await page.getByLabel('Nombre visible', { exact: true }).fill('Mi perfil actualizado');
  await page.getByLabel('Sobre mí', { exact: true }).fill('Estudiante de la UNSCH.');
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
});
