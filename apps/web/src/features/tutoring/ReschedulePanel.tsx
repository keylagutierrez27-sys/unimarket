import { useState } from 'react';
import type { S3Reservation, S3ReschedulesList } from '@unimarket/contracts/slice3';
import type { S2TutoringSelection } from '@unimarket/contracts/agreements';
import { useSession } from '../../app/session';
import { useOperation, usePrivateQuery } from '../../app/use-operation';
import { RequestSlotDialog } from './RequestSlotDialog';
import { OperationFeedback } from '../agreements/shared';
import { QueryState, State } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function ReschedulePanel({
  reservation: r,
  reload,
}: {
  reservation: S3Reservation;
  reload: () => void;
}) {
  const { user } = useSession(),
    q = usePrivateQuery<S3ReschedulesList>('/tutoring/reservations/' + r.id + '/reschedules'),
    op = useOperation(),
    [selection, setSelection] = useState<S2TutoringSelection | null>(null);
  const refresh = () => {
    q.reload();
    reload();
  };
  const canPropose =
    r.allowedActions.includes('PROPOSE_RESCHEDULE') &&
    (r.rescheduleCount ?? 2) < 2 &&
    Date.parse(r.proposalDeadlineAt) >= Date.now();
  return (
    <section className="operation-card">
      <h2>Reprogramación de sesión</h2>
      <p>
        Cambios aceptados: {r.rescheduleCount ?? 'No disponible'} / 2. Plazo para solicitar:{' '}
        {limaDate(r.proposalDeadlineAt)} (Lima).
      </p>
      <p>
        Siempre requiere consentimiento de la contraparte y solicitud al menos 12 horas antes del
        horario vigente. El horario no cambia al enviar una propuesta.
      </p>
      <QueryState query={q} />
      {q.data && !q.data.items.length && <p>Sin propuestas de reprogramación.</p>}
      {q.data?.items.map((p) => (
        <article className="notice" key={p.id}>
          <State value={p.status} />
          <p>
            Vigente al proponer: {limaDate(p.previousStartAt)} — {limaDate(p.previousEndAt)}
          </p>
          <p>
            Propuesto: {limaDate(p.startAt)} — {limaDate(p.endAt)}
          </p>
          {p.status === 'PROPOSED' && p.proposedBy !== user?.id && r.status === 'CONFIRMED' && (
            <div className="form-actions">
              {(['ACCEPT', 'REJECT'] as const).map((decision) => (
                <button
                  key={decision}
                  className="button secondary"
                  disabled={
                    op.busy || (decision === 'ACCEPT' && p.reservationVersion !== r.version)
                  }
                  onClick={() =>
                    void op.run(
                      '/tutoring/reservations/' + r.id + '/reschedules/' + p.id + '/decision',
                      {
                        expectedVersion: p.version,
                        expectedReservationVersion: r.version,
                        decision,
                      },
                      refresh,
                    )
                  }
                >
                  {decision === 'ACCEPT' ? 'Aceptar nuevo horario' : 'Rechazar nuevo horario'}
                </button>
              ))}
            </div>
          )}
          {p.status === 'PROPOSED' && p.reservationVersion !== r.version && (
            <p>La reserva cambió; actualiza el estado y revisa esta propuesta.</p>
          )}
        </article>
      ))}
      {canPropose && (
        <form
          className="operation-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (selection)
              void op.run(
                '/tutoring/reservations/' + r.id + '/reschedules',
                {
                  expectedVersion: r.version,
                  availabilityId: selection.availabilityId,
                  startAt: selection.startAt,
                  endAt: selection.endAt,
                },
                () => {
                  setSelection(null);
                  refresh();
                },
              );
          }}
        >
          <h3>Solicitar reprogramación</h3>
          <RequestSlotDialog
            offer={{
              tutorId: r.tutorId,
              durationMinutes: (Date.parse(r.endAt) - Date.parse(r.startAt)) / 60000,
              allowedModalities: [r.modality],
            }}
            onSelection={setSelection}
          />
          <button className="button" disabled={op.busy || !selection}>
            Enviar propuesta de horario
          </button>
        </form>
      )}
      {!canPropose && (
        <p>No se puede proponer: revisa la cuota, el plazo y el estado de la reserva.</p>
      )}
      <OperationFeedback operation={op} reload={refresh} />
    </section>
  );
}
