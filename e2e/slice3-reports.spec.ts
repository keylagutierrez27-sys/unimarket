import { test, expect, adminLogin, noOverflow } from './support/slice3';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
test('US8 auditoría de solo lectura y descarga Excel válida con openpyxl', async ({
  browser,
  local,
  operation: f,
}, info) => {
  const page = await browser.newPage({
    baseURL: 'http://127.0.0.1:5189',
    viewport: f.seller.viewportSize(),
  });
  try {
    const admin = await adminLogin(page, local);
    await page.goto('/administracion?tab=audit');
    await expect(page.getByRole('heading', { name: 'Auditoría inmutable' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Borrar auditoría|Editar entrada/ })).toHaveCount(
      0,
    );
    await page.goto('/administracion?tab=reports');
    await expect(
      page.getByRole('button', { name: 'Descargar Excel (.xlsx): Acuerdos' }),
    ).toBeEnabled();
    await f.accept();
    await page.getByRole('button', { name: 'Descargar Excel (.xlsx): Acuerdos' }).click();
    await expect(page.getByRole('alert')).toContainText('El reporte cambió');
    const preview = page.waitForResponse((r) => r.url().includes('/admin/dashboard?') && r.ok());
    await page.getByRole('button', { name: 'Actualizar vista previa' }).click();
    await preview;
    const cdp = await page.context().newCDPSession(page);
    const before = await cdp.send('Runtime.getHeapUsage');
    const startedAt = Date.now();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar Excel (.xlsx): Acuerdos' }).click();
    const file = await download,
      path = info.outputPath('acuerdos.xlsx');
    expect(file.suggestedFilename()).toBe('unimarket-agreements.xlsx');
    await file.saveAs(path);
    const output = execFileSync('python', [resolve('scripts/verify-xlsx.py'), path], {
      encoding: 'utf8',
    });
    expect(output).toContain('XLSX');
    const after = await cdp.send('Runtime.getHeapUsage');
    const measures = {
      project: info.project.name,
      wallMs: Date.now() - startedAt,
      browserHeapBeforeBytes: before.usedSize,
      browserHeapAfterBytes: after.usedSize,
      xlsxValidation: output.trim(),
      scope: 'Local browser fixture, not Worker heap or production capacity',
    };
    await info.attach('export-metrics.json', {
      body: Buffer.from(JSON.stringify(measures, null, 2)),
      contentType: 'application/json',
    });
    console.log('Excel fixture metrics: ' + JSON.stringify(measures));
    await cdp.detach();
    await expect(page.getByText('Archivo Excel descargado.')).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    await page.screenshot({ path: info.outputPath('slice3-reports.png'), fullPage: true });
    await noOverflow(page);
    await local.env.DB.prepare(
      'UPDATE users_accounts SET enabled=0,auth_version=auth_version+1 WHERE id=?',
    )
      .bind(admin.id)
      .run();
    await page.getByRole('button', { name: 'Descargar Excel (.xlsx): Acuerdos' }).click();
    await expect(page.getByRole('link', { name: 'Inicia sesión para continuar' })).toBeVisible();
  } finally {
    await page.close();
  }
});
