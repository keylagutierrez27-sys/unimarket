import { requireThat } from '../../../platform/domain/errors';
export const overlap = (a: number, b: number, c: number, d: number) => a < d && c < b;
export function validateSlot(start: number, end: number, now: number) {
  requireThat(
    Number.isInteger(start) && Number.isInteger(end) && start > now && end > start,
    'Horario futuro inválido',
  );
}
export function validateReschedule(i: {
  now: number;
  start: number;
  end: number;
  count: number;
  proposer: string;
  actor: string;
  decision: boolean;
  proposedAt: number;
}) {
  requireThat(i.start - i.proposedAt >= 43200, 'Se requieren al menos 12 horas de anticipación');
  requireThat(i.count < 2, 'Máximo dos reprogramaciones aceptadas');
  requireThat(i.start > i.now && i.end > i.now, 'La sesión debe ser futura');
  if (i.decision)
    requireThat(i.proposer !== i.actor, 'Se requiere consentimiento de la contraparte');
}
export function canRevealAccess(
  r: {
    tutor: string;
    student: string;
    status: string;
    agreement: string;
    payment: string;
    notBefore: number | null;
  },
  actor: string,
  role: string,
  now: number,
  mfa = false,
) {
  return (
    (role === 'STUDENT' || (role === 'ADMIN' && mfa)) &&
    (actor === r.tutor || actor === r.student) &&
    r.status === 'CONFIRMED' &&
    r.agreement === 'ACCEPTED' &&
    r.payment === 'RECEIVED' &&
    (r.notBefore === null || now >= r.notBefore)
  );
}

export function validateOffer(
  course: string,
  topic: string,
  duration: number,
  modalities: readonly string[],
  listingModality: string,
) {
  requireThat(
    course.trim().length > 0 &&
      course.length <= 120 &&
      topic.trim().length > 0 &&
      topic.length <= 300,
    'Datos académicos obligatorios',
  );
  requireThat(Number.isInteger(duration) && duration > 0, 'Duración positiva obligatoria');
  requireThat(
    modalities.length >= 1 &&
      modalities.length <= 2 &&
      new Set(modalities).size === modalities.length &&
      modalities.every(
        (m) =>
          ['ONLINE', 'IN_PERSON'].includes(m) &&
          (listingModality === 'BOTH' || listingModality === m),
      ),
    'Modalidades incompatibles',
  );
}

export function tutoringSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
