import { test, expect, login, password } from './support/fixtures';
test('sesión HttpOnly, recuperación y revocación real', async ({ page, local }) => {
  const a = await local.seed();
  await login(page, a.email);
  await page.reload();
  await page.getByRole('button', { name: /Menú de cuenta/ }).click();
  await expect(page.getByRole('link', { name: 'Mi perfil', exact: true })).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === 'um_session')?.httpOnly).toBe(true);
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
  if (
    (await page.getByRole('button', { name: /Menú de cuenta/ }).getAttribute('aria-expanded')) !==
    'true'
  )
    await page.getByRole('button', { name: /Menú de cuenta/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeVisible();
  await page.goto('/recuperar');
  await page.getByLabel('Correo institucional', { exact: true }).fill(a.email);
  await page.getByRole('button', { name: /Enviar/ }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await page.goto(await local.mail(a.email, '/restablecer'));
  await expect(page).not.toHaveURL(/#token/);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(password + ' changed');
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password + ' changed');
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'Contraseña actualizada' })).toBeVisible();
  await login(page, a.email, password + ' changed');
});
