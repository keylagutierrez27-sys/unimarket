import { requireThat } from '../../../platform/domain/errors';
export type AgreementStatus = 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'CANCELLED' | 'COMPLETED';
export type DeliveryStatus = 'PENDING' | 'FULFILLMENT_REPORTED' | 'RECEIPT_CONFIRMED';
export function hasJointAcceptance(
  version: number,
  buyer: string,
  seller: string,
  acceptances: readonly { version: number; userId: string }[],
) {
  return (
    buyer !== seller &&
    [buyer, seller].every((id) => acceptances.some((a) => a.version === version && a.userId === id))
  );
}
export const canComplete = (agreement: string, payment: string, delivery: string) =>
  agreement === 'ACCEPTED' && payment === 'CONFIRMED' && delivery === 'RECEIPT_CONFIRMED';
export const canCancelUnilateral = (agreement: string, payment: string, delivery: string) =>
  ['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(agreement) &&
  payment !== 'CONFIRMED' &&
  delivery === 'PENDING';
export function validateConditions(amount: number, conditions: string, due: number) {
  requireThat(
    Number.isSafeInteger(amount) && amount > 0 && amount <= 100000000,
    'Importe inválido',
  );
  requireThat(conditions.trim().length >= 10 && conditions.length <= 5000, 'Condiciones inválidas');
  requireThat(Number.isSafeInteger(due) && due > 0, 'Fecha inválida');
}
export const deliveryStatus = (
  fulfilled: number | null,
  received: number | null,
): DeliveryStatus =>
  received !== null ? 'RECEIPT_CONFIRMED' : fulfilled !== null ? 'FULFILLMENT_REPORTED' : 'PENDING';

export const canNegotiate = (listingType: string) => listingType === 'SERVICE';
export function directProductTerms(amountCents: number, now: number) {
  const conditions =
    'Compra al precio publicado, sin renegociación. Entrega coordinada en un lugar seguro del campus UNSCH dentro de 7 días desde la solicitud. Pago P2P externo con confirmación manual del vendedor.';
  const dueAt = now + 7 * 86400;
  validateConditions(amountCents, conditions, dueAt);
  return { amountCents, conditions, dueAt };
}
