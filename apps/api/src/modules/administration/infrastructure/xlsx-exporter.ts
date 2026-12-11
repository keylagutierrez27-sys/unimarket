import * as XLSX from 'xlsx';
import type { ReportExporterPort, ReportSnapshot } from '../application/ports';
import { validateWorkbookBudget } from '../domain/report';
export function workbookRows(s: ReportSnapshot) {
  const criteria = [
    ['Criterio', 'Valor'],
    ['Tipo', s.kind],
    ['Desde UTC', String(s.criteria.from ?? 'TODOS')],
    ['Hasta UTC', String(s.criteria.to ?? 'TODOS')],
    ['Corte UTC', new Date(s.asOf * 1000).toISOString()],
    ['Categoría', String(s.criteria.categoryId ?? 'TODOS')],
    ['Facultad actual', String(s.criteria.facultyId ?? 'TODOS')],
    ['Atribución', 'ACTUAL'],
    ['Fingerprint', s.fingerprint],
    ['Medidas', 'Reportado y confirmado no son aditivos. Reembolsos separados.'],
  ];
  const summary: (string | number | null)[][] = [
    ['Medida', 'Valor'],
    ['Filas de datos', s.rows.length],
  ];
  if (s.reportMetrics) {
    for (const m of s.reportMetrics) {
      summary.push([m.name + (m.state ? ' / ' + m.state : ''), m.count]);
      if (m.amountCents !== null) summary.push([m.name + ' céntimos', m.amountCents]);
    }
  } else if (s.kind === 'payments') {
    const reported = s.rows.filter((r) => r[10] === 'sí'),
      confirmed = s.rows.filter((r) => r[14] === 'sí');
    summary.push(
      ['Pagos reportados (no aditivos)', reported.length],
      ['Monto reportado en céntimos', reported.reduce((n, r) => n + Number(r[8] ?? 0), 0)],
      ['Pagos confirmados (no aditivos)', confirmed.length],
      ['Monto confirmado en céntimos', confirmed.reduce((n, r) => n + Number(r[12] ?? 0), 0)],
      ['Reembolsos separados', (s.refunds ?? []).length],
      ['Monto reembolsos en céntimos', (s.refunds ?? []).reduce((n, r) => n + Number(r[3]), 0)],
    );
  } else {
    const index =
      s.kind === 'agreements' ? 6 : s.kind === 'tutoring' ? 14 : s.kind === 'incidents' ? 3 : -1;
    if (index >= 0 && s.columns.length > index) {
      const groups = new Map<string, number>();
      for (const r of s.rows) {
        const state = String(r[index] ?? 'UNKNOWN');
        groups.set(state, (groups.get(state) ?? 0) + 1);
      }
      for (const [state, count] of groups) summary.push(['Estado ' + state, count]);
    }
  }

  const sheets: { name: string; rows: (string | number | null)[][] }[] = [
    { name: 'Datos', rows: [s.columns, ...s.rows] },
    { name: 'Resumen', rows: summary },
    { name: 'Criterios', rows: criteria },
  ];
  if (s.kind === 'payments')
    sheets.push({
      name: 'Reembolsos',
      rows: [
        [
          'Reembolso ID',
          'Pago ID',
          'Estado',
          'Monto en céntimos',
          'Estado fuente',
          'Revisión fuente',
          'Registro UTC',
          'Recepción UTC',
        ],
        ...(s.refunds ?? []),
      ],
    });
  return sheets;
}
export class XlsxExporter implements ReportExporterPort {
  export(snapshot: ReportSnapshot) {
    const sheets = workbookRows(snapshot);
    validateWorkbookBudget(
      sheets.map((s) => s.rows.length),
      sheets.reduce(
        (n, s) =>
          n + s.rows.reduce((x, r) => x + r.filter((c) => c !== null && c !== '').length, 0),
        0,
      ),
    );
    const book = XLSX.utils.book_new();
    for (const sheet of sheets) {
      const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
      for (const [addr, cell] of Object.entries(ws)) {
        if (addr.startsWith('!')) continue;
        const c = cell as XLSX.CellObject;
        if (typeof c.v === 'string') {
          c.t = 's';
          delete c.f;
          delete c.F;
          delete c.l;
        }
      }
      ws['!autofilter'] = { ref: ws['!ref']! };
      XLSX.utils.book_append_sheet(book, ws, sheet.name);
    }
    return new Uint8Array(XLSX.write(book, { bookType: 'xlsx', type: 'array', compression: true }));
  }
}
