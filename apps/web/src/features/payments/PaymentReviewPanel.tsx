import type { S2Agreement, S2PaymentDetail } from '@unimarket/contracts/payments';
import { useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { money, date, OperationFeedback } from '../agreements/shared';
import { PrivateEvidence } from './PrivateEvidence';
import { methodLabels } from './PaymentMethodsPage';
export function PaymentReviewPanel({
  agreement: a,
  detail,
  reload,
}: {
  agreement: S2Agreement;
  detail: S2PaymentDetail;
  reload: () => void;
}) {
  const op = useOperation(),
    [reason, setReason] = useDraft('observation:' + a.id, () => ''),
    body = {
      expectedVersion: a.version,
      expectedPaymentVersion: a.payment.version,
      expectedReportVersion: a.payment.currentReportVersion,
    };
  return (
    <section className="operation-card">
      <h2>Reportes y revisión del pago</h2>
      <dl className="facts">
        <div>
          <dt>Acordado</dt>
          <dd>{money(a.amountCents)}</dd>
        </div>
        <div>
          <dt>Reportado</dt>
          <dd>{money(a.payment.reportedAmountCents)}</dd>
        </div>
        <div>
          <dt>Confirmado</dt>
          <dd>{money(a.payment.confirmedAmountCents)}</dd>
        </div>
      </dl>
      {!detail.reports.length && <p>Aún no se ha reportado un pago.</p>}
      {detail.reports.map((r) => (
        <article className="report-entry" key={r.reportVersion}>
          <h3>
            Reporte {r.reportVersion} · {money(r.amountCents)}
          </h3>
          <p>
            {methodLabels[r.method]} · Fecha de pago: {date(r.paidAt)}
          </p>
          {r.amountMismatch && (
            <p className="notice">El monto reportado difiere del monto acordado.</p>
          )}
          {r.reference && <p>Referencia: {r.reference}</p>}
          {r.clarification && <p>Aclaración: {r.clarification}</p>}
          {r.detailsSnapshot ? (
            <details>
              <summary>Instrucciones utilizadas en este reporte</summary>
              <p>
                {methodLabels[r.detailsSnapshot.method]} · {r.detailsSnapshot.holderName} ·{' '}
                {r.detailsSnapshot.destination}
              </p>
            </details>
          ) : (
            <p>El registro legado no conserva instrucciones históricas.</p>
          )}
          <PrivateEvidence
            path={'/agreements/' + a.id + '/evidence/' + r.evidenceId}
            label={'comprobante del reporte ' + r.reportVersion}
          />
        </article>
      ))}
      <OperationFeedback operation={op} reload={reload} />
      {a.allowedActions.includes('CONFIRM_PAYMENT') && (
        <div className="operation-form">
          <p>
            Revisa tu cuenta antes de confirmar el dinero recibido para el reporte{' '}
            {a.payment.currentReportVersion}.
          </p>
          <button
            className="button"
            disabled={op.busy}
            onClick={() => void op.run('/payments/' + a.payment.id + '/confirmation', body, reload)}
          >
            Confirmar dinero recibido
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void op.run(
                '/payments/' + a.payment.id + '/observation',
                { ...body, reason },
                reload,
              );
            }}
          >
            <label>
              Motivo de observación
              <textarea
                required
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button className="button secondary" disabled={op.busy || !reason.trim()}>
              Observar pago
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
