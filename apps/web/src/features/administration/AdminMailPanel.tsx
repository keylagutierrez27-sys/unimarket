import { useState } from 'react';
import type { S3EmailTasksPage, S3EmailTask } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useDraft } from '../../app/session';
import { QueryState, Pager, State } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
import { OperationFeedback } from '../agreements/shared';
function Retry({ task: t, reload }: { task: S3EmailTask; reload: () => void }) {
  const [reason, setReason] = useDraft('mail-retry:' + t.id, () => ''),
    [ack, setAck] = useState(false),
    op = useOperation();
  return (
    <form
      className="operation-form"
      onSubmit={(e) => {
        e.preventDefault();
        void op.run(
          '/admin/mail/tasks/' + t.id + '/retry',
          { reason: reason.trim(), acknowledgeDuplicateRisk: ack },
          reload,
        );
      }}
    >
      <label>
        Motivo del reintento
        <textarea
          required
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <label>
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> Reconozco
        el riesgo de duplicado si el resultado anterior es incierto
      </label>
      <OperationFeedback operation={op} reload={reload} />
      <button
        className="button secondary"
        disabled={
          op.busy ||
          !reason.trim() ||
          ((t.status === 'SENDING' || t.lastErrorCode === 'MANUAL_REVIEW_REQUIRED') && !ack)
        }
      >
        Reintentar correo
      </button>
    </form>
  );
}
export function AdminMailPanel() {
  const [page, setPage] = useState(1),
    [status, setStatus] = useState(''),
    [mode, setMode] = useState(''),
    q = usePrivateQuery<S3EmailTasksPage>(
      '/admin/mail/tasks?page=' +
        page +
        (status ? '&status=' + status : '') +
        (mode ? '&mode=' + mode : ''),
    );
  return (
    <>
      <h2>Cola operativa de correo</h2>
      <p>
        TEST significa entrega simulada; LEGACY_UNKNOWN conserva el origen desconocido. No se
        muestran destinatarios, tokens ni contenido privado.
      </p>
      <div className="filters">
        <label>
          Estado de correo
          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">Todos</option>
            {['PENDING', 'SENDING', 'SENT', 'FAILED'].map((s) => (
              <option key={s} value={s}>
                {s === 'PENDING'
                  ? 'Pendiente'
                  : s === 'SENDING'
                    ? 'En envío'
                    : s === 'SENT'
                      ? 'Enviado'
                      : 'Fallido'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Modo de entrega
          <select
            value={mode}
            onChange={(e) => {
              setPage(1);
              setMode(e.target.value);
            }}
          >
            <option value="">Todos</option>
            <option>TEST</option>
            <option>RESEND</option>
            <option>BREVO</option>
            <option>LEGACY_UNKNOWN</option>
          </select>
        </label>
      </div>
      <QueryState query={q} />
      {q.data?.items.map((t) => (
        <article className="operation-card" key={t.id}>
          <h3>{t.eventType}</h3>
          <p>
            <State value={t.status} /> · {t.deliveryMode} · Intentos: {t.attempts}
          </p>
          <p>
            {t.simulatedAt ? 'Simulado: ' + limaDate(t.simulatedAt) : 'Sin simulación registrada'} ·
            Próximo intento: {limaDate(t.nextAttemptAt)}
          </p>
          {t.lastErrorCode && <p>Código: {t.lastErrorCode}</p>}
          {['FAILED', 'SENDING'].includes(t.status) && t.lastErrorCode !== 'TOKEN_EXPIRED' && (
            <Retry task={t} reload={q.reload} />
          )}
        </article>
      ))}
      {q.data && !q.data.items.length && (
        <p className="admin-empty">Sin tareas de correo con estos filtros.</p>
      )}
      {q.data && <Pager value={q.data.pagination} onPage={setPage} />}
    </>
  );
}
