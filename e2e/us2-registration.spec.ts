import { test, expect, password } from './support/fixtures';
test('registro y verificación explícita de correo', async ({ page, local }) => {
  const email = `register-${crypto.randomUUID()}@unsch.edu.pe`;
  await page.goto('/registro');
  await page.getByLabel('Nombre visible', { exact: true }).fill('Nueva estudiante');
  await page.getByLabel(/^Correo institucional/).fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  const url = await local.mail(email, '/verificar');
  await page.goto(url);
  await expect(page).not.toHaveURL(/#token/);
  await expect(page.getByRole('button', { name: 'Confirmar mi correo' })).toBeVisible();
  const before = await local.env.DB.prepare('SELECT verified_at FROM users_accounts WHERE email=?')
    .bind(email)
    .first<{ verified_at: number | null }>();
  expect(before!.verified_at).toBeNull();
  await page.getByRole('button', { name: 'Confirmar mi correo' }).click();
  await expect(page.getByRole('heading', { name: 'Correo verificado' })).toBeVisible();
});
