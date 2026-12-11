import { it, expect } from 'vitest';
import { slice3Fixture } from '../support/slice3-fixture';
import { DashboardSchema } from '@unimarket/contracts/slice3';
it('counts the entire operational cohort even when XLSX export exceeds the 5000-row budget', async () => {
  const f = await slice3Fixture(),
    db = f.bindings.DB;
  await db
    .prepare(
      "WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<5002) INSERT INTO trust_incidents(id,reporter_id,target_user_id,reason,created_at) SELECT printf('%08x-0000-4000-8000-000000000001',n),?,?,'Synthetic report cohort',? FROM seq",
    )
    .bind(f.buyer.id, f.seller.id, f.now())
    .run();
  const range =
    'from=' +
    encodeURIComponent(new Date((f.now() - 3600) * 1000).toISOString()) +
    '&to=' +
    encodeURIComponent(new Date((f.now() + 3600) * 1000).toISOString());
  const dashboard = DashboardSchema.parse(
    await f.json(await f.request('/admin/dashboard?' + range, 'GET', undefined, f.admin)),
  );
  expect(
    dashboard.metrics.find((m) => m.name === 'incidents.count' && m.state === 'OPEN')?.count,
  ).toBe(5002);
  const preview = dashboard.reports.find((r) => r.kind === 'incidents')!;
  expect(preview.rowCount).toBeGreaterThan(5002);
  expect(preview.exportable).toBe(false);
  expect(
    (
      await f.request(
        '/admin/reports/incidents/export.xlsx?' +
          range +
          '&fingerprint=' +
          encodeURIComponent(preview.fingerprint),
        'GET',
        undefined,
        f.admin,
      )
    ).status,
  ).toBe(422);
  const simple = await f.request(
    '/admin/dashboard?' + range + '&categoryId=cat-libros',
    'GET',
    undefined,
    f.admin,
  );
  const filtered = DashboardSchema.parse(await f.json(simple));
  expect(filtered.reports.some((r) => r.kind === 'audit')).toBe(false);
  const agreementPreview = dashboard.reports.find((r) => r.kind === 'agreements')!;
  await f.json(
    await f.call('/admin/categories', f.admin, {
      name: 'Cambio después de preview',
      listingType: 'PRODUCT',
      reason: 'Cambio de catálogo',
    }),
    201,
  );
  expect(
    (
      await f.request(
        '/admin/reports/agreements/export.xlsx?' +
          range +
          '&fingerprint=' +
          encodeURIComponent(agreementPreview.fingerprint),
        'GET',
        undefined,
        f.admin,
      )
    ).status,
  ).toBe(409);
}, 60000);
