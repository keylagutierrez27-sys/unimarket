import { it, expect } from 'vitest';
import { slice2Fixture } from '../support/slice2-fixture';
it('paginas de historia con igual fecha son estables, propias y sin detalles financieros', async () => {
  const f = await slice2Fixture();
  await f.accept();
  await f.details();
  // Await responses explicitly; do not let an unawaited fetch hide authorization errors.
  const page = async (n: number) =>
    f.json<{ items: { id: string }[]; pagination: { total: number } }>(
      await f.request(
        '/agreements/' + f.agreementId + '/history?pageSize=1&page=' + n,
        'GET',
        undefined,
        f.buyer,
      ),
    );
  const first = await page(1),
    second = await page(2);
  expect(first.items).toHaveLength(1);
  expect(second.items).toHaveLength(1);
  expect(first.items[0].id).not.toBe(second.items[0].id);
  expect(await page(1)).toEqual(first);
  expect(JSON.stringify(first)).not.toMatch(/destination|objectKey|999888777/);
  const inbox = await f.json<{ items: { id: string }[]; pagination: { total: number } }>(
    await f.request('/agreements?role=buyer&pageSize=1', 'GET', undefined, f.buyer),
  );
  expect(inbox.items[0].id).toBe(f.agreementId);
  expect(inbox.pagination.total).toBe(1);
  const wrong = await f.json<{ items: unknown[] }>(
    await f.request('/agreements?role=seller', 'GET', undefined, f.buyer),
  );
  expect(wrong.items).toEqual([]);
});
