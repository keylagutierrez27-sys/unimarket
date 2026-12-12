import { test, expect, login, password } from './support/fixtures';
import { readFileSync } from 'node:fs';
test('activa y recupera cuenta sin correo, sube JFIF en R2', async ({ page }) => {
  const email = 'shortcut-' + crypto.randomUUID() + '@unsch.edu.pe';
  await page.goto('/registro');
  await page.getByLabel('Nombre visible', { exact: true }).fill('Cuenta de prueba');
  await page.getByLabel(/^Correo institucional/).fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await page.getByRole('button', { name: 'Verificar correo ahora (Modo Prueba)' }).click();
  await expect(page.getByRole('heading', { name: 'Correo verificado' })).toBeVisible();
  await login(page, email);
  await page.getByRole('link', { name: 'Mi perfil', exact: true }).click();
  const jpeg = JSON.parse(readFileSync('apps/api/tests/fixtures/valid-images.json', 'utf8'))[
    'image/jpeg'
  ];
  await page.getByLabel('Foto de perfil', { exact: true }).setInputFiles({
    name: 'foto.jfif',
    mimeType: 'image/pjpeg',
    buffer: Buffer.from(jpeg, 'base64'),
  });
  await expect(page.getByRole('button', { name: 'Guardar perfil' })).toBeEnabled();
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page.getByText('Perfil actualizado.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await page.goto('/recuperar');
  await page.getByLabel('Correo institucional', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Enviar instrucciones' }).click();
  await page.getByRole('link', { name: 'Restablecer ahora (Modo Prueba)' }).click();
  expect(page.url()).not.toContain('token');
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(password + ' changed');
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password + ' changed');
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
  await expect(page.getByRole('heading', { name: 'Contraseña actualizada' })).toBeVisible();
  await login(page, email, password + ' changed');
});

test('login pendiente permite activar desde el botón de prueba tras perder la memoria del registro', async ({
  page,
}) => {
  const email = 'pending-' + crypto.randomUUID() + '@unsch.edu.pe';
  const created = await page.request.post('/api/v1/auth/register', {
    headers: { Origin: 'http://127.0.0.1:5189' },
    data: { email, displayName: 'Cuenta pendiente', password },
  });
  expect(created.status()).toBe(202);
  await page.goto('/login');
  await page.getByLabel('Correo institucional', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await page.getByRole('button', { name: 'Verificar correo ahora (Modo Prueba)' }).click();
  await expect(
    page.getByText('Correo verificado. Ya puedes ingresar.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mis publicaciones', exact: true })).toBeVisible();
  expect(page.url()).not.toContain('token');
});
