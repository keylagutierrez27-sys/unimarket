import { useEffect, useState } from 'react';
import { useSession } from '../../app/session';
import { errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';
export function PrivateEvidence({ path, label = 'comprobante' }: { path: string; label?: string }) {
  const { blob, status, generation } = useSession(),
    [open, setOpen] = useState(false),
    [file, setFile] = useState<{ url: string; mime: string } | null>(null),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    let url: string | undefined;
    setFile(null);
    setError('');
    if (open && status === 'authenticated')
      void blob(path, abort.signal)
        .then((value) => {
          if (abort.signal.aborted) return;
          url = URL.createObjectURL(value);
          setFile({ url, mime: value.type });
        })
        .catch((e) => {
          if (!abort.signal.aborted) setError(errorMessage(e));
        });
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, path, blob, status, generation, revision]);
  const visible = open && status === 'authenticated';
  return (
    <div className="private-evidence">
      <button
        type="button"
        className="button secondary small"
        onClick={() => setOpen((v) => !v)}
        disabled={status !== 'authenticated'}
      >
        {visible ? 'Cerrar ' + label : 'Ver ' + label}
      </button>
      {visible && (
        <div>
          <ErrorNotice message={error}>
            {error && (
              <button type="button" onClick={() => setRevision((n) => n + 1)}>
                Reintentar descarga
              </button>
            )}
          </ErrorNotice>
          {!file && !error && <p role="status">Descargando archivo privado…</p>}
          {file &&
            (file.mime.startsWith('image/') ? (
              <img className="private-image" src={file.url} alt={label} />
            ) : (
              <p>
                Documento PDF privado.{' '}
                <a href={file.url} download="comprobante.pdf">
                  Descargar PDF
                </a>
              </p>
            ))}
          {file && file.mime.startsWith('image/') && (
            <a href={file.url} download="comprobante">
              Descargar imagen
            </a>
          )}
        </div>
      )}
    </div>
  );
}
