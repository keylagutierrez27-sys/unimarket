import { Link, useSearchParams } from 'react-router-dom';
import type { S3ReservationsPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, State, Pager } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function ReservationsPage() {
  const [s, set] = useSearchParams(),
    q = usePrivateQuery<S3ReservationsPage>('/me/tutoring/reservations?' + s.toString());
  return (
    <>
      <h1>Mis reservas de tutoría</h1>
      <p>
        <Link to="/tutorias">Buscar tutorías</Link> ·{' '}
        <Link to="/mis-tutorias">Gestionar disponibilidad</Link>
      </p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            p = new URLSearchParams();
          for (const [k, v] of f) if (v) p.set(k, String(v));
          set(p);
        }}
      >
        <label>
          Participación
          <select name="role" defaultValue={s.get('role') ?? ''}>
            <option value="">Tutor y estudiante</option>
            <option value="tutor">Como tutor</option>
            <option value="student">Como estudiante</option>
          </select>
        </label>
        <label>
          Estado de reserva
          <select name="status" defaultValue={s.get('status') ?? ''}>
            <option value="">Todos</option>
            {['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'REJECTED'].map((v) => (
              <option key={v} value={v}>
                {v === 'PENDING_PAYMENT'
                  ? 'Pendiente de pago'
                  : v === 'CONFIRMED'
                    ? 'Confirmada'
                    : v === 'CANCELLED'
                      ? 'Cancelada'
                      : 'Rechazada'}
              </option>
            ))}
          </select>
        </label>
        <button className="button">Filtrar reservas</button>
      </form>
      <QueryState query={q} />
      <ul className="record-list">
        {q.data?.items.map((r) => (
          <li key={r.id}>
            <Link to={'/tutorias/reservas/' + r.id}>{limaDate(r.startAt)}</Link>
            <State value={r.status} />
            <span>
              Pago: <State value={r.paymentStatus} />
            </span>
          </li>
        ))}
      </ul>
      {q.data && !q.data.items.length && <p>No hay reservas con estos filtros.</p>}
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
