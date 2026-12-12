import { it, expect } from 'vitest';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { renderApp, response } from './support';
import { agreement, operationsApi, details } from './operations-support';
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

it('conserva medio, fecha, monto y referencia editados mientras se sube el comprobante', async () => {
  let finishUpload!: (response: Response) => void;
  const pending = new Promise<Response>((resolve) => {
    finishUpload = resolve;
  });
  let report: unknown;
  const api = operationsApi(
    { ...agreement, status: 'ACCEPTED', allowedActions: ['REPORT_PAYMENT'] },
    (p, o) => {
      if (p === '/payments/media') return pending;
      if (p.endsWith('/payment-reports')) {
        report = JSON.parse(String(o.body));
        return response({ resource: { id: agreement.payment.id } }, 201);
      }
      return undefined;
    },
  );
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('option', { name: /Titular de prueba/ });
  fireEvent.change(screen.getByLabelText('Comprobante privado'), {
    target: { files: [new File(['image'], 'proof.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Subir archivo privado' }));
  await waitFor(() =>
    expect(api.mock.calls.some(([p]) => String(p).endsWith('/payments/media'))).toBe(true),
  );
  fireEvent.change(screen.getByLabelText('Medio utilizado'), { target: { value: details.id } });
  fireEvent.change(screen.getByLabelText('Fecha del pago'), {
    target: { value: '2026-12-08T10:00' },
  });
  fireEvent.change(screen.getByLabelText('Monto reportado (S/)'), { target: { value: '12.50' } });
  fireEvent.change(screen.getByLabelText('Referencia (opcional)'), { target: { value: 'OP-123' } });
  await act(async () => finishUpload(response({ mediaId: 'proof' }, 201)));
  await screen.findByText('Archivo privado adjuntado.');
  expect(screen.getByLabelText('Medio utilizado')).toHaveProperty('value', details.id);
  expect(screen.getByLabelText('Fecha del pago')).toHaveProperty('value', '2026-12-08T10:00');
  expect(screen.getByLabelText('Referencia (opcional)')).toHaveProperty('value', 'OP-123');
  const send = screen.getByRole('button', { name: 'Reportar pago' });
  expect(send).toHaveProperty('disabled', false);
  fireEvent.click(send);
  await waitFor(() =>
    expect(report).toMatchObject({
      paymentDetailsId: details.id,
      expectedDetailsVersion: details.version,
      amountCents: 1250,
      reference: 'OP-123',
      evidenceId: 'proof',
      paidAt: new Date('2026-12-08T10:00').toISOString(),
    }),
  );
});
it('habilita solo con medio vigente, monto válido, fecha y adjunto; referencia es opcional', async () => {
  operationsApi({ ...agreement, status: 'ACCEPTED', allowedActions: ['REPORT_PAYMENT'] }, (p) =>
    p === '/payments/media' ? response({ mediaId: 'proof' }, 201) : undefined,
  );
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('option', { name: /Titular de prueba/ });
  const send = screen.getByRole('button', { name: 'Reportar pago' });
  fireEvent.change(screen.getByLabelText('Comprobante privado'), {
    target: { files: [new File(['image'], 'proof.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Subir archivo privado' }));
  await screen.findByText('Archivo privado adjuntado.');
  fireEvent.change(screen.getByLabelText('Fecha del pago'), {
    target: { value: '2026-12-08T10:00' },
  });
  expect(send).toHaveProperty('disabled', true);
  expect(screen.getByText('Selecciona y revisa el medio de cobro utilizado.')).not.toBeNull();
  fireEvent.change(screen.getByLabelText('Medio utilizado'), { target: { value: details.id } });
  expect(send).toHaveProperty('disabled', false);
  fireEvent.change(screen.getByLabelText('Monto reportado (S/)'), { target: { value: '0' } });
  expect(send).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Monto reportado (S/)'), { target: { value: '10' } });
  expect(send).toHaveProperty('disabled', false);
  fireEvent.change(screen.getByLabelText('Fecha del pago'), { target: { value: '' } });
  expect(send).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Fecha del pago'), {
    target: { value: '2026-12-08T10:00' },
  });
  expect(send).toHaveProperty('disabled', false);
  fireEvent.click(screen.getByRole('button', { name: 'Quitar adjunto' }));
  expect(send).toHaveProperty('disabled', true);
});
it('exige aclaración no vacía solo cuando el pago fue observado', async () => {
  operationsApi(
    {
      ...agreement,
      status: 'ACCEPTED',
      payment: { ...agreement.payment, status: 'OBSERVED' },
      allowedActions: ['CLARIFY_PAYMENT'],
    },
    (p) => (p === '/payments/media' ? response({ mediaId: 'proof' }, 201) : undefined),
  );
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('option', { name: /Titular de prueba/ });
  fireEvent.change(screen.getByLabelText('Medio utilizado'), { target: { value: details.id } });
  fireEvent.change(screen.getByLabelText('Fecha del pago'), {
    target: { value: '2026-12-08T10:00' },
  });
  fireEvent.change(screen.getByLabelText('Comprobante privado'), {
    target: { files: [new File(['image'], 'proof.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Subir archivo privado' }));
  await screen.findByText('Archivo privado adjuntado.');
  const send = screen.getByRole('button', { name: 'Enviar aclaración' });
  expect(send).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Aclaración'), { target: { value: '  ' } });
  expect(send).toHaveProperty('disabled', true);
  fireEvent.change(screen.getByLabelText('Aclaración'), {
    target: { value: 'Adjunto comprobante corregido.' },
  });
  expect(send).toHaveProperty('disabled', false);
});
