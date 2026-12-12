import { it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, response } from './support';
import { operationsApi, agreement } from './operations-support';
it('allows a single completed review and clears its form after server acknowledgement', async () => {
  let submitted: unknown;
  operationsApi(
    { ...agreement, status: 'COMPLETED', canReview: true, allowedActions: [] },
    (p, o) => {
      if (p.endsWith('/reviews') && o.method === 'POST') {
        submitted = JSON.parse(String(o.body));
        return response(
          { resource: { id: 'review', type: 'REVIEW' }, replayed: false, currentVersion: 1 },
          201,
        );
      }
      return undefined;
    },
  );
  renderApp('/acuerdos/' + agreement.id);
  fireEvent.change(await screen.findByLabelText('Comentario de la reseña'), {
    target: { value: 'Excelente experiencia' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar reseña' }));
  expect(await screen.findByText('Tu reseña de este acuerdo ya está registrada.')).not.toBeNull();
  expect(submitted).toMatchObject({ rating: 5, comment: 'Excelente experiencia' });
  expect(screen.queryByRole('button', { name: 'Enviar reseña' })).toBeNull();
});
it('does not offer a review merely because payment is confirmed', async () => {
  operationsApi({
    ...agreement,
    status: 'ACCEPTED',
    allowedActions: [],
    payment: { ...agreement.payment, status: 'CONFIRMED' },
  });
  renderApp('/acuerdos/' + agreement.id);
  await screen.findByText('Versión vigente:', { exact: false });
  expect(screen.queryByLabelText('Comentario de la reseña')).toBeNull();
});
