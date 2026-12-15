import { test, expect, api } from './support/operations';
test('solicitar desde detalle, continuar/rechazar y primera versión sin aceptación implícita', async ({
  operation: f,
}) => {
  await f.buyer.goto('/publicaciones/' + f.listingId);
  await f.buyer.getByRole('button', { name: 'Solicitar servicio', exact: true }).click();
  await expect(f.buyer.getByRole('dialog')).toBeVisible();
  await f.buyer.getByRole('button', { name: 'Confirmar solicitud', exact: true }).click();
  await expect(f.buyer).toHaveURL(/\/solicitudes\//);
  const id = f.buyer.url().split('/').pop()!;
  await f.seller.goto('/solicitudes/' + id);
  await f.seller.getByRole('button', { name: 'Aceptar continuar', exact: true }).click();
  await f.seller.getByLabel('Monto acordado (S/)').fill('10.00');
  await f.seller
    .getByLabel('Condiciones', { exact: true })
    .fill('Entrega en la universidad el día indicado.');
  await f.seller.getByLabel('Plazo de cumplimiento').fill('2027-01-01T10:00');
  await f.seller.getByRole('button', { name: 'Crear acuerdo', exact: true }).click();
  await expect(f.seller).toHaveURL(/\/acuerdos\//);
  await expect(f.seller.getByText('Pendiente de aceptación', { exact: true })).toBeVisible();
  const r = await api<{ resource: { id: string } }>(f.buyer, '/requests', {
    listingId: f.listingId,
  });
  await f.seller.goto('/solicitudes/' + r.resource.id);
  await f.seller.getByRole('button', { name: 'Rechazar solicitud' }).click();
  await expect(f.seller.getByText('Rechazada', { exact: true })).toBeVisible();
});
