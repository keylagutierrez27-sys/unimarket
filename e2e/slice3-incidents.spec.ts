import { test, expect, api, adminLogin, noOverflow } from './support/slice3';
import { image } from './support/fixtures';
import type { S3IncidentsPage } from '../packages/contracts/src/slice3';
test('US5 evidencia privada, revisión ADMIN/MFA y resolución documentada', async ({
  operation: f,
  local,
  browser,
}) => {
  await f.accept();
  await f.buyer.goto('/incidentes/nuevo?type=AGREEMENT&id=' + f.agreementId);
  await f.buyer
    .getByLabel('Motivo del incidente')
    .fill('Se requiere revisar la operación sintética.');
  await f.buyer.getByRole('button', { name: 'Crear incidente privado' }).click();
  await expect(f.buyer).toHaveURL(/\/incidentes\/[0-9a-f-]{36}$/);
  const id = f.buyer.url().split('/').pop()!;
  await f.buyer
    .getByLabel('Evidencias del incidente')
    .setInputFiles({ ...image, name: 'evidencia.jfif' });
  await f.buyer.getByRole('button', { name: 'Subir evidencias privadas' }).click();
  await expect(f.buyer.getByRole('button', { name: 'Ver evidencia' })).toBeVisible();
  await f.buyer.getByRole('button', { name: 'Ver evidencia' }).click();
  await expect(f.buyer.getByRole('img', { name: 'evidencia' })).toBeVisible();
  const ctx = await browser.newContext({
      baseURL: 'http://127.0.0.1:5189',
      viewport: f.buyer.viewportSize(),
    }),
    admin = await ctx.newPage();
  try {
    await adminLogin(admin, local);
    await admin.goto('/administracion/incidentes/' + id);
    await admin
      .getByLabel('Motivo para tomar revisión')
      .fill('Asignación y revisión de la evidencia.');
    await admin.getByRole('button', { name: 'Tomar revisión' }).click();
    await expect(admin.getByRole('button', { name: 'Ver evidencia' })).toBeVisible();
    await admin.getByRole('button', { name: 'Ver evidencia' }).click();
    await expect(admin.getByRole('img', { name: 'evidencia' })).toBeVisible();
    await admin
      .getByLabel('Motivo de asignación o revocación')
      .fill('Retirar acceso al expediente sintético.');
    await admin.getByRole('button', { name: 'Revocar asignación' }).click();
    await expect(admin.getByRole('img', { name: 'evidencia' })).toHaveCount(0);
    await expect(admin.getByRole('button', { name: 'Ver evidencia' })).toHaveCount(0);
    await admin
      .getByLabel('Motivo para tomar revisión')
      .fill('Retomar revisión para documentar resolución.');
    await admin.getByRole('button', { name: 'Tomar revisión' }).click();
    await expect(admin.getByRole('button', { name: 'Ver evidencia' })).toBeVisible();

    await admin
      .getByLabel('Resolución documentada')
      .fill('Se deja constancia y se resuelve la incidencia.');
    await admin.getByRole('button', { name: 'Registrar resolución' }).click();
    await expect(admin.getByText('Se deja constancia y se resuelve la incidencia.')).toBeVisible();
    await f.buyer.reload();
    await expect(
      f.buyer.getByText('Se deja constancia y se resuelve la incidencia.'),
    ).toBeVisible();
    await expect(f.buyer.getByLabel('Evidencias del incidente')).toHaveCount(0);
    expect(
      (await api<S3IncidentsPage>(f.buyer, '/me/incidents')).items.some((i) => i.id === id),
    ).toBe(true);
    await noOverflow(admin);
  } finally {
    await ctx.close();
  }
});
