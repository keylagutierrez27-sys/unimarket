import type { Page } from '@playwright/test';
import { test, expect, api, stage } from './operations';
import { password } from './fixtures';
import { totp } from '../../apps/api/src/modules/users/infrastructure/web-crypto-security';
import type { S2Agreement, S2MutationResult } from '../../packages/contracts/src/operations';
import type { Bindings } from '../../apps/api/src/platform/bindings';
import type { WebCryptoSecurity } from '../../apps/api/src/modules/users/infrastructure/web-crypto-security';
export { test, expect, api };
export const lima = (value: number) => new Date(value - 5 * 3600000).toISOString().slice(0, 16);
export async function tutorOffer(seller: Page, schoolId: string) {
  const title = 'Tutoría ' + crypto.randomUUID().slice(0, 8),
    now = Date.now(),
    start = Math.ceil((now + 3 * 86400000) / 60000) * 60000,
    end = start + 3600000;
  const l = await api<{ listing: { id: string } }>(seller, '/me/listings', {
    type: 'SERVICE',
    title,
    description: 'Tutoría académica de cálculo e integrales.',
    categoryId: 'cat-tutorias',
    pricingMode: 'FIXED',
    priceCents: 1000,
    serviceKind: 'TUTORING',
    modality: 'ONLINE',
    imageIds: [],
  });
  await api(
    seller,
    '/me/tutoring/offers/' + l.listing.id,
    {
      expectedVersion: 0,
      course: 'Cálculo I',
      topic: 'Integrales',
      schoolId,
      durationMinutes: 60,
      allowedModalities: ['ONLINE'],
    },
    'PUT',
  );
  const av = await api<S2MutationResult>(seller, '/me/tutoring/availability', {
    startAt: new Date(start).toISOString(),
    endAt: new Date(end + 3 * 86400000).toISOString(),
  });
  return { listingId: l.listing.id, title, start, end, availabilityId: av.resource.id };
}
export async function tutoringAgreement(
  seller: Page,
  buyer: Page,
  schoolId: string,
  existingOffer?: Awaited<ReturnType<typeof tutorOffer>>,
) {
  const offer = existingOffer ?? (await tutorOffer(seller, schoolId)),
    r = await api<S2MutationResult>(buyer, '/requests', {
      listingId: offer.listingId,
      tutoringSelection: {
        availabilityId: offer.availabilityId,
        startAt: new Date(offer.start).toISOString(),
        endAt: new Date(offer.end).toISOString(),
        modality: 'ONLINE',
      },
    });
  await api(seller, '/requests/' + r.resource.id + '/decision', {
    expectedVersion: 1,
    decision: 'CONTINUE',
  });
  const a = await api<S2MutationResult>(seller, '/requests/' + r.resource.id + '/agreements', {
    expectedRequestVersion: 2,
    amountCents: 1000,
    conditions: 'Tutoría de cálculo durante una hora.',
    dueAt: new Date(offer.end).toISOString(),
  });
  const get = () => api<S2Agreement>(buyer, '/agreements/' + a.resource.id);
  for (const page of [buyer, seller]) {
    const state = await get();
    await api(page, '/agreements/' + a.resource.id + '/acceptances', {
      expectedVersion: state.version,
      versionNumber: state.currentVersionNumber,
    });
  }
  return { ...offer, agreementId: a.resource.id, get };
}
export async function pay(seller: Page, buyer: Page, id: string) {
  const d = await api<S2MutationResult>(seller, '/me/payment-details', {
      method: 'YAPE',
      holderName: 'Titular sintético',
      destination: '999888777',
      qrMediaId: null,
    }),
    proof = await stage(buyer, 'PAYMENT_PROOF', id);
  let a = await api<S2Agreement>(buyer, '/agreements/' + id);
  await api(buyer, '/agreements/' + id + '/payment-reports', {
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: a.payment.currentReportVersion,
    paymentDetailsId: d.resource.id,
    expectedDetailsVersion: 1,
    amountCents: 1000,
    paidAt: new Date().toISOString(),
    evidenceId: proof.mediaId,
  });
  a = await api<S2Agreement>(buyer, '/agreements/' + id);
  await api(seller, '/payments/' + a.payment.id + '/confirmation', {
    expectedVersion: a.version,
    expectedPaymentVersion: a.payment.version,
    expectedReportVersion: a.payment.currentReportVersion,
  });
}
export async function adminLogin(
  page: Page,
  local: {
    env: Bindings;
    security: WebCryptoSecurity;
    seed(): Promise<{ id: string; email: string }>;
  },
) {
  const account = await local.seed(),
    secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    now = Math.floor(Date.now() / 1000);
  await local.env.DB.batch([
    local.env.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?").bind(account.id),
    local.env.DB.prepare(
      'INSERT INTO users_mfa_credentials(user_id,encrypted_secret,key_version,enabled_at) VALUES(?,?,?,?)',
    ).bind(account.id, await local.security.encrypt(secret), local.env.AUTH_DATA_KEY_VERSION, now),
  ]);
  await page.goto('/login');
  await page.getByLabel('Correo institucional', { exact: true }).fill(account.email);
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await page
    .getByLabel('Código de autenticación')
    .fill(await totp(secret, Math.floor(Date.now() / 30000)));
  await page.getByRole('button', { name: 'Verificar código', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mis publicaciones', exact: true })).toBeVisible({
    timeout: 15000,
  });
  return account;
}
export async function school(local: { env: Bindings }) {
  return (await local.env.DB.prepare('SELECT id FROM users_schools LIMIT 1').first<{
    id: string;
  }>())!.id;
}
export async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
}
