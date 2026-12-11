import { useState } from 'react';
import type { FormEvent } from 'react';
import type { S2MutationResult } from '@unimarket/contracts/agreements';
import { useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { ErrorNotice } from '../../components/forms/feedback';
import { cents, OperationFeedback } from './shared';
export function VersionEditor({
  path,
  expectedVersion,
  first = false,
  initialAmount = 0,
  onSaved,
  reload,
}: {
  path: string;
  expectedVersion: number;
  first?: boolean;
  initialAmount?: number;
  onSaved: (r: S2MutationResult) => void;
  reload: () => void;
}) {
  const [draft, setDraft, clear] = useDraft('version:' + path, () => ({
      amount: initialAmount ? (initialAmount / 100).toFixed(2) : '',
      conditions: '',
      due: '',
    })),
    [error, setError] = useState(''),
    op = useOperation();
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const amountCents = cents(draft.amount),
        dueAt = new Date(draft.due).toISOString();
      await op.run<S2MutationResult>(
        path,
        {
          [first ? 'expectedRequestVersion' : 'expectedVersion']: expectedVersion,
          amountCents,
          conditions: draft.conditions,
          dueAt,
        },
        (r) => {
          clear();
          setDraft({ amount: '', conditions: '', due: '' });
          clear();
          onSaved(r);
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Fecha inválida');
    }
  }
  return (
    <form className="operation-card operation-form" onSubmit={(e) => void submit(e)}>
      <h2>{first ? 'Definir primera versión' : 'Proponer nueva versión'}</h2>
      <p>Cada nueva versión requiere que ambos participantes vuelvan a aceptarla.</p>
      <label>
        Monto acordado (S/)
        <input
          required
          inputMode="decimal"
          value={draft.amount}
          onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
        />
      </label>
      <label>
        Condiciones
        <textarea
          required
          minLength={10}
          maxLength={5000}
          value={draft.conditions}
          onChange={(e) => setDraft({ ...draft, conditions: e.target.value })}
        />
      </label>
      <label>
        Plazo de cumplimiento
        <input
          type="datetime-local"
          required
          value={draft.due}
          onChange={(e) => setDraft({ ...draft, due: e.target.value })}
        />
      </label>
      <ErrorNotice message={error} />
      <OperationFeedback operation={op} reload={reload} />
      <button className="button" disabled={op.busy}>
        {op.busy ? 'Guardando…' : first ? 'Crear acuerdo' : 'Guardar nueva versión'}
      </button>
    </form>
  );
}
