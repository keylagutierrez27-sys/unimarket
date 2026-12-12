import { Link, useSearchParams } from 'react-router-dom';
import type { PageDto, PrivateListingDto } from '@unimarket/contracts/responses';
import type { S3Offer } from '@unimarket/contracts/slice3';
import { useQuery } from '../../app/use-query';
import { usePrivateQuery } from '../../app/use-operation';
import { TutoringOfferEditor } from './TutoringOfferEditor';
import { AvailabilityEditor } from './AvailabilityEditor';
import { QueryState, Pager } from '../slice3/shared';
function OwnOffer({ item }: { item: PrivateListingDto }) {
  const q = useQuery<S3Offer>('/tutoring/offers/' + item.listing.id);
  return q.loading ? (
    <p>Cargando oferta académica…</p>
  ) : (
    <TutoringOfferEditor
      key={item.listing.id}
      listing={item.listing}
      initial={q.data}
      onSaved={q.reload}
    />
  );
}
export function MyTutoringPage() {
  const [search, set] = useSearchParams(),
    page = Math.max(1, Number(search.get('page')) || 1),
    q = usePrivateQuery<PageDto<PrivateListingDto>>('/me/listings?page=' + page);
  return (
    <>
      <h1>Mis tutorías</h1>
      <p>
        <Link to="/mis-publicaciones/nueva?type=SERVICE">Publicar un servicio de tutoría</Link> ·{' '}
        <Link to="/tutorias/reservas">Mis reservas</Link>
      </p>
      <QueryState query={q} />
      {q.data?.items
        .filter((i) => i.listing.serviceKind === 'TUTORING')
        .map((item) => (
          <OwnOffer key={item.listing.id} item={item} />
        ))}
      {q.data && !q.data.items.some((i) => i.listing.serviceKind === 'TUTORING') && (
        <p>
          No hay publicaciones de tutoría en esta página. Crea un servicio de tipo Tutorías y
          completa aquí sus datos académicos.
        </p>
      )}
      {q.data && <Pager value={q.data.pagination} onPage={(n) => set({ page: String(n) })} />}
      <AvailabilityEditor />
    </>
  );
}
