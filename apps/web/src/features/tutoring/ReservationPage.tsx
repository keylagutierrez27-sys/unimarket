import { useParams, Link } from 'react-router-dom';
import type { S3Reservation } from '@unimarket/contracts/slice3';
import type { S2Agreement } from '@unimarket/contracts/agreements';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { QueryState, State } from '../slice3/shared';
import { OperationFeedback, StateBadges } from '../agreements/shared';
import { SessionAccessPanel } from './SessionAccessPanel';
import { ReschedulePanel } from './ReschedulePanel';
import { limaDate } from '../slice3/policies';
export function ReservationPage() {
  const { id } = useParams(),
    q = usePrivateQuery<S3Reservation>('/tutoring/reservations/' + id),
    a = usePrivateQuery<S2Agreement>(q.data ? '/agreements/' + q.data.agreementId : null),
    op = useOperation(),
    r = q.data;
  const reload = () => {
    q.reload();
    a.reload();
  };
  return (
    <>
      <Link to="/tutorias/reservas">← Mis reservas</Link>
      <h1>Detalle de reserva</h1>
      <QueryState query={q} />
      {r && (
        <>
          <section className="operation-card">
            <h2>Sesión académica</h2>
            <p>
              America/Lima: {limaDate(r.startAt)} — {limaDate(r.endAt)}
            </p>
            <p>Modalidad: {r.modality === 'ONLINE' ? 'En línea' : 'Presencial'}</p>
            <p>
              Reserva: <State value={r.status} /> · Pago: <State value={r.paymentStatus} />
            </p>
            {a.data && <StateBadges agreement={a.data} />}
            <Link to={'/acuerdos/' + r.agreementId}>Ver acuerdo y cumplimiento</Link>
            {r.legacyTermsUnavailable && (
              <p>
                Los términos de esta reserva anterior están incompletos; no se infieren horarios
                desde texto.
              </p>
            )}
            {r.lastConfirmationCode && r.lastConfirmationCode !== 'CONFIRMED' && (
              <p role="status">
                El pago puede estar confirmado sin haber obtenido horario. Resultado:{' '}
                {r.lastConfirmationCode === 'SCHEDULE_CONFLICT'
                  ? 'Conflicto de horario'
                  : r.lastConfirmationCode === 'AVAILABILITY_CHANGED'
                    ? 'La disponibilidad cambió'
                    : 'Revisar estado del acuerdo'}
                . Reintentar no registra otro pago.
              </p>
            )}
            <OperationFeedback operation={op} reload={reload} />
            {r.allowedActions.includes('CONFIRM_RESERVATION') && (
              <button
                className="button"
                disabled={op.busy}
                onClick={() =>
                  void op.run(
                    '/tutoring/reservations/' + r.id + '/confirmation',
                    { expectedVersion: r.version },
                    reload,
                  )
                }
              >
                Reintentar confirmación
              </button>
            )}
            <button className="button secondary" onClick={reload}>
              Actualizar reserva
            </button>
          </section>
          <ReschedulePanel reservation={r} reload={reload} />
          <SessionAccessPanel reservation={r} reload={reload} />
        </>
      )}
    </>
  );
}
