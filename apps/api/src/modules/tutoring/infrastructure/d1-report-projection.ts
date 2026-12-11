import type { ReportProjection } from '../../../platform/infrastructure/report-projection';
export const tutoringReportProjection = (
  from: number,
  to: number,
  cutoff: number,
): ReportProjection => ({
  columns: [
    'Reserva ID',
    'Acuerdo ID',
    'Publicación ID',
    'Tutor ID',
    'Estudiante ID',
    'Curso',
    'Escuela ID',
    'Categoría ID',
    'Categoría',
    'Facultad actual ID',
    'Facultad actual',
    'Inicio UTC',
    'Fin UTC',
    'Modalidad',
    'Estado de reserva',
    'Reprogramaciones aceptadas',
    'Resultado confirmación',
  ],
  query: `SELECT r.id,r.agreement_id,r.listing_id,r.tutor_id,r.student_id,o.course,o.school_id,l.category_id,c.name AS category,f.id AS faculty_id,f.name AS faculty,r.starts_at,r.ends_at,r.modality,r.status,r.reschedule_count,r.last_confirmation_code FROM tutoring_reservations r JOIN tutoring_offers o ON o.listing_id=r.listing_id JOIN catalog_listings l ON l.id=r.listing_id JOIN catalog_categories c ON c.id=l.category_id LEFT JOIN users_profiles u ON u.user_id=r.tutor_id LEFT JOIN users_schools sc ON sc.id=u.school_id LEFT JOIN users_faculties f ON f.id=sc.faculty_id WHERE r.starts_at>=? AND r.starts_at<?`,
  values: [from, to],
});
