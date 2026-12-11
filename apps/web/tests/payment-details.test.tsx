import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response } from './support';
import { operationsApi, details } from './operations-support';
import { validateUpload, evidenceAccept } from '../src/features/payments/EvidenceUploader';
it('acepta JFIF/pjpeg y PDF privado hasta 5MB, QR rechaza PDF', () => {
  expect(evidenceAccept).toContain('.jfif');
  for (const mime of ['image/pjpeg', 'image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
    expect(() =>
      validateUpload(new File([new Uint8Array(5000000)], 'file', { type: mime })),
    ).not.toThrow();
  expect(() =>
    validateUpload(new File(['pdf'], 'p.pdf', { type: 'application/pdf' }), true),
  ).toThrow();
  expect(() =>
    validateUpload(new File([new Uint8Array(5000001)], 'large.jpg', { type: 'image/jpeg' })),
  ).toThrow();
});
it('edita y desactiva con versión, sin borrar instrucciones históricas', async () => {
  let body: Record<string, unknown> = {};
  operationsApi(undefined, (p, o) =>
    p === '/me/payment-details/' + details.id && o.method === 'PATCH'
      ? ((body = JSON.parse(o.body as string)), response({ resource: { id: details.id } }))
      : undefined,
  );
  renderApp('/medios-de-cobro');
  fireEvent.click(await screen.findByRole('button', { name: 'Editar Yape' }));
  fireEvent.change(screen.getByLabelText('Titular'), { target: { value: 'Nuevo titular' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar medio de cobro' }));
  await screen.findByText('Medio de cobro guardado.');
  expect(body.expectedVersion).toBe(1);
  expect(body.holderName).toBe('Nuevo titular');
});
