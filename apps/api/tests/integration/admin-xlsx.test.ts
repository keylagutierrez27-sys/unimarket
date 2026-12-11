import { it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  XlsxExporter,
  workbookRows,
} from '../../src/modules/administration/infrastructure/xlsx-exporter';
import type { ReportSnapshot } from '../../src/modules/administration/application/ports';
const sample: ReportSnapshot = {
  kind: 'agreements',
  asOf: 1800000000,
  revision: 1,
  columns: ['Texto', 'Monto en céntimos', 'Legado'],
  rows: [
    ['=1+1', 1000, null],
    ['+SUM(A1)', 200, null],
    ['@texto', null, 'Tutoría'],
    ['\ttabulación', 0, null],
  ],
  criteria: { from: '2026-01-01T00:00:00Z' },
  fingerprint: 'synthetic',
};
it('produces real OOXML with typed numbers, accents, explicit strings and no formulas/links', () => {
  const bytes = new XlsxExporter().export(sample);
  const book = XLSX.read(bytes, { type: 'array', cellFormula: true, cellStyles: true });
  expect(book.SheetNames).toEqual(['Datos', 'Resumen', 'Criterios']);
  for (const sheet of Object.values(book.Sheets))
    for (const [key, value] of Object.entries(sheet)) {
      if (key.startsWith('!')) continue;
      const cell = value as XLSX.CellObject;
      expect(cell.f).toBeUndefined();
      expect(cell.F).toBeUndefined();
      expect(cell.l).toBeUndefined();
    }
  expect(book.Sheets.Datos?.A2?.t).toBe('s');
  expect(book.Sheets.Datos?.B2?.t).toBe('n');
  expect(book.Sheets.Datos?.C4?.v).toBe('Tutoría');
  expect(book.Sheets.Datos?.['!autofilter']).toBeDefined();
});
it('enforces aggregate row/cell budgets, including headers, criteria and summary', () => {
  const rows = Array.from({ length: 4986 }, (_, i) => ['Fila ' + i, 100, null]);
  const boundary = { ...sample, rows };
  expect(workbookRows(boundary).reduce((n, s) => n + s.rows.length, 0)).toBe(4999);
  expect(new XlsxExporter().export(boundary).length).toBeGreaterThan(1000);
  expect(() =>
    new XlsxExporter().export({ ...sample, rows: [...rows, ...rows.slice(0, 2)] }),
  ).toThrow();
  const wide = {
    ...sample,
    columns: Array.from({ length: 101 }, (_, i) => 'C' + i),
    rows: Array.from({ length: 1000 }, () => Array.from({ length: 101 }, () => 1)),
  };
  expect(() => new XlsxExporter().export(wide)).toThrow();
});
