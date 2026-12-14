import { test, expect, login, password } from './support/fixtures';
import { readFileSync } from 'node:fs';
test('registro directo y recuperación, sube JFIF en R2', async ({ page }) => {
  const email = 'shortcut-' + crypto.randomUUID() + '@unsch.edu.pe';
  await page.goto('/registro');
  await page.getByLabel('Nombre visible', { exact: true }).fill('Cuenta de prueba');
  await page.getByLabel(/^Correo institucional/).fill(email);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel('Repetir contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta activa' })).toBeVisible();
  await login(page, email);
  await page.getByRole('button', { name: /Menú de cuenta/ }).click();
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
  if (
    (await page.getByRole('button', { name: /Menú de cuenta/ }).getAttribute('aria-expanded')) !==
    'true'
  )
    await page.getByRole('button', { name: /Menú de cuenta/ }).click();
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

test('registro API permite login inmediato sin ruta de verificación', async ({ page }) => {
  const email = 'api-direct-' + crypto.randomUUID() + '@unsch.edu.pe';
  const created = await page.request.post('/api/v1/auth/register', {
    headers: { Origin: 'http://127.0.0.1:5189' },
    data: { email, displayName: 'Alumno directo', password },
  });
  expect(created.status()).toBe(202);
  expect(await created.json()).not.toHaveProperty('verificationToken');
  await login(page, email);
  await expect(page.getByRole('heading', { name: 'Mis publicaciones', exact: true })).toBeVisible();
});
