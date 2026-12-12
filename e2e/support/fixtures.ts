import { test as base, expect, type Page } from '@playwright/test';
import { getPlatformProxy } from 'wrangler';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Bindings } from '../../apps/api/src/platform/bindings';
import { WebCryptoSecurity } from '../../apps/api/src/modules/users/infrastructure/web-crypto-security';
export const password = 'Synthetic test password 123';
export const image = {
  name: 'book.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    JSON.parse(readFileSync(resolve('apps/api/tests/fixtures/valid-images.json'), 'utf8'))[
      'image/png'
    ],
    'base64',
  ),
};
type Local = {
  env: Bindings;
  security: WebCryptoSecurity;
  mail(email: string, path: string): Promise<string>;
  seed(): Promise<{ email: string; id: string }>;
};
export const test = base.extend<{ resetAbuseWindow: void }, { local: Local }>({
  resetAbuseWindow: [
    async ({ local }, use) => {
      await retryBusy(() => local.env.DB.prepare('DELETE FROM users_rate_limits').run());
      await use(undefined);
    },
    { auto: true },
  ],
  local: [
    async ({}, use) => {
      const proxy = await getPlatformProxy<Bindings>({
        configPath: resolve('apps/api/wrangler.toml'),
        remoteBindings: false,
        persist: { path: resolve('apps/api/.wrangler/e2e/v3') },
      });
      const security = new WebCryptoSecurity(proxy.env);
      await use({
        env: proxy.env,
        security,
        async mail(email, path) {
          const rows = await proxy.env.DB.prepare(
            'SELECT encrypted_payload FROM notifications_email_tasks ORDER BY rowid DESC',
          ).all<{ encrypted_payload: string }>();
          for (const row of rows.results) {
            const payload = JSON.parse(await security.decrypt(row.encrypted_payload));
            if (
              payload.to === email &&
              typeof payload.url === 'string' &&
              new URL(payload.url).pathname === path
            )
              return payload.url;
          }
          throw new Error('No se encontró el correo sintético esperado');
        },
        async seed() {
          const id = crypto.randomUUID(),
            email = `e2e-${id}@unsch.edu.pe`,
            now = Math.floor(Date.now() / 1000),
            c = await security.credential(password);
          await retryBusy(() =>
            proxy.env.DB.batch([
              proxy.env.DB.prepare(
                'INSERT INTO users_accounts(id,email,password_hash,password_salt,password_iterations,password_pepper_version,verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
              ).bind(id, email, c.hash, c.salt, c.iterations, c.pepperVersion, now, now, now),
              proxy.env.DB.prepare(
                "INSERT INTO users_profiles(user_id,display_name,updated_at) VALUES(?,'Estudiante de prueba',?)",
              ).bind(id, now),
            ]),
          );
          return { email, id };
        },
      });
      await proxy.dispose();
    },
    { scope: 'worker' },
  ],
});
export async function login(page: Page, email: string, pw = password) {
  await page.goto('/login');
  await page.getByLabel('Correo institucional', { exact: true }).fill(email);
  await page.getByLabel('Contraseña', { exact: true }).fill(pw);
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mis publicaciones', exact: true })).toBeVisible({
    timeout: 15000,
  });
}
export async function product(page: Page, title: string) {
  await page.goto('/mis-publicaciones/nueva');
  await page.getByLabel('Título', { exact: true }).fill(title);
  await page
    .getByLabel('Descripción', { exact: true })
    .fill('Libro universitario en buen estado para compartir.');
  await page.getByRole('combobox', { name: 'Categoría', exact: true }).selectOption('cat-libros');
  await page.getByLabel('Precio (S/)', { exact: true }).fill('25.50');
  await page.getByLabel('Imágenes de la publicación', { exact: true }).setInputFiles(image);
  await expect(page.getByRole('button', { name: 'Publicar oferta', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Publicar oferta', exact: true }).click();
  await expect(page.getByText('Publicación creada.', { exact: true })).toBeVisible();
}
export { expect };

// Independent local Worker connections can briefly hold SQLite's write lock.
async function retryBusy<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      if (!String(error).includes('SQLITE_BUSY') || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
  }
}
