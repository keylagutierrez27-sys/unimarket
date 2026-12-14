import { Link, useSearchParams } from 'react-router-dom';
import type { S3IncidentsPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, State, Pager } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function IncidentsPage() {
  const [s, set] = useSearchParams(),
    q = usePrivateQuery<S3IncidentsPage>('/me/incidents?' + s.toString());
  return (
    <section className="personal-workspace personal-workspace--narrow incidents-workspace">
      <header className="personal-page-heading">
        <p className="eyebrow">TU COMUNIDAD</p>
        <h1>Mis incidentes</h1>
      </header>
      <div className="personal-toolbar">
        <Link className="button" to="/incidentes/nuevo">
          Reportar un incidente
        </Link>
        <label>
          Estado del incidente
          <select
            value={s.get('status') ?? ''}
            onChange={(e) => set(e.target.value ? { status: e.target.value } : {})}
          >
            <option value="">Todos</option>
            <option value="OPEN">Abiertos</option>
            <option value="IN_REVIEW">En revisión</option>
            <option value="RESOLVED">Resueltos</option>
          </select>
        </label>
      </div>
      <QueryState query={q} />
      <ul className="record-list personal-records">
        {q.data?.items.map((i) => (
          <li key={i.id} className="incident-card">
            <span className="personal-item-icon" aria-hidden="true">
              !
            </span>
            <div className="personal-item-copy">
              <Link to={'/incidentes/' + i.id}>Incidente del {limaDate(i.createdAt)}</Link>
              <span className="personal-item-kind">
                {i.target.type === 'AGREEMENT'
                  ? 'Acuerdo'
                  : i.target.type === 'USER'
                    ? 'Perfil'
                    : 'Publicación'}
              </span>
            </div>
            <span className={'incident-state incident-state--' + i.status.toLowerCase()}>
              <State value={i.status} />
            </span>
          </li>
        ))}
      </ul>
      {q.data && !q.data.items.length && (
        <p className="personal-empty">No hay incidentes con estos filtros.</p>
      )}
      {q.data && (
        <div className="personal-pagination">
          <Pager
            value={q.data.pagination}
            onPage={(n) => {
              const next = new URLSearchParams(s);
              next.set('page', String(n));
              set(next);
            }}
          />
        </div>
      )}
    </section>
  );
}
