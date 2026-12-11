import type { ReportProjection } from '../../../platform/infrastructure/report-projection';
export const agreementsReportProjection = (
  from: number,
  to: number,
  cutoff: number,
): ReportProjection => ({
  columns: [
    'Acuerdo ID',
    'Publicación ID',
    'Categoría ID',
    'Categoría',
    'Facultad actual ID',
    'Facultad actual',
    'Estado de acuerdo',
    'Versión de condiciones',
    'Monto acordado en céntimos',
    'Estado de pago',
    'Estado de entrega',
    'Creación UTC',
    'Actualización UTC',
  ],
  query: `SELECT a.id,a.listing_id,l.category_id,c.name AS category,f.id AS faculty_id,f.name AS faculty,a.status,a.current_version,v.amount_cents,p.status AS payment_status,CASE WHEN d.received_at IS NOT NULL THEN 'RECEIPT_CONFIRMED' WHEN d.fulfilled_at IS NOT NULL THEN 'FULFILLMENT_REPORTED' ELSE 'PENDING' END AS delivery_status,a.created_at,a.updated_at FROM agreements_agreements a JOIN catalog_listings l ON l.id=a.listing_id JOIN catalog_categories c ON c.id=l.category_id LEFT JOIN users_profiles u ON u.user_id=a.seller_id LEFT JOIN users_schools sc ON sc.id=u.school_id LEFT JOIN users_faculties f ON f.id=sc.faculty_id JOIN agreements_versions v ON v.agreement_id=a.id AND v.version=a.current_version LEFT JOIN payments_records p ON p.agreement_id=a.id LEFT JOIN agreements_deliveries d ON d.agreement_id=a.id WHERE a.created_at>=? AND a.created_at<?`,
  values: [from, to],
});
