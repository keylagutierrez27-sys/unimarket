import type { Page } from '@playwright/test';
import { test as base, expect, login, image } from './fixtures';
import type {
  S2Agreement,
  S2MutationResult,
  S2FinancialMedia,
} from '../../packages/contracts/src/operations';
export async function api<T>(
  page: Page,
  path: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const session = await (await page.request.get('/api/v1/auth/session')).json();
  const response = await page.request.fetch('/api/v1' + path, {
    method,
    headers: {
      Origin: 'http://127.0.0.1:5189',
      'X-CSRF-Token': session.csrfToken ?? '',
      'Idempotency-Key': crypto.randomUUID(),
    },
    ...(body !== undefined ? { data: body } : {}),
  });
  expect(response.ok(), method + ' ' + path + ' ' + response.status()).toBe(true);
  return response.status() === 204 ? (undefined as T) : ((await response.json()) as T);
}
export async function stage(
  page: Page,
  purpose: 'PAYMENT_PROOF' | 'REFUND_PROOF' | 'PAYMENT_QR',
  agreementId?: string,
) {
  const session = await (await page.request.get('/api/v1/auth/session')).json();
  const r = await page.request.post('/api/v1/payments/media', {
    headers: {
      Origin: 'http://127.0.0.1:5189',
      'X-CSRF-Token': session.csrfToken,
      'Idempotency-Key': crypto.randomUUID(),
    },
    multipart: { purpose, ...(agreementId ? { agreementId } : {}), file: image },
  });
  expect(r.ok()).toBe(true);
  return (await r.json()) as S2FinancialMedia;
}
type Operation = {
  seller: Page;
  buyer: Page;
  sellerId: string;
  buyerId: string;
  listingId: string;
  requestId: string;
  agreementId: string;
  get(): Promise<S2Agreement>;
  accept(): Promise<void>;
  report(): Promise<void>;
  confirm(): Promise<void>;
};
export const test = base.extend<{
  operation: Operation;
  operationListingType: 'PRODUCT' | 'SERVICE';
}>({
  operationListingType: ['SERVICE', { option: true }],
  operation: async ({ page, browser, local, operationListingType }, use) => {
    const s = await local.seed(),
      b = await local.seed(),
      ctx = await browser.newContext({
        baseURL: 'http://127.0.0.1:5189',
        viewport: page.viewportSize(),
        isMobile: base.info().project.name === 'mobile',
        hasTouch: base.info().project.name === 'mobile',
      }),
      buyer = await ctx.newPage();
    await login(page, s.email);
    await login(buyer, b.email);
    const session = await (await page.request.get('/api/v1/auth/session')).json();
    const upload = await page.request.post('/api/v1/me/media', {
      headers: { Origin: 'http://127.0.0.1:5189', 'X-CSRF-Token': session.csrfToken },
      multipart: { purpose: 'LISTING', file: image },
    });
    expect(upload.ok()).toBe(true);
    const media = await upload.json();
    const l = await api<{ listing: { id: string } }>(page, '/me/listings', {
      type: operationListingType,
      title: 'Libro operación ' + crypto.randomUUID().slice(0, 8),
      description: 'Libro universitario para probar acuerdos.',
      categoryId: operationListingType === 'PRODUCT' ? 'cat-libros' : 'cat-programacion',
      pricingMode: 'FIXED',
      priceCents: 1000,
      ...(operationListingType === 'PRODUCT'
        ? { condition: 'GOOD' }
        : { serviceKind: 'PROGRAMMING', modality: 'ONLINE' }),
      imageIds: [media.mediaId],
    });
    const r = await api<S2MutationResult>(buyer, '/requests', { listingId: l.listing.id });
    await api(page, '/requests/' + r.resource.id + '/decision', {
      expectedVersion: 1,
      decision: 'CONTINUE',
    });
    const a =
      operationListingType === 'PRODUCT'
        ? {
            resource: {
              id: (await api<{ agreementId: string }>(buyer, '/requests/' + r.resource.id))
                .agreementId,
            },
          }
        : await api<S2MutationResult>(page, '/requests/' + r.resource.id + '/agreements', {
            expectedRequestVersion: 2,
            amountCents: 1000,
            conditions: 'Entrega del libro en el campus universitario.',
            dueAt: new Date(Date.now() + 86400000).toISOString(),
          });
    const id = a.resource.id;
    const get = () => api<S2Agreement>(buyer, '/agreements/' + id);
    const op: Operation = {
      seller: page,
      buyer,
      sellerId: s.id,
      buyerId: b.id,
      listingId: l.listing.id,
      requestId: r.resource.id,
      agreementId: id,
      get,
      async accept() {
        let a = await get();
        if (a.status === 'ACCEPTED') return;
        await api(buyer, '/agreements/' + id + '/acceptances', {
          expectedVersion: a.version,
          versionNumber: a.currentVersionNumber,
        });
        a = await get();
        await api(page, '/agreements/' + id + '/acceptances', {
          expectedVersion: a.version,
          versionNumber: a.currentVersionNumber,
        });
      },
      async report() {
        const d = await api<S2MutationResult>(page, '/me/payment-details', {
            method: 'YAPE',
            holderName: 'Titular sintético',
            destination: '999888777',
            qrMediaId: null,
          }),
          proof = await stage(buyer, 'PAYMENT_PROOF', id),
          a = await get();
        await api(buyer, '/agreements/' + id + '/payment-reports', {
          expectedVersion: a.version,
          expectedPaymentVersion: a.payment.version,
          expectedReportVersion: a.payment.currentReportVersion,
          paymentDetailsId: d.resource.id,
          expectedDetailsVersion: 1,
          amountCents: 1000,
          paidAt: new Date().toISOString(),
          evidenceId: proof.mediaId,
          ...(a.payment.status === 'OBSERVED'
            ? { clarification: 'Se corrige el reporte de pago.' }
            : {}),
        });
      },
      async confirm() {
        const a = await get();
        await api(page, '/payments/' + a.payment.id + '/confirmation', {
          expectedVersion: a.version,
          expectedPaymentVersion: a.payment.version,
          expectedReportVersion: a.payment.currentReportVersion,
        });
      },
    };
    try {
      await use(op);
    } finally {
      await ctx.close();
    }
  },
});
export async function openAgreement(page: Page, id: string) {
  await page.goto('/acuerdos/' + id);
  await expect(page.getByRole('heading', { name: 'Seguimiento del acuerdo' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Etapas de la operación' })).toBeVisible();
}
export async function uploadProof(page: Page, file = image) {
  await page.getByLabel('Comprobante privado', { exact: true }).setInputFiles(file);
  await page.getByRole('button', { name: 'Subir archivo privado', exact: true }).click();
  await expect(page.getByText('Archivo privado adjuntado.', { exact: true })).toBeVisible();
}
export async function reportUI(page: Page, clarification = false, file = image) {
  await page.getByLabel('Medio utilizado').selectOption({ index: 1 });
  await page.getByLabel('Fecha del pago').fill('2026-12-08T10:00');
  if (clarification)
    await page
      .getByLabel('Aclaración', { exact: true })
      .fill('Se adjunta una referencia corregida.');
  await uploadProof(page, file);
  await page
    .getByRole('button', {
      name: clarification ? 'Enviar aclaración' : 'Reportar pago',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('heading', {
      name: clarification ? 'Aclarar pago observado' : 'Reportar pago externo',
      exact: true,
    }),
  ).toHaveCount(0);
}
export { expect };
