import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { S2AgreementPage } from '@unimarket/contracts/agreements';
import type { S3Mutation } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useDraft } from '../../app/session';
import { OperationFeedback } from '../agreements/shared';
export function IncidentForm() {
  const [search] = useSearchParams(),
    navigate = useNavigate(),
    type = search.get('type') ?? 'AGREEMENT',
    preset = search.get('id') ?? '',
    [draft, set, clear] = useDraft('incident-form:' + type + ':' + preset, () => ({
      targetId: preset,
      reason: '',
    })),
    q = usePrivateQuery<S2AgreementPage>(
      type === 'AGREEMENT' && !preset ? '/agreements?pageSize=50' : null,
    ),
    op = useOperation(),
    [error, setError] = useState('');
  return (
    <>
      <Link to="/incidentes">← Mis incidentes</Link>
      <h1>Reportar un incidente</h1>
      <form
        className="operation-card operation-form"
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          if (!['USER', 'LISTING', 'AGREEMENT'].includes(type) || !draft.targetId)
            return setError('Elige un acuerdo o inicia el reporte desde una publicación o perfil.');
          void op.run<S3Mutation>(
            '/incidents',
            { target: { type, id: draft.targetId }, reason: draft.reason.trim() },
            (r) => {
              clear();
              navigate('/incidentes/' + r.resource.id);
            },
          );
        }}
      >
        <p>
          {type === 'USER'
            ? 'Reporte sobre un perfil.'
            : type === 'LISTING'
              ? 'Reporte sobre una publicación.'
              : 'Reporte sobre un acuerdo aceptado, cancelado o completado.'}{' '}
          Las evidencias son privadas; podrás adjuntarlas al crear el caso.
        </p>
        {type === 'AGREEMENT' && !preset && (
          <label>
            Acuerdo a reportar
            <select
              required
              value={draft.targetId}
              onChange={(e) => set({ ...draft, targetId: e.target.value })}
            >
              <option value="">Selecciona tu acuerdo</option>
              {q.data?.items
                .filter((a) => ['ACCEPTED', 'CANCELLED', 'COMPLETED'].includes(a.status))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.listingTitle} ·{' '}
                    {a.status === 'COMPLETED'
                      ? 'Completado'
                      : a.status === 'CANCELLED'
                        ? 'Cancelado'
                        : 'Aceptado'}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label>
          Motivo del incidente
          <textarea
            required
            maxLength={1000}
            value={draft.reason}
            onChange={(e) => set({ ...draft, reason: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <OperationFeedback operation={op} reload={q.reload} />
        <button className="button" disabled={op.busy || !draft.reason.trim() || !draft.targetId}>
          Crear incidente privado
        </button>
      </form>
    </>
  );
}
