import type { ReportProjection } from '../../../platform/infrastructure/report-projection';
export const incidentsReportProjection = (
  from: number,
  to: number,
  cutoff: number,
): ReportProjection => ({
  columns: [
    'Incidencia ID',
    'Tipo objetivo',
    'Objetivo ID',
    'Estado',
    'Scope',
    'Creación UTC',
    'Resolución UTC',
    'Evidencias',
    'Resoluciones',
  ],
  query: `SELECT i.id,CASE WHEN i.target_agreement_id IS NOT NULL THEN 'AGREEMENT' WHEN i.target_listing_id IS NOT NULL THEN 'LISTING' ELSE 'USER' END AS target_type,COALESCE(i.target_agreement_id,i.target_listing_id,i.target_user_id) AS target_id,i.status,i.access_scope,i.created_at,i.resolved_at,(SELECT count(*) FROM trust_incident_evidence e WHERE e.incident_id=i.id) AS evidence_count,(SELECT count(*) FROM trust_incident_resolutions r WHERE r.incident_id=i.id) AS resolution_count,l.category_id,f.id AS faculty_id FROM trust_incidents i LEFT JOIN agreements_agreements a ON a.id=i.target_agreement_id LEFT JOIN catalog_listings l ON l.id=COALESCE(i.target_listing_id,a.listing_id) LEFT JOIN users_profiles u ON u.user_id=COALESCE(a.seller_id,l.owner_id,i.target_user_id) LEFT JOIN users_schools sc ON sc.id=u.school_id LEFT JOIN users_faculties f ON f.id=sc.faculty_id WHERE i.created_at>=? AND i.created_at<?`,
  values: [from, to],
});
