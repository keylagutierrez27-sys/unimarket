import { test, expect, password, login } from './support/fixtures';
test('registro institucional activa y permite login sin correo', async ({ page, local }) => {
  const email = 'direct-' + crypto.randomUUID() + '@unsch.edu.pe';
  await page.goto('/registro');
  await page.getByLabel('Nombre visible', { exact: true }).fill('Estudiante UNSCH');
  await page.getByLabel(/^Correo institucional/).fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta activa' })).toBeVisible();
  const account = await local.env.DB.prepare(
    'SELECT verified_at,enabled FROM users_accounts WHERE email=?',
  )
    .bind(email)
    .first<{ verified_at: number | null; enabled: number }>();
  expect(account!.verified_at).not.toBeNull();
  expect(account!.enabled).toBe(1);
  await expect(page.getByText('Reenviar correo de verificación')).toHaveCount(0);
  await login(page, email);
  await expect(page.getByRole('heading', { name: 'Mis publicaciones', exact: true })).toBeVisible();
});
