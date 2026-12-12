import { useEffect, useState } from 'react';
import type { S3ReviewPage } from '@unimarket/contracts/slice3';
import { useQuery } from '../../app/use-query';
import { QueryState, Pager } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function PublicReviews({ userId }: { userId: string }) {
  const [page, setPage] = useState(1),
    q = useQuery<S3ReviewPage>('/users/' + userId + '/reviews?page=' + page);
  useEffect(() => {
    const refresh = () => q.reload();
    window.addEventListener('unimarket:reputation', refresh);
    return () => window.removeEventListener('unimarket:reputation', refresh);
  }, [q.reload]);
  return (
    <section className="operation-card">
      <h2>Reseñas de la comunidad</h2>
      <QueryState query={q} />
      {q.data && (
        <>
          <p>
            {q.data.reputation.average === null
              ? 'Sin valoraciones'
              : '★ ' +
                q.data.reputation.average.toFixed(1) +
                ' · ' +
                q.data.reputation.count +
                ' valoraciones'}
          </p>
          {q.data.items.map((r) => (
            <article key={r.id}>
              <h3>
                {r.author.displayName} · {r.rating}/5 estrellas
              </h3>
              <p className="preserve-lines">{r.comment || 'Sin comentario'}</p>
              <small>{limaDate(r.createdAt)}</small>
            </article>
          ))}
          {!q.data.items.length && <p>Aún no hay reseñas.</p>}
          <Pager value={q.data.pagination} onPage={setPage} />
        </>
      )}
    </section>
  );
}
