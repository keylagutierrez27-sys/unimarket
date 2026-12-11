import { requireThat } from '../../../platform/domain/errors';
export function validateReview(status: string, rating: number, comment: string) {
  requireThat(status === 'COMPLETED', 'El acuerdo debe estar completado');
  requireThat(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'Calificación entre 1 y 5');
  requireThat(comment.trim().length > 0 && comment.length <= 2000, 'Comentario obligatorio');
}
export function canReadIncident(
  r: { reporter: string; buyer: string; seller: string; scope: string },
  actor: string,
  assignedAdmin: boolean,
) {
  return (
    assignedAdmin ||
    actor === r.reporter ||
    (r.scope === 'AGREEMENT_PARTIES' && (actor === r.buyer || actor === r.seller))
  );
}
export function validateEvidenceFile(size: number, mime: string, count: number) {
  requireThat(size >= 1 && size <= 5000000, 'Máximo 5 MB');
  requireThat(
    ['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mime),
    'Formato no permitido',
  );
  requireThat(count < 5, 'Máximo cinco evidencias');
}

export function validateIncidentAgreement(status: string) {
  requireThat(
    ['ACCEPTED', 'CANCELLED', 'COMPLETED'].includes(status),
    'El acuerdo no admite incidentes',
  );
}
