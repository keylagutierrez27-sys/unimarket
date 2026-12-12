import { useRef, useState } from 'react';
import { useSession, useDraft } from '../../app/session';
import { errorMessage, submissionKey } from '../../app/api-client';
import { evidenceAccept, normalizedFile, validateEvidenceSelection } from '../slice3/policies';
export function IncidentEvidenceUploader({
  incidentId,
  version,
  count,
  onUploaded,
}: {
  incidentId: string;
  version: number;
  count: number;
  onUploaded: (message: string) => void;
}) {
  const session = useSession(),
    [files, setFiles] = useDraft<File[]>('incident-files:' + incidentId, () => []),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    running = useRef(false);
  async function upload() {
    if (running.current) return;
    setError('');
    try {
      validateEvidenceSelection(files, count);
    } catch (e) {
      setError(errorMessage(e));
      return;
    }
    running.current = true;
    setBusy(true);
    let accepted = 0,
      v = version,
      failure = '';
    try {
      for (const selected of files) {
        const file = normalizedFile(selected),
          form = new FormData();
        form.set('expectedVersion', String(v));
        form.set('file', file);
        const signature = {
            version: v,
            name: file.name,
            size: file.size,
            type: file.type,
            lastModified: file.lastModified,
          },
          scope = 'incident-upload:' + incidentId + ':' + file.name,
          key = submissionKey(session.drafts, scope, signature);
        await session.request('/incidents/' + incidentId + '/evidence', {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: form,
        });
        session.drafts.delete('submission:' + scope);
        accepted++;
        v++;
        setFiles((old) => old.filter((f) => f !== selected));
      }
    } catch (e) {
      failure = errorMessage(e);
      setError(failure);
    } finally {
      running.current = false;
      setBusy(false);
      if (accepted)
        onUploaded(
          accepted +
            ' evidencia(s) adjuntada(s). ' +
            (failure
              ? 'Pendientes sin subir: ' + failure
              : 'Revisa las pendientes antes de reintentar.'),
        );
    }
  }
  return (
    <section>
      <h3>Adjuntar evidencias privadas</h3>
      <p>{count}/5 archivos guardados. JPG, JFIF, PNG, WebP o PDF, máximo 5 MB cada uno.</p>
      <label>
        Evidencias del incidente
        <input
          type="file"
          multiple
          accept={evidenceAccept}
          disabled={busy || count >= 5}
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            try {
              validateEvidenceSelection(list, count);
              setFiles(list);
              setError('');
            } catch (x) {
              setFiles([]);
              setError(errorMessage(x));
            }
          }}
        />
      </label>
      {files.length > 0 && <p>Por subir: {files.map((f) => f.name).join(', ')}</p>}
      {error && <p role="alert">{error} Tu caso y las evidencias ya confirmadas se conservan.</p>}
      <button
        type="button"
        className="button"
        disabled={busy || !files.length || count >= 5 || session.status !== 'authenticated'}
        onClick={() => void upload()}
      >
        {busy ? 'Subiendo evidencias…' : 'Subir evidencias privadas'}
      </button>
    </section>
  );
}
