import { RequestDialog } from '../agreements/RequestDialog';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ListingDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import { Reputation } from './ListingCard';
import { priceLabel, modalityLabels } from './format';
export function ListingDetailPage() {
  const { id } = useParams(),
    query = useQuery<ListingDto>('/listings/' + id);
  const [selected, setSelected] = useState(0);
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
            <span className="badge inline">{l.category.name}</span>
            <h1>{l.title}</h1>
            <p className="price large">{priceLabel(l.priceCents)}</p>
            <dl className="facts">
              <div>
                <dt>Tipo</dt>
                <dd>{l.type === 'PRODUCT' ? 'Producto' : 'Servicio'}</dd>
              </div>
              {l.condition && (
                <div>
                  <dt>Conservación</dt>
                  <dd>
                    {
                      { LIKE_NEW: 'Como nuevo', GOOD: 'Buen estado', FAIR: 'Con detalles' }[
                        l.condition
                      ]
                    }
                  </dd>
                </div>
              )}
              {l.modality && (
                <div>
                  <dt>Modalidad</dt>
                  <dd>{modalityLabels[l.modality]}</dd>
                </div>
              )}
            </dl>
            {l.serviceKind === 'TUTORING' && (
              <Link to={'/tutorias/ofertas/' + l.id}>Ver datos académicos y disponibilidad</Link>
            )}
            <RequestDialog listing={l} />
            <Link to={'/incidentes/nuevo?type=LISTING&id=' + l.id}>Reportar esta publicación</Link>
            <h2>Acerca de esta publicación</h2>
            <p className="preserve-lines">{l.description}</p>
            <div className="seller-panel">
              <p className="eyebrow">PUBLICADO POR</p>
              <Link className="seller-name" to={'/oferentes/' + l.owner.id}>
                {l.owner.displayName} <span aria-hidden="true">↗</span>
              </Link>
              <p>{l.owner.school?.name ?? 'Comunidad UNSCH'}</p>
              <span className="verified">✓ Correo verificado</span>
              <Reputation value={l.owner.reputation} />
            </div>
          </article>
        </div>
      )}
    </>
  );
}
