import { useEffect } from 'react';
import type { ListingDto } from '@unimarket/contracts/responses';
import type { S2TutoringSelection } from '@unimarket/contracts/agreements';
import type { S3Offer } from '@unimarket/contracts/slice3';
import { useQuery } from '../../app/use-query';
import { RequestSlotDialog } from './RequestSlotDialog';
function Specialized({
  listingId,
  initial,
  onSelection,
}: {
  listingId: string;
  initial?: S2TutoringSelection | null;
  onSelection: (value: S2TutoringSelection | null) => void;
}) {
  const q = useQuery<S3Offer>('/tutoring/offers/' + listingId);
  return q.data && !q.data.legacyIncomplete ? (
    <RequestSlotDialog offer={q.data} initial={initial} onSelection={onSelection} />
  ) : (
    <p role="status">
      {q.loading
        ? 'Cargando horario académico…'
        : 'Completa la oferta académica antes de acordar una tutoría reservable.'}
    </p>
  );
}
export function TutoringTermsEditor({
  listingId,
  initial,
  onRequired,
  onSelection,
}: {
  listingId: string;
  initial?: S2TutoringSelection | null;
  onRequired: (value: boolean) => void;
  onSelection: (value: S2TutoringSelection | null) => void;
}) {
  const q = useQuery<ListingDto>('/listings/' + listingId);
  useEffect(() => {
    if (q.data) onRequired(q.data.serviceKind === 'TUTORING');
  }, [q.data, onRequired]);
  return q.data?.serviceKind === 'TUTORING' ? (
    <Specialized listingId={listingId} initial={initial} onSelection={onSelection} />
  ) : null;
}
