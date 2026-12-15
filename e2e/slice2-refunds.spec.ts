import { test, expect, openAgreement, uploadProof } from './support/operations';
for (const confirmed of [false, true])
  test(
    'cancelación y reembolso conserva pago ' + (confirmed ? 'CONFIRMED' : 'REPORTED'),
    async ({ operation: f }) => {
      await f.accept();
      await f.report();
      if (confirmed) await f.confirm();
      await openAgreement(f.buyer, f.agreementId);
      await f.buyer
        .getByText('¿Hay un problema? Cancelación, reembolso o incidente', { exact: true })
        .click();
      await f.buyer
        .getByLabel('Motivo de cancelación o anulación')
        .fill('Acordamos devolver el producto.');
      await f.buyer
        .getByRole('button', {
          name: confirmed ? 'Proponer anulación mutua' : 'Cancelar acuerdo',
          exact: true,
        })
        .click();
      if (confirmed) {
        await openAgreement(f.seller, f.agreementId);
        await f.seller.getByRole('button', { name: 'Aceptar anulación', exact: true }).click();
        await expect(f.seller.getByText('Cancelado', { exact: true })).toBeVisible();
      } else await openAgreement(f.seller, f.agreementId);
      await f.seller.getByLabel('Motivo del reembolso').fill('Devolución externa total acordada.');
      await uploadProof(f.seller);
      await f.seller.getByRole('button', { name: 'Registrar reembolso externo' }).click();
      await expect(
        f.seller.getByRole('button', { name: 'Registrar reembolso externo' }),
      ).toHaveCount(0);
      await f.buyer.reload();
      await f.buyer.getByRole('button', { name: 'Confirmar recepción del reembolso' }).click();
      await expect(
        f.buyer.locator('.operation-states').getByText('Reembolsado', { exact: true }),
      ).toBeVisible();
      await expect(
        f.buyer
          .locator('.operation-states')
          .getByText(confirmed ? 'Confirmado' : 'Reportado', { exact: true }),
      ).toBeVisible();
    },
  );
