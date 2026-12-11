import { it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp } from './support';
import { agreement, operationsApi } from './operations-support';
it('pago REPORTED y reembolso REFUNDED conservan indicadores separados', async () => {
  operationsApi({
    ...agreement,
    status: 'CANCELLED',
    payment: { ...agreement.payment, status: 'REPORTED' },
    refund: {
      id: 'refund',
      status: 'REFUNDED',
      version: 2,
      amountCents: 1000,
      confirmedAt: agreement.createdAt,
    },
    allowedActions: [],
  });
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByText('Reembolsado');
  expect(screen.getByText('Reportado')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cancelar acuerdo' })).toBeNull();
});
it('solo contraparte ve decisión mutua y la unilateral bloqueada explica motivo', async () => {
  operationsApi({
    ...agreement,
    status: 'ACCEPTED',
    payment: { ...agreement.payment, status: 'CONFIRMED' },
    allowedActions: ['DECIDE_MUTUAL_CANCELLATION'],
    cancellation: {
      id: 'cancel',
      mode: 'MUTUAL',
      status: 'REQUESTED',
      version: 1,
      requestedBy: agreement.sellerId,
      reason: 'Anular de común acuerdo',
      createdAt: agreement.createdAt,
      resolvedBy: null,
      resolvedAt: null,
      agreementVersionNumber: 1,
      agreementLockSnapshot: 2,
      paymentLockSnapshot: 1,
      sourceReportVersion: 1,
      sourceAmountCents: 1000,
    },
  });
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('button', { name: 'Aceptar anulación' });
  expect(screen.queryByRole('button', { name: 'Cancelar acuerdo' })).toBeNull();
  expect(screen.getByText(/cancelación unilateral está bloqueada/)).toBeTruthy();
});
