import { useEffect, useState } from 'react';
import type { PageDto, PrivateListingDto, PrivateUserDto } from '@unimarket/contracts/responses';
import type { S2AgreementPage } from '@unimarket/contracts/agreements';
import type { S3ReviewPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { priceLabel, statusLabels } from '../catalog/format';
import { limaDate } from '../slice3/policies';

function InitialsAvatar({
  name,
  src,
  small = false,
}: {
  name: string;
  src?: string | null;
  small?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => Array.from(w)[0]?.toLocaleUpperCase('es-PE'))
      .join('') || 'U';
  return (
    <span className={'profile-avatar ' + (small ? 'profile-avatar--small' : '')}>
      {src && !failed ? (
        <img src={src} alt={'Foto de ' + name} onError={() => setFailed(true)} />
      ) : (
        <span aria-label={'Iniciales de ' + name}>{initials}</span>
      )}
    </span>
  );
}
export function ProfileDashboard({
  profile,
  schoolName,
  onEdit,
}: {
  profile: PrivateUserDto;
  schoolName: string;
  onEdit(): void;
}) {
  const listings = usePrivateQuery<PageDto<PrivateListingDto>>('/me/listings?page=1&pageSize=4'),
    active = usePrivateQuery<PageDto<PrivateListingDto>>(
      '/me/listings?page=1&pageSize=1&status=AVAILABLE',
    ),
    completed = usePrivateQuery<S2AgreementPage>('/agreements?status=COMPLETED&page=1&pageSize=1'),
    reviews = usePrivateQuery<S3ReviewPage>('/users/' + profile.id + '/reviews?page=1&pageSize=3');
  const reputation = reviews.data?.reputation;
  return (
    <>
      <section className="profile-summary personal-card">
        <div className="profile-identity">
          <InitialsAvatar
            name={profile.displayName}
            src={
              profile.avatarMediaId
                ? '/api/v1/me/media/' + profile.avatarMediaId
                : profile.avatarUrl
            }
          />
          <div className="profile-identity-copy">
            <h2>{profile.displayName}</h2>
            <p>{schoolName}</p>
            <p className="profile-joined">
              Fecha de ingreso: <span>No disponible</span>
            </p>
            <button
              type="button"
              className="button secondary profile-edit-trigger"
              onClick={onEdit}
            >
              Editar perfil
            </button>
          </div>
        </div>
        <dl className="profile-metrics">
          <div>
            <dt>
              <span className="profile-star" aria-hidden="true">
                ★
              </span>{' '}
              Calificación
            </dt>
            <dd className={reputation?.average == null ? 'profile-metric-empty' : undefined}>
              {reputation
                ? reputation.average === null
                  ? 'Sin valoraciones'
                  : reputation.average.toFixed(1)
                : '—'}
            </dd>
            <span>
              {reputation
                ? reputation.count + ' reseñas'
                : reviews.loading
                  ? 'Consultando…'
                  : 'No disponible'}
            </span>
          </div>
          <div>
            <dt>Publicaciones</dt>
            <dd>
              {active.data && listings.data
                ? active.data.pagination.total + ' / ' + listings.data.pagination.total
                : '—'}
            </dd>
            <span>activas / totales</span>
          </div>
          <div>
            <dt>Acuerdos completados</dt>
            <dd>{completed.data ? completed.data.pagination.total : '—'}</dd>
            <span>{completed.error ? 'No disponible' : 'operaciones finalizadas'}</span>
          </div>
        </dl>
      </section>
      <div className="profile-content-grid">
        <section className="personal-card profile-panel">
          <h2>Mis publicaciones recientes</h2>
          {listings.loading && (
            <p className="personal-panel-empty" role="status">
              Cargando publicaciones…
            </p>
          )}
          {listings.error && (
            <p className="personal-panel-empty">
              Las publicaciones no están disponibles en este momento.
            </p>
          )}
          {listings.data && !listings.data.items.length && (
            <p className="personal-panel-empty">Aún no tienes publicaciones.</p>
          )}
          <ul className="profile-recent-list">
            {listings.data?.items.map(({ listing: l }) => (
              <li key={l.id}>
                <div className="profile-listing-thumbnail">
                  <InitialsAvatar
                    name={l.title}
                    src={l.images[0] ? '/api/v1/me/media/' + l.images[0].mediaId : null}
                  />
                </div>
                <div className="profile-recent-copy">
                  <strong>{l.title}</strong>
                  <span className="price">{priceLabel(l.priceCents)}</span>
                </div>
                <span className={'profile-listing-status status-' + l.status.toLowerCase()}>
                  {statusLabels[l.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="personal-card profile-panel">
          <h2>Reseñas recibidas</h2>
          {reviews.loading && (
            <p className="personal-panel-empty" role="status">
              Cargando reseñas…
            </p>
          )}
          {reviews.error && (
            <p className="personal-panel-empty">
              Las reseñas no están disponibles en este momento.
            </p>
          )}
          {reviews.data && !reviews.data.items.length && (
            <p className="personal-panel-empty">Aún no has recibido reseñas.</p>
          )}
          <ul className="profile-reviews-list">
            {reviews.data?.items.map((r) => (
              <li key={r.id}>
                <InitialsAvatar small name={r.author.displayName} />
                <div>
                  <strong>{r.author.displayName}</strong>
                  <span className="profile-review-stars" aria-label={r.rating + ' de 5 estrellas'}>
                    {'★'.repeat(r.rating)}
                    <span aria-hidden="true">{'☆'.repeat(5 - r.rating)}</span>
                  </span>
                  <p>{r.comment || 'Sin comentario'}</p>
                  <time dateTime={r.createdAt}>{limaDate(r.createdAt)}</time>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
