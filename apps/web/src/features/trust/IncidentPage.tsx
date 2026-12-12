import { useDraft } from '../../app/session';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { S3Incident } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, State } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
import { PrivateEvidence } from '../payments/PrivateEvidence';
import { IncidentEvidenceUploader } from './IncidentEvidenceUploader';
export function IncidentContent({
  incident: i,
  reload,
}: {
  incident: S3Incident;
  reload: () => void;
}) {
  const [message, setMessage] = useDraft('incident-notice:' + i.id, () => '');
  return (
    <>
      <section className="operation-card">
        <h2>Seguimiento del incidente</h2>
        <State value={i.status} />
        <p>Creado: {limaDate(i.createdAt)}</p>
        <p className="preserve-lines">{i.reason}</p>
        <p>
          {i.accessScope === 'AGREEMENT_PARTIES'
            ? 'Este caso es visible para las partes del acuerdo y los administradores asignados.'
            : 'Caso confidencial: reportante y administradores asignados.'}
        </p>
        <h3>Evidencias privadas ({i.evidence.length}/5)</h3>
        {i.evidence.map((e) => (
          <PrivateEvidence
            key={e.mediaId}
            label="evidencia"
            path={'/incidents/' + i.id + '/evidence/' + e.mediaId}
          />
        ))}
        {!i.evidence.length && <p>Sin evidencias adjuntas.</p>}
        {message && <p role="status">{message}</p>}
        {i.allowedActions.includes('ATTACH_EVIDENCE') && (
          <IncidentEvidenceUploader
            incidentId={i.id}
            count={i.evidence.length}
            version={i.version}
            onUploaded={(text) => {
              setMessage(text);
              reload();
            }}
          />
        )}
      </section>
      <section className="operation-card">
        <h2>Resoluciones documentadas</h2>
        {i.resolutions.length ? (
          i.resolutions.map((r) => (
            <article key={r.id}>
              <p>{limaDate(r.createdAt)}</p>
              <p className="preserve-lines">{r.resolution}</p>
            </article>
          ))
        ) : (
          <p>Aún no hay resolución.</p>
        )}
        <p>
          La resolución del caso no confirma pagos, entregas ni recepciones por los participantes.
        </p>
      </section>
    </>
  );
}
export function IncidentPage() {
  const { id } = useParams(),
    q = usePrivateQuery<S3Incident>('/incidents/' + id);
  useEffect(() => {
    window.addEventListener('focus', q.reload);
    return () => window.removeEventListener('focus', q.reload);
  }, [q.reload]);
  return (
    <>
      <Link to="/incidentes">← Mis incidentes</Link>
      <h1>Detalle de incidente</h1>
      <QueryState query={q} />
      {q.data && <IncidentContent incident={q.data} reload={q.reload} />}
      <button onClick={q.reload}>Actualizar incidente</button>
    </>
  );
}
