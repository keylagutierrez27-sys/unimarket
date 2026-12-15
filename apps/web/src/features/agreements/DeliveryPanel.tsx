import type { S2Agreement } from '@unimarket/contracts/agreements';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback, date } from './shared';
export function DeliveryPanel({
  agreement: a,
  reload,
}: {
  agreement: S2Agreement;
  reload: () => void;
}) {
  const op = useOperation();
  return (
    <section className="operation-card">
      <h2>Entrega y recepción</h2>
      <p>
        Cumplimiento: {date(a.fulfilledAt)} · Recepción: {date(a.receivedAt)}
      </p>
      <OperationFeedback operation={op} reload={reload} />
      <div className="form-actions">
        {(
          [
            [
              'REPORT_FULFILLMENT',
              'fulfillment',
              a.listingType === 'PRODUCT' ? 'Informar entrega' : 'Informar cumplimiento',
            ],
            [
              'CONFIRM_RECEIPT',
              'receipt',
              a.listingType === 'PRODUCT' ? 'Confirmar entrega' : 'Confirmar recepción',
            ],
            ['COMPLETE', 'completion', 'Completar operación'],
          ] as const
        )
          .filter(([action]) => a.allowedActions.includes(action))
          .map(([action, path, label]) => (
            <button
              className="button"
              key={action}
              disabled={op.busy}
              onClick={() =>
                void op.run(
                  '/agreements/' + a.id + '/' + path,
                  { expectedVersion: a.version },
                  reload,
                )
              }
            >
              {label}
            </button>
          ))}
      </div>
      {a.status === 'ACCEPTED' && !a.allowedActions.includes('COMPLETE') && (
        <p>El cierre requiere acuerdo aceptado, dinero confirmado y recepción confirmada.</p>
      )}
    </section>
  );
}
