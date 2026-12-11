export interface ReportProjection {
  columns: string[];
  query: string;
  values: (string | number | null)[];
}
export type ReportProjectionFactory = (
  from: number,
  to: number,
  auditCutoff: number,
) => ReportProjection;
