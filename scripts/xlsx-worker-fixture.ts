// Local validation only. Never mounted in the application.
import { XlsxExporter } from '../apps/api/src/modules/administration/infrastructure/xlsx-exporter';
export default {
  fetch() {
    const bytes = new XlsxExporter().export({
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
    });
    return new Response(bytes, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    });
  },
};
