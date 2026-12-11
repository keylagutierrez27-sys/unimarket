import { requireThat } from '../../../platform/domain/errors';
import { reportKinds } from './report';
export function validateReportCriteria(
  kind: string,
  from: string,
  to: string,
  category?: string,
  faculty?: string,
) {
  requireThat(
    reportKinds.includes(kind as (typeof reportKinds)[number]),
    'Tipo de reporte inválido',
  );
  const start = Math.floor(Date.parse(from) / 1000),
    end = Math.floor(Date.parse(to) / 1000);
  requireThat(
    Number.isInteger(start) && Number.isInteger(end) && end > start,
    'Rango de reporte inválido',
  );
  requireThat(
    kind !== 'audit' || (!category && !faculty),
    'Auditoría no admite filtros de categoría o facultad',
  );
  return { start, end, facultyAttribution: 'CURRENT' as const };
}
