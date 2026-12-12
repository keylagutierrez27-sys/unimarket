import { Link, useSearchParams } from 'react-router-dom';
import type { S3IncidentsPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, State, Pager } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function IncidentsPage() {
  const [s, set] = useSearchParams(),
    q = usePrivateQuery<S3IncidentsPage>('/me/incidents?' + s.toString());
  return (
    <>
      <h1>Mis incidentes</h1>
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
      <QueryState query={q} />
      <ul className="record-list">
        {q.data?.items.map((i) => (
          <li key={i.id}>
            <Link to={'/incidentes/' + i.id}>Incidente del {limaDate(i.createdAt)}</Link>
            <State value={i.status} />
            <span>
              {i.target.type === 'AGREEMENT'
                ? 'Acuerdo'
                : i.target.type === 'USER'
                  ? 'Perfil'
                  : 'Publicación'}
            </span>
          </li>
        ))}
      </ul>
      {q.data && !q.data.items.length && <p>No hay incidentes con estos filtros.</p>}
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
    </>
  );
}
