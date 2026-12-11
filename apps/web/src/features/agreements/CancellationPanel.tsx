import type { S2Agreement } from '@unimarket/contracts/agreements';
import { useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback, labels, date } from './shared';
export function CancellationPanel({
  agreement: a,
  reload,
}: {
  agreement: S2Agreement;
  reload: () => void;
}) {
  const op = useOperation(),
    [reason, setReason] = useDraft('cancellation:' + a.id, () => ''),
    active = ['PENDING_ACCEPTANCE', 'ACCEPTED'].includes(a.status);
  return (
    <section className="operation-card operation-form">
      <h2>Cancelación o anulación mutua</h2>
      {a.cancellation && (
        <div>
          <p>
            {a.cancellation.mode === 'MUTUAL'
              ? 'Anulación mutua'
              : a.cancellation.mode === 'UNILATERAL'
                ? 'Cancelación unilateral'
                : 'Cancelación legada'}{' '}
            · {labels[a.cancellation.status] ?? a.cancellation.status}
          </p>
          <p>{a.cancellation.reason}</p>
          <p>{date(a.cancellation.createdAt)}</p>
        </div>
      )}
      <OperationFeedback operation={op} reload={reload} />
      {active && (
        <>
          {!a.allowedActions.includes('CANCEL_UNILATERAL') && (
            <p>
              La cancelación unilateral está bloqueada porque el dinero fue confirmado o el
              cumplimiento ya fue informado. Puedes proponer una anulación de mutuo acuerdo.
            </p>
          )}
          {(a.allowedActions.includes('CANCEL_UNILATERAL') ||
            a.allowedActions.includes('PROPOSE_MUTUAL_CANCELLATION')) && (
            <>
              <label>
                Motivo de cancelación o anulación
                <textarea
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="form-actions">
                {a.allowedActions.includes('CANCEL_UNILATERAL') && (
                  <button
                    className="button secondary"
                    disabled={op.busy || !reason.trim()}
                    onClick={() =>
                      void op.run(
                        '/agreements/' + a.id + '/cancellations',
                        { expectedVersion: a.version, mode: 'UNILATERAL', reason },
                        reload,
                      )
                    }
                  >
                    Cancelar acuerdo
                  </button>
                )}
                {a.allowedActions.includes('PROPOSE_MUTUAL_CANCELLATION') && (
                  <button
                    className="button secondary"
                    disabled={op.busy || !reason.trim()}
                    onClick={() =>
                      void op.run(
                        '/agreements/' + a.id + '/cancellations',
                        { expectedVersion: a.version, mode: 'MUTUAL', reason },
                        reload,
                      )
                    }
                  >
                    Proponer anulación mutua
                  </button>
                )}
              </div>
            </>
          )}
          {a.allowedActions.includes('DECIDE_MUTUAL_CANCELLATION') && a.cancellation && (
            <div className="form-actions">
              {(['ACCEPT', 'REJECT'] as const).map((decision) => (
                <button
                  className="button secondary"
                  key={decision}
                  disabled={op.busy}
                  onClick={() =>
                    void op.run(
                      '/agreements/' + a.id + '/cancellations/' + a.cancellation!.id + '/decision',
                      {
                        expectedVersion: a.version,
                        expectedCancellationVersion: a.cancellation!.version,
                        decision,
                      },
                      reload,
                    )
                  }
                >
                  {decision === 'ACCEPT' ? 'Aceptar anulación' : 'Rechazar anulación'}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
