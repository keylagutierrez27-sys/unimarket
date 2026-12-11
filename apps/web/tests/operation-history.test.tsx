import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response, page, failure } from './support';
import { operationsApi } from './operations-support';
it('bandeja conserva participación y filtros en consultas y representa vacío', async () => {
  const fetch = operationsApi(undefined, (p) =>
    p.startsWith('/requests?') ? response(page([])) : undefined,
  );
  renderApp('/operaciones?role=seller');
  await screen.findByText('Todavía no hay operaciones con estos filtros');
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'PENDING' } });
  await screen.findByText('Todavía no hay operaciones con estos filtros');
  expect(
    fetch.mock.calls.some(
      ([p]) => String(p).includes('role=seller') && String(p).includes('status=PENDING'),
    ),
  ).toBe(true);
});
it('denegación es neutral y no conserva datos ajenos', async () => {
  operationsApi(undefined, (p) =>
    p.startsWith('/agreements/') ? failure(404, 'Objeto privado secreto') : undefined,
  );
  renderApp('/acuerdos/otro');
  await screen.findByText('Operación no disponible para esta cuenta.');
  expect(screen.queryByText('Objeto privado secreto')).toBeNull();
});
