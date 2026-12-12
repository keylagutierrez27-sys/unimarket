import { test, expect, api, school, tutoringAgreement, pay, noOverflow } from './support/slice3';
import { login } from './support/fixtures';
import type { S2MutationResult } from '../packages/contracts/src/operations';
import type { S3Reservation } from '../packages/contracts/src/slice3';
test('US2 reserva desde acuerdo aceptado mantiene pago y reserva separados', async ({
  operation: f,
  local,
  browser,
}) => {
  test.setTimeout(90000);
  const t = await tutoringAgreement(f.seller, f.buyer, await school(local));
  await f.buyer.goto('/acuerdos/' + t.agreementId);
  await f.buyer.getByRole('button', { name: 'Crear reserva del acuerdo' }).click();
  await expect(f.buyer).toHaveURL(/\/tutorias\/reservas\//);
  const id = f.buyer.url().split('/').pop()!;
  await expect(f.buyer.getByText('Pendiente de pago', { exact: true })).toBeVisible();
  expect((await api<S3Reservation>(f.buyer, '/tutoring/reservations/' + id)).status).toBe(
    'PENDING_PAYMENT',
  );
  await expect(f.buyer.getByRole('button', { name: 'Ver acceso de la sesión' })).toHaveCount(0);
  // Both accepted snapshots reserve the same still-unpaid slot. Only one paid
  // reservation can win; the other external payment must remain confirmed.
  const account = await local.seed();
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:5189',
    viewport: f.buyer.viewportSize(),
  });
  try {
    const other = await context.newPage();
    await login(other, account.email);
    const competitor = await tutoringAgreement(f.seller, other, await school(local), t);
    const second = await api<S2MutationResult>(other, '/tutoring/reservations', {
      agreementId: competitor.agreementId,
      expectedAgreementVersion: (await competitor.get()).version,
    });
    await pay(f.seller, f.buyer, t.agreementId);
    await pay(f.seller, other, competitor.agreementId);
    expect((await t.get()).payment.status).toBe('CONFIRMED');
    expect((await competitor.get()).payment.status).toBe('CONFIRMED');
    const losing = await api<S3Reservation>(other, '/tutoring/reservations/' + second.resource.id);
    expect(losing.status).toBe('PENDING_PAYMENT');
    expect(losing.lastConfirmationCode).toBe('SCHEDULE_CONFLICT');
    await other.goto('/tutorias/reservas/' + second.resource.id);
    await expect(other.getByText(/El pago puede estar confirmado/)).toBeVisible();
    await other.getByRole('button', { name: 'Reintentar confirmación' }).click();
    await expect(other.getByText(/El pago puede estar confirmado/)).toBeVisible();
    expect((await competitor.get()).payment.status).toBe('CONFIRMED');
    await noOverflow(other);
  } finally {
    await context.close();
  }
  await f.buyer.getByRole('button', { name: 'Actualizar reserva' }).click();
  await expect
    .poll(async () => (await api<S3Reservation>(f.buyer, '/tutoring/reservations/' + id)).status)
    .toBe('CONFIRMED');
  await expect(f.buyer.getByText('Confirmado', { exact: true }).first()).toBeVisible();
  await noOverflow(f.buyer);
});
