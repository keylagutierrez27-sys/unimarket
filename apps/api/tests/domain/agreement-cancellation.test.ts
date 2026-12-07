import { it, expect } from 'vitest';
import { canResolveMutual } from '../../src/modules/agreements/domain/cancellation';
import { canRefund } from '../../src/modules/payments/domain/payment';
it('consentimiento mutuo exige snapshot vigente; rechazar no requiere congelar hechos', () => {
  const proposal = {
    mode: 'MUTUAL',
    cancellationStatus: 'REQUESTED',
    agreementStatus: 'ACCEPTED',
    decision: 'ACCEPT',
    agreementVersion: 4,
    paymentVersion: 1,
    conditionsVersion: 1,
    agreementSnapshot: 4,
    paymentSnapshot: 1,
    conditionsSnapshot: 1,
  };
  expect(canResolveMutual(proposal)).toBe(true);
  for (const change of [
    { agreementVersion: 5 },
    { paymentVersion: 2 },
    { conditionsVersion: 2 },
    { agreementStatus: 'COMPLETED' },
    { mode: null },
    { cancellationStatus: 'ACCEPTED' },
  ])
    expect(canResolveMutual({ ...proposal, ...change })).toBe(false);
  expect(canResolveMutual({ ...proposal, agreementVersion: 5, decision: 'REJECT' })).toBe(true);
});
it('devolución es total y se vincula al dinero reportado o confirmado sin modificarlo', () => {
  for (const status of ['REPORTED', 'CONFIRMED'])
    expect(canRefund('CANCELLED', status, 800, 800)).toBe(true);
  for (const amount of [0, -1, 799, 801, 800.1])
    expect(canRefund('CANCELLED', 'REPORTED', amount, 800)).toBe(false);
  expect(canRefund('CANCELLED', 'OBSERVED', 800, 800)).toBe(false);
});
