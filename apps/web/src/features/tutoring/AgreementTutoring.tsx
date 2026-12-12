import { Link, useNavigate } from 'react-router-dom';
import type { S2Agreement } from '@unimarket/contracts/agreements';
import type { S3Mutation, S3ReservationsPage } from '@unimarket/contracts/slice3';
import { useSession } from '../../app/session';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { OperationFeedback } from '../agreements/shared';
import { limaDate } from '../slice3/policies';
export function AgreementTutoring({ agreement: a }: { agreement: S2Agreement }) {
  const { user } = useSession(),
    q = usePrivateQuery<S3ReservationsPage>(
      a.tutoringTerms ? '/me/tutoring/reservations?pageSize=50' : null,
    ),
    op = useOperation(),
    navigate = useNavigate();
  if (!a.tutoringTerms) return null;
  const own = q.data?.items.find((r) => r.agreementId === a.id);
  return (
    <section className="operation-card">
      <h2>Tutoría acordada</h2>
      <p>
        {limaDate(a.tutoringTerms.startAt)} — {limaDate(a.tutoringTerms.endAt)} ·{' '}
        {a.tutoringTerms.durationMinutes} minutos ·{' '}
        {a.tutoringTerms.modality === 'ONLINE' ? 'En línea' : 'Presencial'}
      </p>
      {own ? (
        <Link className="button" to={'/tutorias/reservas/' + own.id}>
          Ver reserva de tutoría
        </Link>
      ) : (
        a.status === 'ACCEPTED' &&
        a.buyerId === user?.id && (
          <button
            className="button"
            disabled={op.busy || q.loading}
            onClick={() =>
              void op.run<S3Mutation>(
                '/tutoring/reservations',
                { agreementId: a.id, expectedAgreementVersion: a.version },
                (r) => navigate('/tutorias/reservas/' + r.resource.id),
              )
            }
          >
            Crear reserva del acuerdo
          </button>
        )
      )}
      <p>La reserva se confirma tras verificar el pago y validar el horario sin solapamiento.</p>
      <Link to="/tutorias/reservas">Consultar mis reservas</Link>
      <OperationFeedback operation={op} reload={q.reload} />
    </section>
  );
}
