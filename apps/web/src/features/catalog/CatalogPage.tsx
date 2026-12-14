import { useSearchParams } from 'react-router-dom';
import type { FacultyDto, ListingDto, PageDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { CatalogFilters, type CategoryDto } from './CatalogFilters';
import { ListingCard } from './ListingCard';
import { ErrorNotice, Loading, Empty } from '../../components/forms/feedback';
export function Pagination({
  value,
  onPage,
}: {
  value: PageDto<unknown>['pagination'];
  onPage(page: number): void;
}) {
  return value.totalPages > 1 ? (
    <nav className="pagination" aria-label="Páginas del catálogo">
      <button
        className="button secondary"
        disabled={value.page <= 1}
        onClick={() => onPage(value.page - 1)}
      >
        Anterior
      </button>
      <span>
        Página {value.page} de {value.totalPages}
      </span>
      <button
        className="button secondary"
        disabled={value.page >= value.totalPages}
        onClick={() => onPage(value.page + 1)}
      >
        Siguiente
      </button>
    </nav>
  ) : null;
}
export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const catalog = useQuery<PageDto<ListingDto>>('/catalog?' + params.toString()),
    categories = useQuery<{ items: CategoryDto[] }>('/categories'),
    faculties = useQuery<{ items: FacultyDto[] }>('/faculties');
  return (
    <>
      <section className="catalog-hero">
        <div>
          <p className="eyebrow">EL PUNTO DE ENCUENTRO DE LA UNSCH</p>
          <h1>
            Lo que necesitas,
            <br />
            <em>en tu comunidad.</em>
          </h1>
          <p>
            Descubre libros con otra historia y habilidades que pueden ayudarte.
            <br className="desktop-only" /> Encuentra, compara y conecta con estudiantes como tú.
          </p>
        </div>
        <div className="hero-note">
          <img
            src="/images/unsch-campus.jfif"
            alt="Ingreso al campus de la Universidad Nacional de San Cristóbal de Huamanga"
            width={1376}
            height={768}
            fetchPriority="high"
          />
          <div className="hero-note-copy">
            <strong>
              Una comunidad.
              <br />
              Muchas posibilidades.
            </strong>
            <small>Libros · Artículos · Servicios</small>
          </div>
        </div>
      </section>
      <div className="catalog-layout">
        <CatalogFilters
          params={params}
          categories={categories.data?.items ?? []}
          faculties={faculties.data?.items ?? []}
          onApply={setParams}
        />
        <section aria-label="Resultados del catálogo">
          <div className="results-heading">
            <div>
              <p className="eyebrow">EXPLORA EL CAMPUS</p>
              <h2>Lo último en UniMarket</h2>
            </div>
            <p aria-live="polite">
              {catalog.data ? `${catalog.data.pagination.total} publicaciones` : 'Buscando…'}
            </p>
          </div>
          {(categories.error || faculties.error) && (
            <div className="notice error" role="alert">
              No pudimos cargar todos los filtros.{' '}
              <button
                onClick={() => {
                  categories.reload();
                  faculties.reload();
                }}
              >
                Reintentar filtros
              </button>
            </div>
          )}
          <ErrorNotice message={catalog.error}>
            {catalog.error && <button onClick={catalog.reload}>Reintentar</button>}
          </ErrorNotice>
          {catalog.loading && <Loading />}
          {catalog.data && !catalog.data.items.length && (
            <Empty title="Aún no hay coincidencias">
              <p>Prueba con otras palabras o ajusta los filtros.</p>
              <button className="button secondary" onClick={() => setParams({})}>
                Ver todo el catálogo
              </button>
            </Empty>
          )}
          {catalog.data && (
            <>
              <div className="listing-grid">
                {catalog.data.items.map((l) => (
                  <ListingCard key={l.id} listing={l} />
                ))}
              </div>
              <Pagination
                value={catalog.data.pagination}
                onPage={(page) => {
                  const next = new URLSearchParams(params);
                  next.set('page', String(page));
                  setParams(next);
                }}
              />
            </>
          )}
        </section>
      </div>
    </>
  );
}
