import {
  test,
  expect,
  api,
  school,
  tutoringAgreement,
  pay,
  lima,
  noOverflow,
} from './support/slice3';
import type { S2MutationResult } from '../packages/contracts/src/operations';
import type { S3Reservation } from '../packages/contracts/src/slice3';
test('US3 acceso privado tras pago y dos reprogramaciones con consentimiento', async ({
  operation: f,
  local,
}) => {
  const t = await tutoringAgreement(f.seller, f.buyer, await school(local)),
    a = await t.get(),
    r = await api<S2MutationResult>(f.buyer, '/tutoring/reservations', {
      agreementId: a.id,
      expectedAgreementVersion: a.version,
    });
  await f.seller.goto('/tutorias/reservas/' + r.resource.id);
  await f.seller.getByLabel('Enlace HTTPS de sesión').fill('https://example.test/sesion-sintetica');
  await f.seller.getByRole('button', { name: 'Guardar acceso privado' }).click();
  await expect
    .poll(
      async () =>
        !!(await local.env.DB.prepare(
          'SELECT reservation_id FROM tutoring_session_access WHERE reservation_id=?',
        )
          .bind(r.resource.id)
          .first()),
    )
    .toBe(true);
  await expect(f.seller.getByRole('button', { name: 'Ver acceso de la sesión' })).toHaveCount(0);
  await pay(f.seller, f.buyer, a.id);
  await f.buyer.goto('/tutorias/reservas/' + r.resource.id);
  await f.buyer.getByRole('button', { name: 'Ver acceso de la sesión' }).click();
  await expect(f.buyer.getByRole('link', { name: 'Abrir sesión externa' })).toHaveAttribute(
    'href',
    'https://example.test/sesion-sintetica',
  );
  for (let i = 1; i <= 2; i++) {
    await f.seller.goto('/tutorias/reservas/' + r.resource.id);
    await f.seller
      .getByLabel('Bloque disponible')
      .locator('option')
      .nth(1)
      .waitFor({ state: 'attached' });
    await f.seller
      .getByLabel('Bloque disponible')
      .selectOption(
        (await f.seller
          .getByLabel('Bloque disponible')
          .locator('option')
          .last()
          .getAttribute('value'))!,
      );
    await f.seller.getByLabel('Inicio de la sesión').fill(lima(t.start + i * 86400000));
    await f.seller.getByRole('button', { name: 'Enviar propuesta de horario' }).click();
    await expect(f.seller.getByText('Propuesta pendiente', { exact: true })).toBeVisible();
    await f.buyer.reload();
    await f.buyer.getByRole('button', { name: 'Aceptar nuevo horario' }).click();
    await expect
      .poll(
        async () =>
          (await api<S3Reservation>(f.buyer, '/tutoring/reservations/' + r.resource.id))
            .rescheduleCount,
      )
      .toBe(i);
  }
  await expect(f.buyer.getByRole('button', { name: 'Enviar propuesta de horario' })).toHaveCount(0);
  await noOverflow(f.buyer);
});
