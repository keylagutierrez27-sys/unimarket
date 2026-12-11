import { test, expect, openAgreement } from './support/operations';
import { image } from './support/fixtures';
test('medios privados con QR, edición y desactivación, comprador solo tras ACCEPTED', async ({
  operation: f,
}) => {
  await f.seller.goto('/medios-de-cobro');
  await f.seller.getByLabel('Titular', { exact: true }).fill('Titular prueba');
  await f.seller.getByLabel('Número o cuenta').fill('999888777');
  await f.seller.getByLabel('Imagen QR de cobro').setInputFiles(image);
  await f.seller.getByRole('button', { name: 'Subir archivo privado' }).click();
  await expect(f.seller.getByText('Archivo privado adjuntado.', { exact: true })).toBeVisible();
  await f.seller.getByRole('button', { name: 'Guardar medio de cobro' }).click();
  await expect(f.seller.getByText('Medio de cobro guardado.')).toBeVisible();
  await openAgreement(f.buyer, f.agreementId);
  await expect(f.buyer.getByRole('button', { name: 'Ver QR de cobro' })).toHaveCount(0);
  await f.accept();
  await f.buyer.reload();
  await f.buyer.getByRole('button', { name: 'Ver QR de cobro' }).click();
  await expect(f.buyer.getByAltText('QR de cobro')).toBeVisible();
  await f.buyer.getByRole('button', { name: 'Cerrar QR de cobro' }).click();
  await expect(f.buyer.getByAltText('QR de cobro')).toHaveCount(0);
  await f.seller.getByRole('button', { name: 'Editar Yape' }).click();
  await f.seller.getByLabel('Titular', { exact: true }).fill('Titular actualizado');
  await f.seller.getByRole('button', { name: 'Guardar medio de cobro' }).click();
  await expect(f.seller.getByText('Titular actualizado · 999888777')).toBeVisible();
  await f.seller.getByRole('button', { name: 'Desactivar Yape' }).click();
  await expect(f.seller.getByText(/Desactivado · Versión/)).toBeVisible();
});
