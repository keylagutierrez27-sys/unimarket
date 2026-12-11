import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, failure, response } from './support';
import { agreement, operationsApi, version } from './operations-support';
import { cents } from '../src/features/agreements/shared';
it('montos se convierten sin redondeo y requieren hasta dos decimales', () => {
  expect(cents('25.50')).toBe(2550);
  expect(cents('0,01')).toBe(1);
  for (const n of ['1.001', '-1', '0', 'NaN']) expect(() => cents(n)).toThrow();
});
it('no precarga instrucciones antes de aceptar y conserva borrador ante 409', async () => {
  const fetch = operationsApi(agreement, (p, o) =>
    p.endsWith('/versions') && o.method === 'POST'
      ? failure(409, 'Otra versión vigente')
      : undefined,
  );
  renderApp('/acuerdos/' + agreement.id);
  fireEvent.change(await screen.findByLabelText('Monto acordado (S/)'), {
    target: { value: '19.99' },
  });
  fireEvent.change(screen.getByLabelText('Condiciones'), {
    target: { value: 'Borrador de condiciones completas' },
  });
  fireEvent.change(screen.getByLabelText('Plazo de cumplimiento'), {
    target: { value: '2027-01-01T10:00' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar nueva versión' }));
  await screen.findByText('Otra versión vigente');
  expect((screen.getByLabelText('Monto acordado (S/)') as HTMLInputElement).value).toBe('19.99');
  expect(fetch.mock.calls.some(([p]) => String(p).endsWith('/payment-details'))).toBe(false);
  expect(screen.getByRole('button', { name: 'Aceptar versión 1' })).toBeTruthy();
});
it('nueva versión muestra aceptaciones propias de cada versión sin heredarlas', async () => {
  operationsApi({ ...agreement, currentVersionNumber: 2, version: 3 }, (p) =>
    p.endsWith('/versions')
      ? response({
          items: [
            {
              ...version,
              acceptances: [{ userId: agreement.buyerId, acceptedAt: agreement.createdAt }],
            },
            { ...version, versionNumber: 2, amountCents: 1200 },
          ],
        })
      : undefined,
  );
  renderApp('/acuerdos/' + agreement.id + '/versiones');
  await screen.findByRole('heading', { name: 'Versión 2' });
  expect(screen.getByRole('button', { name: 'Aceptar versión 2' })).toBeTruthy();
  expect(screen.getByText('Comprador: Aceptó')).toBeTruthy();
});
