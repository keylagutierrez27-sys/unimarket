import { test, expect, api, school, lima, noOverflow } from './support/slice3';
import { login } from './support/fixtures';
test('US1 oferta especializada y disponibilidad adyacente; visitante consulta tutoría', async ({
  page,
  local,
}) => {
  const account = await local.seed();
  await login(page, account.email);
  const title = 'Tutoría UI ' + crypto.randomUUID().slice(0, 8),
    l = await api<{ listing: { id: string } }>(page, '/me/listings', {
      type: 'SERVICE',
      title,
      description: 'Apoyo universitario de cálculo y álgebra.',
      categoryId: 'cat-tutorias',
      pricingMode: 'FIXED',
      priceCents: 1000,
      serviceKind: 'TUTORING',
      modality: 'ONLINE',
      imageIds: [],
    });
  await page.goto('/mis-tutorias');
  await page.getByLabel('Curso', { exact: true }).fill('Cálculo UI');
  await page.getByLabel('Tema', { exact: true }).fill('Integrales y derivadas');
  await page.getByLabel('Escuela de la tutoría').selectOption(await school(local));
  await page.getByRole('button', { name: 'Guardar oferta académica' }).click();
  await expect
    .poll(
      async () => (await api<{ course: string }>(page, '/tutoring/offers/' + l.listing.id)).course,
    )
    .toBe('Cálculo UI');
  const start = Date.now() + 4 * 86400000;
  await page.getByLabel('Inicio del bloque').fill(lima(start));
  await page.getByLabel('Fin del bloque').fill(lima(start + 3600000));
  await page.getByRole('button', { name: 'Agregar disponibilidad' }).click();
  await expect(page.getByRole('button', { name: 'Desactivar bloque' })).toHaveCount(1);
  await page.getByLabel('Inicio del bloque').fill(lima(start + 1800000));
  await page.getByLabel('Fin del bloque').fill(lima(start + 5400000));
  await page.getByRole('button', { name: 'Agregar disponibilidad' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Inicio del bloque')).toHaveValue(lima(start + 1800000));
  await page.getByLabel('Inicio del bloque').fill(lima(start + 3600000));
  await page.getByLabel('Fin del bloque').fill(lima(start + 7200000));
  await page.getByRole('button', { name: 'Agregar disponibilidad' }).click();
  await expect(page.getByRole('button', { name: 'Desactivar bloque' })).toHaveCount(2);
  await page.goto('/tutorias?q=' + encodeURIComponent(title));
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await noOverflow(page);
  await page.goto('/tutorias/ofertas/' + l.listing.id);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});
