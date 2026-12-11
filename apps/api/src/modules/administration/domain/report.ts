import { requireThat } from '../../../platform/domain/errors';
export const reportKinds = ['agreements', 'payments', 'tutoring', 'incidents', 'audit'] as const;
export function validateWorkbookBudget(rows: number[], cells: number) {
  requireThat(
    rows.reduce((a, b) => a + b, 0) <= 5000 && cells <= 100000,
    'El reporte supera el presupuesto; reduzca el rango',
  );
}
