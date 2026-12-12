import { test, expect, api, adminLogin, noOverflow } from './support/slice3';
test('US7 ADMIN modera publicación/cuenta y gestiona categorías con motivo', async ({
  operation: f,
  local,
  browser,
}) => {
  const name = 'Alumno ' + crypto.randomUUID().slice(0, 8);
  await local.env.DB.prepare('UPDATE users_profiles SET display_name=? WHERE user_id=?')
    .bind(name, f.buyerId)
    .run();
  const ctx = await browser.newContext({
      baseURL: 'http://127.0.0.1:5189',
      viewport: f.buyer.viewportSize(),
    }),
    admin = await ctx.newPage();
  try {
    await adminLogin(admin, local);
    await admin.goto('/administracion?tab=users');
    await admin.getByLabel('Buscar cuentas').fill(name);
    await admin.getByRole('button', { name: 'Buscar', exact: true }).click();
    await admin.getByRole('button', { name: 'Suspender cuenta' }).click();
    await admin.getByLabel('Motivo de moderación').fill('Prueba de suspensión documentada.');
    await admin.getByLabel('Confirmo la intervención y su impacto').check();
    await admin.getByRole('button', { name: 'Confirmar suspensión' }).click();
    await expect
      .poll(
        async () =>
          !!(
            await local.env.DB.prepare('SELECT enabled FROM users_accounts WHERE id=?')
              .bind(f.buyerId)
              .first<{ enabled: number }>()
          )?.enabled,
      )
      .toBe(false);
    expect((await f.buyer.request.get('/api/v1/me')).status()).toBeGreaterThanOrEqual(401);
    await admin.goto('/administracion?tab=categories');
    const category = 'Categoría ' + crypto.randomUUID().slice(0, 8);
    await admin.getByLabel('Nombre de categoría').fill(category);
    await admin.getByLabel('Motivo de cambio de categoría').fill('Alta de categoría sintética.');
    await admin.getByRole('button', { name: 'Guardar categoría' }).click();
    await expect(
      admin.getByRole('button', { name: 'Editar ' + category, exact: true }),
    ).toBeVisible();
    await admin.getByRole('button', { name: 'Editar ' + category, exact: true }).click();
    const edit = admin
      .locator('form')
      .filter({ has: admin.getByRole('heading', { name: 'Editar categoría', exact: true }) });
    await edit.getByLabel('Motivo de cambio de categoría').fill('Baja lógica documentada.');
    await edit.getByRole('button', { name: 'Desactivar categoría' }).click();
    await expect
      .poll(async () => {
        const c = await api<{ items: { name: string; active: boolean }[] }>(
          admin,
          '/admin/categories',
        );
        return c.items.find((c) => c.name === category)?.active;
      })
      .toBe(false);
    await noOverflow(admin);
  } finally {
    await ctx.close();
  }
});
