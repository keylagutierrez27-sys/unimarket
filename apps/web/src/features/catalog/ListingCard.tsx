import { Link } from 'react-router-dom';
import type { ListingDto, PublicUserDto } from '@unimarket/contracts/responses';
import { priceLabel, modalityLabels } from './format';
export function Reputation({ value }: { value: PublicUserDto['reputation'] }) {
  return (
    <span className="muted">
      {value.average === null
        ? 'Sin valoraciones'
        : `★ ${value.average.toFixed(1)} · ${value.count} valoraciones`}
    </span>
  );
}
export function ListingCard({ listing }: { listing: ListingDto }) {
  return (
    <article className="listing-card">
      <Link
        to={'/publicaciones/' + listing.id}
        className="card-media"
        aria-label={'Ver ' + listing.title}
      >
        {listing.images[0] ? (
          <img src={listing.images[0].url} alt={listing.title} loading="lazy" />
        ) : (
          <div className="image-placeholder" aria-hidden="true">
            {listing.type === 'PRODUCT' ? '▤' : '✦'}
          </div>
        )}
        <span className="badge">{listing.category.name}</span>
      </Link>
      <div className="card-copy">
        <p className="card-meta">
          <span className="listing-type-chip">
            {listing.type === 'PRODUCT'
              ? '▤ Producto'
              : listing.serviceKind === 'TUTORING'
                ? '◇ Tutoría'
                : '✦ Servicio'}
          </span>
          {listing.type !== 'PRODUCT' && (
            <span> · {modalityLabels[listing.modality ?? 'ONLINE']}</span>
          )}
        </p>
        <Link className="card-title" to={'/publicaciones/' + listing.id}>
          {listing.title}
        </Link>
        <p className="price">{priceLabel(listing.priceCents)}</p>
        <div className="card-owner">
          <Link to={'/oferentes/' + listing.owner.id}>{listing.owner.displayName}</Link>
          <Reputation value={listing.owner.reputation} />
        </div>
      </div>
    </article>
  );
}
