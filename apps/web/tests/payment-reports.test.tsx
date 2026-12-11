import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, response } from './support';
import { agreement, operationsApi } from './operations-support';
it('reporte conserva envío idempotente tras red fallida y bloquea doble clic', async () => {
  const keys: string[] = [];
  let first = true;
  operationsApi(
    { ...agreement, status: 'ACCEPTED', allowedActions: ['REPORT_PAYMENT'] },
    (p, o) => {
      if (p === '/payments/media') return response({ mediaId: 'proof' }, 201);
      if (p.endsWith('/payment-reports')) {
        keys.push(new Headers(o.headers).get('Idempotency-Key')!);
        if (first) {
          first = false;
          return Promise.reject(new TypeError('Fallo de red'));
        }
        return response({ resource: { id: agreement.payment.id } }, 201);
      }
      return undefined;
    },
  );
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('option', { name: /Titular de prueba/ });
  fireEvent.change(await screen.findByLabelText('Medio utilizado'), {
    target: { value: '80000000-0000-4000-8000-000000000001' },
  });
  fireEvent.change(screen.getByLabelText('Fecha del pago'), {
    target: { value: '2026-12-08T10:00' },
  });
  fireEvent.change(screen.getByLabelText('Comprobante privado'), {
    target: { files: [new File(['image'], 'a.jfif', { type: 'image/pjpeg' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Subir archivo privado' }));
  await screen.findByText('Archivo privado adjuntado.');
  const send = screen.getByRole('button', { name: /^Reportar pago$/ });
  fireEvent.click(send);
  fireEvent.click(send);
  await screen.findByText('Fallo de red');
  expect(keys).toHaveLength(1);
  fireEvent.click(send);
  await waitFor(() => expect(keys).toHaveLength(2));
  expect(keys[0]).toBe(keys[1]);
});
