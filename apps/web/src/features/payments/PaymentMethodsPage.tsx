import { useState } from 'react';
import type { FormEvent } from 'react';
import type { S2PaymentDetails, S2PaymentDetailsList } from '@unimarket/contracts/payments';
import { useDraft } from '../../app/session';
import { useOperation, usePrivateQuery } from '../../app/use-operation';
import { Loading, ErrorNotice, Empty } from '../../components/forms/feedback';
import { OperationFeedback } from '../agreements/shared';
import { EvidenceUploader } from './EvidenceUploader';
import { PrivateEvidence } from './PrivateEvidence';
export const methodLabels = { YAPE: 'Yape', PLIN: 'Plin', TRANSFER: 'Transferencia' };
const blank = () => ({
  id: '',
  version: 0,
  method: 'YAPE' as S2PaymentDetails['method'],
  holderName: '',
  destination: '',
  qrMediaId: '',
});
export function PaymentMethodsPage() {
  const q = usePrivateQuery<S2PaymentDetailsList>('/me/payment-details'),
    op = useOperation(),
    [draft, setDraft, clear] = useDraft('payment-method', blank),
    [message, setMessage] = useState('');
  function reset() {
    setDraft(blank());
    clear();
  }
  function edit(d: S2PaymentDetails) {
    setDraft({
      id: d.id,
      version: d.version,
      method: d.method,
      holderName: d.holderName,
      destination: d.destination,
      qrMediaId: d.qrMediaId ?? '',
    });
    setMessage('');
    document.getElementById('payment-method-editor')?.scrollIntoView?.({ behavior: 'smooth' });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    const path = '/me/payment-details' + (draft.id ? '/' + draft.id : '');
    await op.run(
      path,
      {
        ...(draft.id ? { expectedVersion: draft.version } : {}),
        method: draft.method,
        holderName: draft.holderName,
        destination: draft.destination,
        qrMediaId: draft.qrMediaId || null,
      },
      () => {
        reset();
        setMessage('Medio de cobro guardado.');
        q.reload();
      },
      draft.id ? 'PATCH' : 'POST',
    );
  }
  return (
    <>
      <h1>Mis medios de cobro</h1>
      <p>
        Registra dónde deseas recibir los pagos externos. Comparte estos datos únicamente con
        compradores de acuerdos aceptados.
      </p>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button onClick={q.reload}>Reintentar</button>
      </ErrorNotice>
      {message && <p role="status">{message}</p>}
      <OperationFeedback
        operation={op}
        reload={() => {
          q.reload();
        }}
      />
      {q.data && !q.data.items.length && <Empty title="Aún no tienes medios de cobro" />}
      <div className="operations-list">
        {q.data?.items.map((d) => (
          <article className="operation-card" key={d.id}>
            <h2>{methodLabels[d.method]}</h2>
            <p>
              {d.holderName} · {d.destination}
            </p>
            <p>
              {d.active ? 'Activo' : 'Desactivado'} · Versión {d.version}
            </p>
            {d.qrMediaId && (
              <PrivateEvidence path={'/me/payment-media/' + d.qrMediaId} label="QR propio" />
            )}
            <div className="form-actions">
              <button className="button secondary" disabled={op.busy} onClick={() => edit(d)}>
                Editar {methodLabels[d.method]}
              </button>
              {d.active && (
                <button
                  className="button secondary"
                  disabled={op.busy}
                  onClick={() =>
                    void op.run(
                      '/me/payment-details/' + d.id,
                      { expectedVersion: d.version },
                      () => {
                        if (draft.id === d.id) reset();
                        q.reload();
                      },
                      'DELETE',
                    )
                  }
                >
                  Desactivar {methodLabels[d.method]}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <form
        id="payment-method-editor"
        className="operation-card operation-form"
        onSubmit={(e) => void submit(e)}
      >
        <h2>{draft.id ? 'Editar medio de cobro' : 'Nuevo medio de cobro'}</h2>
        <label>
          Medio
          <select
            value={draft.method}
            onChange={(e) => setDraft({ ...draft, method: e.target.value as typeof draft.method })}
          >
            {Object.entries(methodLabels).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </label>
        <label>
          Titular
          <input
            required
            minLength={2}
            maxLength={120}
            value={draft.holderName}
            onChange={(e) => setDraft({ ...draft, holderName: e.target.value })}
          />
        </label>
        <label>
          Número o cuenta
          <input
            required
            minLength={3}
            maxLength={160}
            value={draft.destination}
            onChange={(e) => setDraft({ ...draft, destination: e.target.value })}
          />
        </label>
        <EvidenceUploader
          key={draft.id}
          purpose="PAYMENT_QR"
          value={draft.qrMediaId}
          onChange={(qrMediaId) => setDraft({ ...draft, qrMediaId })}
          disabled={op.busy}
        />
        <div className="form-actions">
          <button className="button" disabled={op.busy}>
            {op.busy ? 'Guardando…' : 'Guardar medio de cobro'}
          </button>
          {draft.id && (
            <button type="button" className="button secondary" onClick={reset}>
              Cancelar edición
            </button>
          )}
        </div>
      </form>
    </>
  );
}
