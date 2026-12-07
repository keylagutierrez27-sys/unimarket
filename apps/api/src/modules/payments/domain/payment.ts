import { DomainError, requireThat } from '../../../platform/domain/errors';
export type PaymentStatus = 'UNREPORTED' | 'REPORTED' | 'OBSERVED' | 'CONFIRMED';
export type EvidencePurpose = 'PAYMENT_PROOF' | 'REFUND_PROOF' | 'PAYMENT_QR';
export const paymentStatus = (sql: string): PaymentStatus =>
  sql === 'RECEIVED' ? 'CONFIRMED' : (sql as PaymentStatus);
export const canReadInstructions = (status: string, buyer: string, actor: string) =>
  status === 'ACCEPTED' && buyer === actor;
export const canRefund = (status: string, payment: string, amount: number, source: number) =>
  status === 'CANCELLED' &&
  ['REPORTED', 'CONFIRMED'].includes(payment) &&
  Number.isSafeInteger(amount) &&
  amount > 0 &&
  amount <= 100000000 &&
  amount === source;
export function validateReason(reason: string) {
  requireThat(
    reason.trim().length > 0 && reason.length <= 1000,
    'Motivo obligatorio (mÃ¡ximo 1000 caracteres)',
  );
}
export function validateEvidence(size: number, mime: string, purpose: EvidencePurpose) {
  if (size > 5000000) throw new DomainError('FILE_TOO_LARGE', 'MÃ¡ximo 5 MB');
  requireThat(size > 0, 'Archivo vacÃ­o');
  if (
    ![
      'image/jpeg',
      'image/pjpeg',
      'image/png',
      'image/webp',
      ...(purpose === 'PAYMENT_QR' ? [] : ['application/pdf']),
    ].includes(mime)
  )
    throw new DomainError('UNSUPPORTED_FILE', 'Formato de archivo no admitido');
}
