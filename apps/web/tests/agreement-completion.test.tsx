import { it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp } from './support';
import { agreement, operationsApi } from './operations-support';
it('los cuatro ejes son independientes y el cierre incompleto no se ofrece', async () => {
  operationsApi({
    ...agreement,
    status: 'ACCEPTED',
    payment: { ...agreement.payment, status: 'REPORTED' },
    allowedActions: [],
  });
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByText('Aceptado');
  expect(screen.getByText('Reportado')).toBeTruthy();
  expect(screen.getByText('Sin reembolso')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Completar operación' })).toBeNull();
});
it('ofrece cierre solo con elegibilidad del servidor', async () => {
  operationsApi({
    ...agreement,
    status: 'ACCEPTED',
    deliveryStatus: 'RECEIPT_CONFIRMED',
    payment: { ...agreement.payment, status: 'CONFIRMED' },
    allowedActions: ['COMPLETE'],
  });
  renderApp('/acuerdos/' + agreement.id);
  expect(await screen.findByRole('button', { name: 'Completar operación' })).toBeTruthy();
});
