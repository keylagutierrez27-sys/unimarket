import type { ReportProjection } from '../../../platform/infrastructure/report-projection';
export const auditReportProjection = (
  from: number,
  to: number,
  cutoff: number,
): ReportProjection => ({
  columns: [
    'Entrada ID',
    'Actor ID',
    'Acción',
    'Tipo entidad',
    'Entidad ID',
    'Fecha UTC',
    'Resultado',
    'Motivo',
  ],
  query: `SELECT id,actor_id,action,entity_type,entity_id,created_at,json_extract(metadata_json,'$.result') AS result,CASE WHEN action IN ('S3.moderateListing','S3.moderateStudentAccount','S3.createCategory','S3.updateCategory','S3.deactivateCategory','S3.retryFailedEmailTask') THEN json_extract(metadata_json,'$.reason') ELSE NULL END AS reason FROM administration_audit_entries WHERE created_at>=? AND created_at<? AND rowid<=?`,
  values: [from, to, cutoff],
});
