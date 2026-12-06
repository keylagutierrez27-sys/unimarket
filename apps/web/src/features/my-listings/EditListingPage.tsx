import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import type { PrivateListingDto } from '@unimarket/contracts/responses';
import { useSession } from '../../app/session';
import { errorMessage } from '../../app/api-client';
import { Loading, ErrorNotice, PageHeading } from '../../components/forms/feedback';
import { ListingEditor } from './ListingEditor';
export function EditListingPage() {
  const { id } = useParams(),
    session = useSession(),
    [listing, setListing] = useState<PrivateListingDto | null>(null),
    [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setListing(null);
    session
      .request<PrivateListingDto>('/me/listings/' + id)
      .then((l) => {
        if (active) setListing(l);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [id, session.request]);
  return (
    <>
      <PageHeading eyebrow="TU PUBLICACIÓN" title="Editar publicación" />
      <ErrorNotice message={error} />
      {!listing && !error && <Loading />}
      {listing && <ListingEditor key={listing.listing.id} initial={listing} />}
    </>
  );
}
