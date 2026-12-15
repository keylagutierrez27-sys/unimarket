import { RequestDialog } from '../agreements/RequestDialog';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ListingDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import { Reputation } from './ListingCard';
import { priceLabel, modalityLabels } from './format';
export function ListingDetailPage() {
  const { id } = useParams(),
    query = useQuery<ListingDto>('/listings/' + id);
  const [selected, setSelected] = useState(0),
    [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => {
    setSelected(0);
    setAvatarFailed(false);
  }, [id]);
  const l = query.data;
  return (
    <>
      <Link className="back-link" to="/">
        ← Volver al catálogo
      </Link>
      {query.loading && <Loading />}
      <ErrorNotice message={query.error}>
        {query.error && <Link to="/">Explorar otras publicaciones</Link>}
      </ErrorNotice>
      {l && (
        <div className="detail-layout">
          <div>
            <div className="detail-image">
              {l.images[selected] ? (
                <img src={l.images[selected].url} alt={l.title} />
              ) : (
                <span className="image-placeholder" aria-hidden="true">
                  ✦
                </span>
              )}
            </div>
            {l.images.length > 1 && (
              <div className="thumbnails">
                {l.images.map((img, i) => (
                  <button
                    key={img.mediaId}
                    onClick={() => setSelected(i)}
                    aria-label={'Ver imagen ' + (i + 1)}
                    aria-pressed={selected === i}
                  >
                    <img src={img.url} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <article className="detail-copy">
            <p className="eyebrow">ENCUENTRA EN TU COMUNIDAD</p>
            <div className="listing-detail-badges">
              <span>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M3 3h8l10 10-8 8L3 11V3Z" />
                  <circle cx="7" cy="7" r="1" />
                </svg>
                {l.category.name}
              </span>
              <span>
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M4 7h16v14H4V7ZM8 7V3h8v4M4 12h16" />
                </svg>
                {l.type === 'PRODUCT'
                  ? 'Producto'
                  : l.serviceKind === 'TUTORING'
                    ? 'Tutoría'
                    : 'Servicio'}
              </span>
              {l.condition && (
                <span>
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z M8 12l3 3 5-6" />
                  </svg>
                  {
                    { LIKE_NEW: 'Como nuevo', GOOD: 'Buen estado', FAIR: 'Con detalles' }[
                      l.condition
                    ]
                  }
                </span>
              )}
            </div>
            <h1>{l.title}</h1>
            <section className="detail-purchase-card" aria-label="Precio y solicitud">
              <span className="muted">
                {l.pricingMode === 'QUOTE' ? 'Conversemos las condiciones' : 'Precio publicado'}
              </span>
              <p className="detail-price">{priceLabel(l.priceCents)}</p>
              <RequestDialog listing={l} />
              <p className="purchase-guidance">
                {l.type === 'PRODUCT'
                  ? 'Acuerdo directo → Pago → Entrega. Sin renegociación del precio.'
                  : 'Acuerden monto, condiciones y plazo antes de realizar el pago.'}
              </p>
            </section>
            {l.modality && (
              <dl className="facts">
                <div>
                  <dt>Modalidad</dt>
                  <dd>{modalityLabels[l.modality]}</dd>
                </div>
              </dl>
            )}
            {l.serviceKind === 'TUTORING' && (
              <Link to={'/tutorias/ofertas/' + l.id}>Ver datos académicos y disponibilidad</Link>
            )}
            <Link to={'/incidentes/nuevo?type=LISTING&id=' + l.id}>Reportar esta publicación</Link>
            <h2>Acerca de esta publicación</h2>
            <p className="preserve-lines">{l.description}</p>
            <div className="seller-panel">
              <p className="eyebrow">PUBLICADO POR</p>
              <div className="seller-identity">
                <span className="seller-avatar">
                  {l.owner.avatarUrl && !avatarFailed ? (
                    <img
                      src={l.owner.avatarUrl}
                      alt={'Foto de ' + l.owner.displayName}
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    l.owner.displayName
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase())
                      .join('')
                  )}
                </span>
                <div>
                  <Link className="seller-name" to={'/oferentes/' + l.owner.id}>
                    {l.owner.displayName} <span aria-hidden="true">↗</span>
                  </Link>
                  <p>{l.owner.school?.name ?? 'Comunidad UNSCH'}</p>
                </div>
              </div>
              {l.owner.emailVerified && (
                <span className="institutional-verified">✓ @unsch.edu.pe · Correo verificado</span>
              )}
              <Reputation value={l.owner.reputation} />
              <div className="campus-safety">
                <strong>Una entrega segura, cerca de ti</strong>
                <ul>
                  <li>Coordinen en un lugar concurrido del campus UNSCH.</li>
                  <li>Revisa el producto y confirma la recepción solo al recibirlo.</li>
                  <li>
                    Realiza pagos externos al titular indicado y conserva tu comprobante privado.
                  </li>
                </ul>
              </div>
            </div>
          </article>
        </div>
      )}
    </>
  );
}
