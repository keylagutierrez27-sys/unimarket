import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { PageDto, PrivateListingDto, ListingDto } from '@unimarket/contracts/responses';
import { useSession } from '../../app/session';
import { ApiError, errorMessage } from '../../app/api-client';
import { ErrorNotice, Empty, Loading, PageHeading } from '../../components/forms/feedback';
import { Pagination } from '../catalog/CatalogPage';
import { priceLabel, statusLabels } from '../catalog/format';
export function MyListingsPage() {
  const session = useSession(),
    location = useLocation(),
    [data, setData] = useState<PageDto<PrivateListingDto> | null>(null),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1),
    [busy, setBusy] = useState(''),
    [pending, setPending] = useState<{
      item: PrivateListingDto;
      status: ListingDto['status'];
    } | null>(null);
  const load = useCallback(async () => {
    try {
      setError('');
      setData(
        await session.request<PageDto<PrivateListingDto>>(
          `/me/listings?page=${page}${status ? '&status=' + status : ''}`,
        ),
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [session.request, page, status]);
  useEffect(() => {
    void load();
  }, [load]);
  async function change(item: PrivateListingDto, next: ListingDto['status']) {
    setBusy(item.listing.id);
    setError('');
    try {
      await session.request('/me/listings/' + item.listing.id + '/status', {
        method: 'POST',
        body: JSON.stringify({ expectedVersion: item.listing.version, status: next }),
      });
      setPending(null);
      await load();
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 409
          ? 'La publicación cambió. Recarga para ver su versión actual.'
          : errorMessage(e),
      );
    } finally {
      setBusy('');
    }
  }
  return (
    <>
      <PageHeading eyebrow="TU ESPACIO" title="Mis publicaciones">
        <p>Organiza lo que ofreces a tu comunidad.</p>
        <Link className="button" to="/mis-publicaciones/nueva">
          + Nueva publicación
        </Link>
      </PageHeading>
      {(location.state as { notice?: string } | null)?.notice && (
        <p className="notice success" role="status">
          {(location.state as { notice: string }).notice}
        </p>
      )}
      <div className="management-toolbar">
        <label>
          Disponibilidad
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos los estados</option>
            {Object.entries(statusLabels).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <button className="button secondary" onClick={() => void load()}>
          Recargar publicaciones
        </button>
      </div>
      <ErrorNotice message={error} />
      {!data && !error && <Loading />}
      {data && !data.items.length && (
        <Empty title="Tu espacio está por estrenarse">
          <p>Publica un producto o comparte un servicio.</p>
          <Link className="button" to="/mis-publicaciones/nueva">
            Crear mi primera publicación
          </Link>
        </Empty>
      )}
      {pending && (
        <div className="notice confirmation" role="alert">
          <p>
            ¿Marcar “{pending.item.listing.title}” como {statusLabels[pending.status].toLowerCase()}
            ? Este estado no se puede reactivar desde aquí.
          </p>
          <button
            className="button"
            disabled={!!busy}
            onClick={() => void change(pending.item, pending.status)}
          >
            Confirmar cambio
          </button>
          <button className="button secondary" disabled={!!busy} onClick={() => setPending(null)}>
            Cancelar cambio
          </button>
        </div>
      )}
      <div className="own-list">
        {data?.items.map((item) => (
          <article className="own-card surface" key={item.listing.id}>
            <div className="own-image">
              {item.imageIds[0] ? (
                <img src={'/api/v1/me/media/' + item.imageIds[0]} alt={item.listing.title} />
              ) : (
                <span aria-hidden="true">✦</span>
              )}
            </div>
            <div>
              <span className="status-badge">
                {statusLabels[item.listing.status]}
                {item.restricted ? ' · Restringida' : ''}
              </span>
              <h2>{item.listing.title}</h2>
              <p>
                {priceLabel(item.listing.priceCents)} · {item.listing.category.name}
              </p>
              <div className="own-actions">
                <Link
                  className="button secondary small"
                  to={'/mis-publicaciones/' + item.listing.id + '/editar'}
                >
                  Editar
                </Link>
                {!item.restricted && ['AVAILABLE', 'PAUSED'].includes(item.listing.status) && (
                  <>
                    <button
                      className="button secondary small"
                      disabled={!!busy || session.status !== 'authenticated'}
                      onClick={() =>
                        void change(
                          item,
                          item.listing.status === 'AVAILABLE' ? 'PAUSED' : 'AVAILABLE',
                        )
                      }
                    >
                      {item.listing.status === 'AVAILABLE' ? 'Pausar' : 'Reactivar'}
                    </button>
                    {item.listing.type === 'PRODUCT' && (
                      <button
                        className="button secondary small"
                        disabled={!!busy}
                        onClick={() => setPending({ item, status: 'SOLD' })}
                      >
                        Marcar vendido
                      </button>
                    )}
                    <button
                      className="button secondary small"
                      disabled={!!busy}
                      onClick={() => setPending({ item, status: 'UNAVAILABLE' })}
                    >
                      Marcar no disponible
                    </button>
                  </>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
      {data && <Pagination value={data.pagination} onPage={setPage} />}
    </>
  );
}
