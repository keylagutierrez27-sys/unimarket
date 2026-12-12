import { test, expect, api, noOverflow } from './support/slice3';
test('US6 campana, bandeja y marcado individual/masivo sin correo real', async ({
  operation: f,
  local,
}) => {
  await f.accept();
  await expect
    .poll(
      async () =>
        (await local.env.DB.prepare(
          "SELECT count(*) AS count FROM notifications_email_tasks WHERE user_id IN (?,?) AND template='BUSINESS_NOTIFICATION' AND delivery_mode='TEST' AND status='SENT' AND simulated_at IS NOT NULL",
        )
          .bind(f.buyerId, f.sellerId)
          .first<{ count: number }>())!.count,
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);
  const notices = await api<{ items: { id: string }[] }>(f.buyer, '/me/notifications');
  const sellerSession = await (await f.seller.request.get('/api/v1/auth/session')).json();
  const forbidden = await f.seller.request.post(
    '/api/v1/me/notifications/' + notices.items[0]!.id + '/read',
    {
      headers: {
        Origin: 'http://127.0.0.1:5189',
        'X-CSRF-Token': sellerSession.csrfToken,
        'Idempotency-Key': crypto.randomUUID(),
      },
      data: {},
    },
  );
  expect(forbidden.status()).toBe(403);
  expect((await forbidden.json()).error.code).toBe('FORBIDDEN');
  await f.buyer.goto('/notificaciones');
  await expect(f.buyer.getByRole('heading', { name: 'Centro de notificaciones' })).toBeVisible();
  await expect(f.buyer.getByRole('link', { name: /Notificaciones: [1-9]/ })).toBeVisible();
  await noOverflow(f.buyer);
  const first = f.buyer.getByRole('button', { name: 'Marcar como leída', exact: true }).first();
  await first.click();
  await f.buyer
    .getByRole('button', { name: 'Marcar todas hasta la fecha visible como leídas' })
    .click();
  await expect
    .poll(
      async () =>
        (await (await f.buyer.request.get('/api/v1/me/notifications/unread-count')).json()).count,
    )
    .toBe(0);
  await noOverflow(f.buyer);
  await f.buyer.screenshot({
    path: test.info().outputPath('slice3-notifications.png'),
    fullPage: true,
  });
});
