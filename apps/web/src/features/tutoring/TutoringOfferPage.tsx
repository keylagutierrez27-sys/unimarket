import { useMemo } from 'react';
import type { S3FreeAvailabilityList } from '@unimarket/contracts/slice3';
import { limaDate } from '../slice3/policies';
import { useParams, Link } from 'react-router-dom';
import type { S3Offer } from '@unimarket/contracts/slice3';
import type { ListingDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { QueryState } from '../slice3/shared';
import { RequestDialog } from '../agreements/RequestDialog';
export function TutoringOfferPage() {
  const { listingId } = useParams(),
    q = useQuery<S3Offer>('/tutoring/offers/' + listingId),
    listing = useQuery<ListingDto>('/listings/' + listingId);
  return (
    <>
      <Link to="/tutorias">← Tutorías</Link>
      <QueryState query={q} />
      {q.data && (
        <>
          <h1>{q.data.title}</h1>
          <p>
            {q.data.course} · {q.data.topic}
          </p>
          <p>
            {q.data.tutorName ?? 'Oferente'} · {q.data.schoolName ?? 'Escuela pendiente'} ·{' '}
            {q.data.durationMinutes ? q.data.durationMinutes + ' minutos' : 'Duración por definir'}
          </p>
          <Link to={'/oferentes/' + q.data.tutorId}>Ver perfil y reputación del tutor</Link>
          {listing.data && (
            <>
              <PublicSchedule tutorId={q.data.tutorId} />
              <RequestDialog listing={listing.data} />
            </>
          )}
        </>
      )}
    </>
  );
}

function PublicSchedule({ tutorId }: { tutorId: string }) {
  const range = useMemo(() => {
      const now = Date.now();
      return (
        'from=' +
        encodeURIComponent(new Date(now).toISOString()) +
        '&to=' +
        encodeURIComponent(new Date(now + 30 * 86400000).toISOString())
      );
    }, []),
    q = useQuery<S3FreeAvailabilityList>('/tutoring/tutors/' + tutorId + '/availability?' + range);
  return (
    <section className="operation-card">
      <h2>Disponibilidad libre (Lima)</h2>
      <QueryState query={q} />
      <ul>
        {q.data?.items.map((r, i) => (
          <li key={r.availabilityId + ':' + i}>
            {limaDate(r.startAt)} — {limaDate(r.endAt)}
          </li>
        ))}
      </ul>
      {q.data && !q.data.items.length && (
        <p>No hay horarios libres durante los próximos 30 días.</p>
      )}
    </section>
  );
}
