import { useState } from 'react';
import type { S2FinancialMedia } from '@unimarket/contracts/payments';
import { useOperation } from '../../app/use-operation';
import { ErrorNotice } from '../../components/forms/feedback';
import { OperationFeedback } from '../agreements/shared';
import { PrivateEvidence } from './PrivateEvidence';
export const evidenceAccept =
  '.jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/pjpeg,image/png,image/webp';
export function validateUpload(file: File, qr = false) {
  if (!file.size) throw new Error('El archivo está vacío.');
  if (file.size > 5000000) throw new Error('El archivo supera el máximo de 5 MB.');
  if (
    ![
      'image/jpeg',
      'image/pjpeg',
      'image/png',
      'image/webp',
      ...(!qr ? ['application/pdf'] : []),
    ].includes(file.type)
  )
    throw new Error(
      qr ? 'El QR debe ser JPG, JFIF, PNG o WebP.' : 'Usa JPG, JFIF, PNG, WebP o PDF.',
    );
}
export function EvidenceUploader({
  purpose,
  agreementId,
  value,
  onChange,
  disabled = false,
}: {
  purpose: S2FinancialMedia['purpose'];
  agreementId?: string;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  const op = useOperation(),
    [error, setError] = useState(''),
    [file, setFile] = useState<File | null>(null),
    qr = purpose === 'PAYMENT_QR';
  async function upload() {
    if (!file) return;
    setError('');
    try {
      validateUpload(file, qr);
      const body = new FormData();
      body.set('purpose', purpose);
      if (agreementId) body.set('agreementId', agreementId);
      body.set('file', file);
      await op.run<S2FinancialMedia>('/payments/media', body, (r) => {
        onChange(r.mediaId);
        setFile(null);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Archivo inválido.');
    }
  }
  return (
    <div className="evidence-uploader">
      <label>
        {qr ? 'Imagen QR de cobro' : 'Comprobante privado'}
        <input
          type="file"
          accept={evidenceAccept + (qr ? '' : ',.pdf,application/pdf')}
          disabled={disabled || op.busy}
          onChange={(e) => {
            const selected = e.target.files?.[0];
            setError('');
            if (!selected) return;
            try {
              validateUpload(selected, qr);
              onChange('');
              setFile(selected);
            } catch (e) {
              setFile(null);
              setError(e instanceof Error ? e.message : 'Archivo inválido.');
            }
          }}
        />
      </label>
      <p className="field-hint">
        Máximo 5 MB. {qr ? 'Solo imágenes.' : 'Imágenes o PDF. El archivo será privado.'}
      </p>
      {file && (
        <p>
          Archivo seleccionado: {file.name} · {Math.ceil(file.size / 1024)} KB
        </p>
      )}
      <ErrorNotice message={error} />
      <OperationFeedback operation={op} />
      {file && (
        <button
          type="button"
          className="button secondary"
          disabled={disabled || op.busy}
          onClick={() => void upload()}
        >
          {op.busy ? 'Subiendo archivo…' : 'Subir archivo privado'}
        </button>
      )}
      {value && (
        <>
          <p role="status">Archivo privado adjuntado.</p>
          <PrivateEvidence
            path={'/me/payment-media/' + value}
            label={qr ? 'QR adjunto' : 'archivo adjunto'}
          />
          <button
            type="button"
            className="text-button"
            disabled={disabled || op.busy}
            onClick={() => onChange('')}
          >
            Quitar adjunto
          </button>
        </>
      )}
    </div>
  );
}
