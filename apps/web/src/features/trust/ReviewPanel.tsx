import { useState } from 'react';
import type { S2Agreement } from '@unimarket/contracts/agreements';
import { useSession, useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback } from '../agreements/shared';
export function ReviewPanel({
  agreement: a,
  reload,
}: {
  agreement: S2Agreement;
  reload: () => void;
}) {
  const session = useSession(),
    op = useOperation(),
    [saved, setSaved] = useState(session.drafts.has('reviewed:' + a.id)),
    [d, set, clear] = useDraft('review:' + a.id, () => ({ rating: 5, comment: '' }));
  if (
    a.status !== 'COMPLETED' ||
    session.user?.role !== 'STUDENT' ||
    ![a.buyerId, a.sellerId].includes(session.user.id)
  )
    return null;
  return (
    <section className="operation-card">
      <h2>Calificar esta operación</h2>
      {saved || a.canReview === false ? (
        <p role="status">Tu reseña de este acuerdo ya está registrada.</p>
      ) : (
        <form
          className="operation-form"
          onSubmit={(e) => {
            e.preventDefault();
            void op.run(
              '/agreements/' + a.id + '/reviews',
              { rating: d.rating, comment: d.comment.trim() },
              () => {
                clear();
                session.drafts.set('reviewed:' + a.id, true);
                setSaved(true);
                reload();
                window.dispatchEvent(new Event('unimarket:reputation'));
              },
            );
          }}
        >
          <p>
            Una reseña por participante y acuerdo completado. No se puede editar después de
            enviarla.
          </p>
          <label>
            Calificación
            <select
              value={d.rating}
              onChange={(e) => set({ ...d, rating: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option value={n} key={n}>
                  {n} {n === 1 ? 'estrella' : 'estrellas'}
                </option>
              ))}
            </select>
          </label>
          <label>
            Comentario de la reseña
            <textarea
              required
              maxLength={2000}
              value={d.comment}
              onChange={(e) => set({ ...d, comment: e.target.value })}
            />
          </label>
          <OperationFeedback operation={op} reload={reload} />
          <button className="button" disabled={op.busy || !d.comment.trim()}>
            Enviar reseña
          </button>
        </form>
      )}
    </section>
  );
}
