import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { S2Agreement, S2PaymentDetailsList } from '@unimarket/contracts/payments';
import { useDraft } from '../../app/session';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import { cents, money, OperationFeedback } from '../agreements/shared';
import { EvidenceUploader } from './EvidenceUploader';
import { PrivateEvidence } from './PrivateEvidence';
import { methodLabels } from './PaymentMethodsPage';
export function AcceptedInstructions({ agreementId }: { agreementId: string }) {
  const q = usePrivateQuery<S2PaymentDetailsList>(
    '/agreements/' + agreementId + '/payment-details',
  );
  return (
    <section className="operation-card">
      <h2>Datos de cobro del vendedor</h2>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button onClick={q.reload}>Reintentar</button>
      </ErrorNotice>
      {q.data?.items.map((d) => (
        <article key={d.id}>
          <h3>{methodLabels[d.method]}</h3>
          <p>
            {d.holderName} · {d.destination}
          </p>
          {d.qrMediaId && (
            <PrivateEvidence
              path={'/agreements/' + agreementId + '/payment-details/' + d.id + '/qr'}
              label="QR de cobro"
            />
          )}
        </article>
      ))}
      {q.data && !q.data.items.length && (
        <p>El vendedor todavía no tiene medios de cobro activos.</p>
      )}
    </section>
  );
}
export function PaymentReportForm({
  agreement: a,
  reload,
}: {
  agreement: S2Agreement;
  reload: () => void;
}) {
  const q = usePrivateQuery<S2PaymentDetailsList>('/agreements/' + a.id + '/payment-details'),
    op = useOperation(),
    [error, setError] = useState(''),
    [draft, setDraft, clear] = useDraft('report:' + a.id, () => ({
      detailsId: '',
      detailsVersion: 0,
      amount: (a.amountCents / 100).toFixed(2),
      paidAt: '',
      reference: '',
      evidenceId: '',
      clarification: '',
    })),
    observed = a.payment.status === 'OBSERVED',
    validationId = useId();
  function validateReport() {
    if (!draft.detailsId) return 'Selecciona y revisa el medio de cobro utilizado.';
    if (q.loading) return 'Espera a que se consulten los medios de cobro.';
    const selected = q.data?.items.find((d) => d.id === draft.detailsId);
    if (!selected?.active || selected.version !== draft.detailsVersion)
      return 'El medio cambió o no está disponible. Selecciona y revisa un medio vigente.';
    try {
      cents(draft.amount);
    } catch (e) {
      return e instanceof Error ? e.message : 'Ingresa un monto válido.';
    }
    if (!draft.paidAt || !Number.isFinite(Date.parse(draft.paidAt)))
      return 'Completa una fecha de pago válida.';
    if (!draft.evidenceId) return 'Adjunta un comprobante privado.';
    if (observed && !draft.clarification.trim())
      return 'Completa la aclaración del pago observado.';
    return '';
  }
  const validation = validateReport();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (validation) throw new Error(validation);
      const amountCents = cents(draft.amount),
        paidAt = new Date(draft.paidAt).toISOString();
      await op.run(
        '/agreements/' + a.id + '/payment-reports',
        {
          expectedVersion: a.version,
          expectedPaymentVersion: a.payment.version,
          expectedReportVersion: a.payment.currentReportVersion,
          paymentDetailsId: draft.detailsId,
          expectedDetailsVersion: draft.detailsVersion,
          amountCents,
          paidAt,
          reference: draft.reference,
          evidenceId: draft.evidenceId,
          ...(observed ? { clarification: draft.clarification.trim() } : {}),
        },
        () => {
          clear();
          reload();
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisa los datos.');
    }
  }
  return (
    <form className="operation-card operation-form" onSubmit={(e) => void submit(e)}>
      <h2>{observed ? 'Aclarar pago observado' : 'Reportar pago externo'}</h2>
      <p>
        Monto acordado: {money(a.amountCents)}. Adjuntar un comprobante requiere confirmación manual
        del vendedor.
      </p>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button type="button" onClick={q.reload}>
          Reintentar medios de cobro
        </button>
      </ErrorNotice>
      <label>
        Medio utilizado
        <select
          required
          value={draft.detailsId}
          onChange={(e) => {
            const d = q.data?.items.find((d) => d.id === e.target.value);
            setDraft((current) => ({
              ...current,
              detailsId: d?.id ?? '',
              detailsVersion: d?.version ?? 0,
            }));
          }}
        >
          <option value="">Selecciona y revisa el medio vigente</option>
          {q.data?.items.map((d) => (
            <option key={d.id} value={d.id}>
              {methodLabels[d.method]} · {d.holderName} · {d.destination} (v{d.version})
            </option>
          ))}
        </select>
      </label>
      {draft.detailsId &&
        q.data?.items.find((d) => d.id === draft.detailsId)?.version !== draft.detailsVersion && (
          <p role="alert">
            El medio cambió. Selecciona nuevamente el medio y revisa el destino antes de enviar.
          </p>
        )}
      <label>
        Monto reportado (S/)
        <input
          required
          inputMode="decimal"
          value={draft.amount}
          onChange={(e) => setDraft((current) => ({ ...current, amount: e.target.value }))}
        />
      </label>
      <label>
        Fecha del pago
        <input
          required
          type="datetime-local"
          value={draft.paidAt}
          onChange={(e) => setDraft((current) => ({ ...current, paidAt: e.target.value }))}
        />
      </label>
      <label>
        Referencia (opcional)
        <input
          maxLength={160}
          value={draft.reference}
          onChange={(e) => setDraft((current) => ({ ...current, reference: e.target.value }))}
        />
      </label>
      {observed && (
        <label>
          Aclaración
          <textarea
            required
            maxLength={1000}
            value={draft.clarification}
            onChange={(e) => setDraft((current) => ({ ...current, clarification: e.target.value }))}
          />
        </label>
      )}
      <EvidenceUploader
        purpose="PAYMENT_PROOF"
        agreementId={a.id}
        value={draft.evidenceId}
        onChange={(evidenceId) => setDraft((current) => ({ ...current, evidenceId }))}
        disabled={op.busy}
      />
      <ErrorNotice message={error} />
      <OperationFeedback
        operation={op}
        reload={() => {
          q.reload();
          reload();
        }}
      />
      {validation && (
        <p id={validationId} className="field-hint" role="status">
          {validation}
        </p>
      )}
      <button
        className="button"
        disabled={op.busy || !!validation}
        aria-describedby={validation ? validationId : undefined}
      >
        {op.busy ? 'Enviando…' : observed ? 'Enviar aclaración' : 'Reportar pago'}
      </button>
    </form>
  );
}
