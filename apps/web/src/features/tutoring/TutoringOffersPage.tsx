import { useSearchParams, Link } from 'react-router-dom';
import type { S3OffersPage } from '@unimarket/contracts/slice3';
import type { SchoolDto } from '@unimarket/contracts/responses';
import { useQuery } from '../../app/use-query';
import { QueryState, Pager } from '../slice3/shared';
export function TutoringOffersPage() {
  const [s, set] = useSearchParams(),
    q = useQuery<S3OffersPage>('/tutoring/offers?' + s.toString()),
    schools = useQuery<{ items: SchoolDto[] }>('/schools');
  return (
    <section className="tutoring-offers-page">
      <h1>Tutorías académicas</h1>
      <p>
        Encuentra apoyo por curso y escuela. <Link to="/mis-tutorias">Gestionar mis tutorías</Link>{' '}
        · <Link to="/tutorias/reservas">Mis reservas</Link>
      </p>
      <form
        className="filters tutoring-filters"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            p = new URLSearchParams();
          for (const [k, v] of f) if (String(v)) p.set(k, String(v));
          set(p);
        }}
      >
        <label>
          Buscar tutorías
          <input name="q" defaultValue={s.get('q') ?? ''} />
        </label>
        <label>
          Curso
          <input name="course" defaultValue={s.get('course') ?? ''} />
        </label>
        <label>
          Escuela
          <select name="schoolId" defaultValue={s.get('schoolId') ?? ''}>
            <option value="">Todas las escuelas</option>
            {schools.data?.items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <button className="button">Buscar tutorías</button>
      </form>
      <QueryState query={q} />
      <div className="s3-grid">
        {q.data?.items.map((o) => (
          <article className="operation-card tutoring-offer-card" key={o.listingId}>
            <h2>
              <Link to={'/tutorias/ofertas/' + o.listingId}>{o.title}</Link>
            </h2>
            <p>
              {o.course} · {o.topic}
            </p>
            <p>
              {o.tutorName ?? 'Oferente'} · {o.schoolName ?? 'Escuela pendiente'} ·{' '}
              {o.durationMinutes ? o.durationMinutes + ' minutos' : 'Duración por definir'}
            </p>
            <p>
              {o.allowedModalities
                .map((m) => (m === 'ONLINE' ? 'En línea' : 'Presencial'))
                .join(' / ')}
            </p>
            <p className="price">
              {o.priceCents === null ? 'Por cotización' : 'S/ ' + (o.priceCents / 100).toFixed(2)}
            </p>
            {o.legacyIncomplete && <p>El tutor debe completar sus datos académicos.</p>}
          </article>
        ))}
      </div>
      {q.data && !q.data.items.length && (
        <p className="tutoring-empty">No hay tutorías con estos filtros.</p>
      )}
      {q.data && (
        <Pager
          value={q.data.pagination}
          onPage={(n) => {
            const next = new URLSearchParams(s);
            next.set('page', String(n));
            set(next);
          }}
        />
      )}
    </section>
  );
}
