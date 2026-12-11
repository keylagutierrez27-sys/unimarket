import type { ReportProjection } from '../../../platform/infrastructure/report-projection';
export const paymentsReportProjection = (
  from: number,
  to: number,
  cutoff: number,
): ReportProjection => ({
  columns: [
    'Pago ID',
    'Acuerdo ID',
    'Categoría ID',
    'Categoría',
    'Facultad actual ID',
    'Facultad actual',
    'Estado de pago',
    'Revisión reportada',
    'Monto reportado en céntimos',
    'Reporte UTC',
    'Reportado en período',
    'Revisión confirmada',
    'Monto confirmado en céntimos',
    'Recepción UTC',
    'Confirmado en período',
    'Reembolso',
    'Origen legado no disponible',
  ],
  query: `SELECT p.id,p.agreement_id,l.category_id,c.name AS category,f.id AS faculty_id,f.name AS faculty,p.status,r.report_version,r.amount_cents,r.created_at AS reported_at,CASE WHEN r.created_at>=? AND r.created_at<? THEN 'sí' ELSE 'no' END AS reported_in_period,p.confirmed_report_version,cr.amount_cents AS confirmed_amount,p.received_at,CASE WHEN p.received_at>=? AND p.received_at<? THEN 'sí' ELSE 'no' END AS confirmed_in_period,CASE WHEN rf.status='CONFIRMED' THEN 'REFUNDED' ELSE rf.status END AS refund_status,CASE WHEN p.status='RECEIVED' AND p.confirmed_report_version IS NULL THEN 'sí' ELSE 'no' END AS legacy_missing FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id JOIN catalog_listings l ON l.id=a.listing_id JOIN catalog_categories c ON c.id=l.category_id LEFT JOIN users_profiles u ON u.user_id=a.seller_id LEFT JOIN users_schools sc ON sc.id=u.school_id LEFT JOIN users_faculties f ON f.id=sc.faculty_id LEFT JOIN payments_reports r ON r.payment_id=p.id AND r.report_version=(SELECT max(report_version) FROM payments_reports WHERE payment_id=p.id) LEFT JOIN payments_reports cr ON cr.payment_id=p.id AND cr.report_version=p.confirmed_report_version LEFT JOIN payments_refunds rf ON rf.payment_id=p.id WHERE ((r.created_at>=? AND r.created_at<?) OR (p.received_at>=? AND p.received_at<?))`,
  values: [from, to, from, to, from, to, from, to],
});

export const refundReportQuery = `SELECT rf.id,rf.payment_id,CASE WHEN rf.status='CONFIRMED' THEN 'REFUNDED' ELSE rf.status END AS status,rf.amount_cents,rf.source_payment_status,rf.source_report_version,rf.created_at,rf.confirmed_at FROM payments_refunds rf JOIN payments_records pr ON pr.id=rf.payment_id JOIN agreements_agreements ag ON ag.id=pr.agreement_id JOIN catalog_listings l ON l.id=ag.listing_id LEFT JOIN users_profiles u ON u.user_id=ag.seller_id LEFT JOIN users_schools sc ON sc.id=u.school_id LEFT JOIN users_faculties f ON f.id=sc.faculty_id WHERE ((rf.created_at>=? AND rf.created_at<?) OR (rf.confirmed_at>=? AND rf.confirmed_at<?)) AND (? IS NULL OR l.category_id=?) AND (? IS NULL OR COALESCE(f.id,'UNKNOWN')=?)`;
