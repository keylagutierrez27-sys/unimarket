import { canNegotiate, directProductTerms } from '../../src/modules/agreements/domain/agreement';
import { describe, it, expect } from 'vitest';
import {
  canComplete,
  canCancelUnilateral,
  hasJointAcceptance,
  validateConditions,
} from '../../src/modules/agreements/domain/agreement';
import {
  validateEvidence,
  canReadInstructions,
  canRefund,
} from '../../src/modules/payments/domain/payment';
describe('Slice2 reglas puras', () => {
  it('solo acepta la misma versión vigente, sin borrar las anteriores', () => {
    expect(
      hasJointAcceptance(2, 'b', 's', [
        { version: 1, userId: 'b' },
        { version: 2, userId: 's' },
      ]),
    ).toBe(false);
    expect(
      hasJointAcceptance(2, 'b', 's', [
        { version: 2, userId: 'b' },
        { version: 2, userId: 's' },
      ]),
    ).toBe(true);
  });
  it('cierre requiere los tres ejes y no admite cancelado', () => {
    expect(canComplete('ACCEPTED', 'CONFIRMED', 'RECEIPT_CONFIRMED')).toBe(true);
    for (const p of ['UNREPORTED', 'REPORTED', 'OBSERVED'])
      expect(canComplete('ACCEPTED', p, 'RECEIPT_CONFIRMED')).toBe(false);
    expect(canComplete('CANCELLED', 'CONFIRMED', 'RECEIPT_CONFIRMED')).toBe(false);
  });
  it('bloquea unilateral con dinero recibido o entrega informada', () => {
    expect(canCancelUnilateral('ACCEPTED', 'REPORTED', 'PENDING')).toBe(true);
    expect(canCancelUnilateral('ACCEPTED', 'CONFIRMED', 'PENDING')).toBe(false);
    expect(canCancelUnilateral('ACCEPTED', 'UNREPORTED', 'FULFILLMENT_REPORTED')).toBe(false);
  });
  it('condiciones no redondean importes inválidos', () => {
    expect(() => validateConditions(1.1, 'condiciones válidas', 123)).toThrow();
    expect(() => validateConditions(0, 'condiciones válidas', 123)).toThrow();
    expect(() => validateConditions(100, 'condiciones válidas', 123)).not.toThrow();
  });
  it('instrucciones solo comprador de aceptado; devolución no necesita confirmar pago REPORTED', () => {
    expect(canReadInstructions('ACCEPTED', 'b', 'b')).toBe(true);
    expect(canReadInstructions('PENDING_ACCEPTANCE', 'b', 'b')).toBe(false);
    expect(canReadInstructions('ACCEPTED', 'b', 'admin')).toBe(false);
    expect(canRefund('CANCELLED', 'REPORTED', 100, 100)).toBe(true);
    expect(canRefund('ACCEPTED', 'CONFIRMED', 100, 100)).toBe(false);
  });
  it('prueba privada valida tipo/tamaño; QR nunca PDF', () => {
    for (const mime of ['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp', 'application/pdf'])
      expect(() => validateEvidence(5000000, mime, 'PAYMENT_PROOF')).not.toThrow();
    expect(() => validateEvidence(5000001, 'image/jpeg', 'PAYMENT_PROOF')).toThrow();
    expect(() => validateEvidence(1, 'application/pdf', 'PAYMENT_QR')).toThrow();
    expect(() => validateEvidence(0, 'image/jpeg', 'REFUND_PROOF')).toThrow();
  });
});

it('productos tienen términos fijos y servicios admiten negociación', () => {
  expect(canNegotiate('PRODUCT')).toBe(false);
  expect(canNegotiate('SERVICE')).toBe(true);
  expect(directProductTerms(1200, 100)).toMatchObject({
    amountCents: 1200,
    dueAt: 100 + 7 * 86400,
  });
  expect(() => directProductTerms(0, 100)).toThrow();
});
