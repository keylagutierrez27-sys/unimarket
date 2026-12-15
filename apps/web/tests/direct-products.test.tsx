import { it, expect } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderApp, user, response, page } from './support';
import { agreement, operationsApi, operationRequest } from './operations-support';

it('producto oculta propuestas incluso si recibe permisos de versión y muestra tres etapas', async () => {
  operationsApi({
    ...agreement,
    listingType: 'PRODUCT',
    serviceKind: null,
    status: 'ACCEPTED',
    allowedActions: ['CREATE_VERSION', 'REPORT_PAYMENT'],
  });
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByRole('heading', { name: 'Seguimiento del acuerdo' });
  expect(await screen.findByRole('button', { name: 'Reportar pago' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Proponer nueva versión' })).toBeNull();
  expect(screen.queryByLabelText('Monto acordado (S/)')).toBeNull();
  const progress = await screen.findByRole('list', { name: 'Etapas de la operación' });
  expect(within(progress).getAllByRole('listitem')).toHaveLength(3);
  expect(within(progress).getByText('1. Acuerdo')).toBeTruthy();
  expect(within(progress).getByText('2. Pago')).toBeTruthy();
  expect(within(progress).getByText('3. Entrega')).toBeTruthy();
});

it('tutoría conserva editor de propuesta y aceptación bilateral', async () => {
  operationsApi({ ...agreement, listingType: 'SERVICE', serviceKind: 'TUTORING' });
  renderApp('/acuerdos/' + agreement.id);
  expect(await screen.findByRole('heading', { name: 'Proponer nueva versión' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Aceptar versión 1' })).toBeTruthy();
  expect(screen.getByText('1. Propuesta / Acuerdo')).toBeTruthy();
});

it('solicitud de producto ofrece aceptar directo sin editor de monto, condiciones ni plazo', async () => {
  operationsApi(undefined, (p) =>
    p === '/requests/' + operationRequest.id
      ? response({
          ...operationRequest,
          listingType: 'PRODUCT',
          sellerId: user.id,
          buyerId: agreement.sellerId,
          productAmountCents: 1000,
          productConditions: 'Compra directa al precio publicado.',
          productDueAt: agreement.dueAt,
          allowedActions: ['DECIDE_REQUEST', 'CREATE_AGREEMENT'],
        })
      : undefined,
  );
  renderApp('/solicitudes/' + operationRequest.id);
  expect(await screen.findByRole('button', { name: 'Aceptar solicitud' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Definir primera versión' })).toBeNull();
});

it('bandeja distingue compras y ventas y ofrece solo la acción pendiente del participante', async () => {
  const a = {
    ...agreement,
    listingType: 'PRODUCT' as const,
    status: 'ACCEPTED' as const,
    allowedActions: ['REPORT_PAYMENT' as const],
  };
  const fetch = operationsApi(a, (p) =>
    p.startsWith('/agreements?') ? response(page([a])) : undefined,
  );
  renderApp('/operaciones?tab=agreements&role=buyer');
  const action = await screen.findByRole('link', { name: 'Registrar pago' });
  expect(action.getAttribute('href')).toBe('/acuerdos/' + a.id);
  expect(screen.queryByRole('link', { name: 'Ver detalle' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mis ventas / Tutorías impartidas' }));
  await screen.findByText(/Tus ventas y servicios ofrecidos/);
  expect(fetch.mock.calls.some(([p]) => String(p).includes('role=seller'))).toBe(true);
});
