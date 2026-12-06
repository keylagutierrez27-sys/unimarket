import { useState, type FormEvent } from 'react';
import type { FacultyDto } from '@unimarket/contracts/responses';
import { parseSoles, centsInput } from './format';
import { ErrorNotice } from '../../components/forms/feedback';
export interface CategoryDto {
  id: string;
  name: string;
  listingType: 'PRODUCT' | 'SERVICE';
}
export function CatalogFilters({
  params,
  categories,
  faculties,
  onApply,
}: {
  params: URLSearchParams;
  categories: CategoryDto[];
  faculties: FacultyDto[];
  onApply(next: URLSearchParams): void;
}) {
  const [error, setError] = useState(''),
    [open, setOpen] = useState(false);
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget),
      next = new URLSearchParams();
    try {
      const min = parseSoles(String(values.get('minimum') ?? ''), true),
        max = parseSoles(String(values.get('maximum') ?? ''), true);
      if (min !== undefined && max !== undefined && min > max)
        throw new Error('El precio mínimo no puede superar al máximo.');
      for (const name of ['q', 'type', 'categoryId', 'modality', 'facultyId', 'minRating']) {
        const v = String(values.get(name) ?? '').trim();
        if (v) next.set(name, v);
      }
      if (min !== undefined) next.set('minPriceCents', String(min));
      if (max !== undefined) next.set('maxPriceCents', String(max));
      setError('');
      onApply(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisa los filtros.');
    }
  }
  return (
    <section className="filter-section" aria-label="Buscar y filtrar">
      <button
        className="button secondary mobile-filter-toggle"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="catalog-filters"
      >
        Buscar y filtrar {open ? '−' : '+'}
      </button>
      <form
        id="catalog-filters"
        className={'filter-panel ' + (open ? '' : 'hidden-mobile')}
        onSubmit={apply}
        key={params.toString()}
      >
        <div className="section-title">
          <h2>Encuentra tu próxima oferta</h2>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setError('');
              onApply(new URLSearchParams());
            }}
          >
            Limpiar
          </button>
        </div>
        <ErrorNotice message={error} />
        <label>
          ¿Qué estás buscando?
          <input
            name="q"
            type="search"
            maxLength={200}
            defaultValue={params.get('q') ?? ''}
            placeholder="Un libro, una tutoría…"
          />
        </label>
        <label>
          Tipo
          <select name="type" defaultValue={params.get('type') ?? ''}>
            <option value="">Productos y servicios</option>
            <option value="PRODUCT">Productos</option>
            <option value="SERVICE">Servicios</option>
          </select>
        </label>
        <label>
          Categoría
          <select name="categoryId" defaultValue={params.get('categoryId') ?? ''}>
            <option value="">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <div className="two-columns">
          <label>
            Precio mínimo (S/)
            <input
              name="minimum"
              inputMode="decimal"
              defaultValue={
                params.has('minPriceCents') ? centsInput(Number(params.get('minPriceCents'))) : ''
              }
              placeholder="Desde"
            />
          </label>
          <label>
            Precio máximo (S/)
            <input
              name="maximum"
              inputMode="decimal"
              defaultValue={
                params.has('maxPriceCents') ? centsInput(Number(params.get('maxPriceCents'))) : ''
              }
              placeholder="Hasta"
            />
          </label>
        </div>
        <label>
          Modalidad
          <select name="modality" defaultValue={params.get('modality') ?? ''}>
            <option value="">Cualquier modalidad</option>
            <option value="IN_PERSON">Presencial</option>
            <option value="ONLINE">Virtual</option>
            <option value="BOTH">Presencial y virtual</option>
          </select>
          <small>La modalidad corresponde a servicios.</small>
        </label>
        <label>
          Facultad del oferente
          <select name="facultyId" defaultValue={params.get('facultyId') ?? ''}>
            <option value="">Todas las facultades</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Valoración mínima
          <select name="minRating" defaultValue={params.get('minRating') ?? ''}>
            <option value="">Con o sin valoraciones</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} o más
              </option>
            ))}
          </select>
        </label>
        <button className="button" type="submit">
          Buscar ofertas <span aria-hidden="true">→</span>
        </button>
      </form>
    </section>
  );
}
