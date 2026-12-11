import type { S2Agreement, S2Refund } from '@unimarket/contracts/payments';
import { useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { money, OperationFeedback, labels } from '../agreements/shared';
import { EvidenceUploader } from './EvidenceUploader';
import { PrivateEvidence } from './PrivateEvidence';
export function RefundPanel({
  agreement: a,
  refund,
  reload,
}: {
  agreement: S2Agreement;
  refund: S2Refund | null;
  reload: () => void;
}) {
  const op = useOperation(),
    [draft, setDraft, clear] = useDraft('refund:' + a.id, () => ({ reason: '', evidenceId: '' }));
  return (
    <section className="operation-card operation-form">
      <h2>Reembolso externo</h2>
      <p>
        El reembolso registra una devolución que realizas fuera de UniMarket y conserva el estado
        original del pago.
      </p>
      {refund && (
        <>
          <p>
            Estado: {labels[refund.status]} · {money(refund.amountCents)}
          </p>
          <p>{refund.reason}</p>
          {refund.legacySourceUnavailable && (
            <p>Registro legado sin referencia financiera verificable.</p>
          )}
          {refund.evidenceId ? (
            <PrivateEvidence
              path={'/agreements/' + a.id + '/evidence/' + refund.evidenceId}
              label="comprobante de reembolso"
            />
          ) : (
            <p>El registro legado no conserva comprobante.</p>
          )}
        </>
      )}
      <OperationFeedback operation={op} reload={reload} />
      {a.allowedActions.includes('REPORT_REFUND') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void op.run(
              '/agreements/' + a.id + '/refunds',
              {
                expectedVersion: a.version,
                expectedPaymentVersion: a.payment.version,
                amountCents: a.cancellation?.sourceAmountCents,
                reason: draft.reason,
                evidenceId: draft.evidenceId,
              },
              () => {
                clear();
                reload();
              },
            );
          }}
        >
          <p>
            Devolución total: <strong>{money(a.cancellation?.sourceAmountCents ?? null)}</strong>
          </p>
          <label>
            Motivo del reembolso
            <textarea
              required
              maxLength={1000}
              value={draft.reason}
              onChange={(e) => setDraft({ ...draft, reason: e.target.value })}
            />
          </label>
          <EvidenceUploader
            purpose="REFUND_PROOF"
            agreementId={a.id}
            value={draft.evidenceId}
            onChange={(evidenceId) => setDraft({ ...draft, evidenceId })}
            disabled={op.busy}
          />
          <button
            className="button"
            disabled={op.busy || !draft.evidenceId || !draft.reason.trim()}
          >
            Registrar reembolso externo
          </button>
        </form>
      )}
      {a.allowedActions.includes('CONFIRM_REFUND') && (
        <button
          className="button"
          disabled={op.busy}
          onClick={() =>
            void op.run(
              '/payments/refunds/' + a.refund.id + '/confirmation',
              { expectedVersion: a.version, expectedRefundVersion: a.refund.version },
              reload,
            )
          }
        >
          Confirmar recepción del reembolso
        </button>
      )}
    </section>
  );
}
