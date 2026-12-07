import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
it('nuevas mutaciones exigen Origin, CSRF, idempotencia y no admiten actor inyectado', async () => {
  const f = await slice2Fixture();
  const body = { listingId: f.listingId };
  const send = (origin: string, csrf?: string, key?: string) =>
    f.app.fetch(
      new Request(f.bindings.APP_ORIGIN + '/api/v1/requests', {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: f.buyer.cookie,
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
          ...(key ? { 'Idempotency-Key': key } : {}),
        },
        body: JSON.stringify(body),
      }),
      f.bindings,
    );
  expect((await send('https://foreign.invalid', f.buyer.csrf, crypto.randomUUID())).status).toBe(
    403,
  );
  expect((await send(f.bindings.APP_ORIGIN, undefined, crypto.randomUUID())).status).toBe(403);
  expect((await send(f.bindings.APP_ORIGIN, f.buyer.csrf)).status).toBe(422);
  expect((await f.call('/requests', f.buyer, { ...body, buyerId: f.seller.id })).status).toBe(422);
  expect((await f.request('/me', 'GET', undefined, f.buyer)).status).toBe(200);
});
it('sesión revocada y cuenta restringida no recuperan resultados idempotentes', async () => {
  const f = await slice2Fixture(),
    a = await f.get(),
    key = crypto.randomUUID(),
    body = { expectedVersion: a.version, versionNumber: 1 };
  await f.json(await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key));
  await f.request('/auth/logout', 'POST', {}, f.buyer);
  expect((await f.call('/agreements/' + a.id + '/acceptances', f.buyer, body, key)).status).toBe(
    401,
  );
  await f.bindings.DB.prepare('UPDATE users_accounts SET enabled=0 WHERE id=?')
    .bind(f.seller.id)
    .run();
  expect((await f.request('/agreements/' + a.id, 'GET', undefined, f.seller)).ok).toBe(false);
});
