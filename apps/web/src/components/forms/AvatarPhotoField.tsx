import { useState, type ReactNode } from 'react';
import type { ImageItem } from './ImageUploader';
import { ErrorNotice } from './feedback';

export function AvatarPhotoField({
  label,
  displayName,
  items,
  disabled,
  removing,
  error,
  onSelect,
  onRemove,
  onRetry,
  preview,
}: {
  label: string;
  displayName: string;
  items: ImageItem[];
  disabled: boolean;
  removing: boolean;
  error: string;
  onSelect(files: File[]): Promise<void>;
  onRemove(item: ImageItem): Promise<void>;
  onRetry(item: ImageItem): Promise<void>;
  preview: ReactNode;
}) {
  const [dragging, setDragging] = useState(false),
    [removed, setRemoved] = useState(false);
  const uploading = items.some((i) => i.status === 'uploading');
  return (
    <fieldset className="avatar-field" disabled={disabled}>
      <legend>{label}</legend>
      <div className="avatar-editor-layout">
        <div className="avatar-preview" aria-label="Vista previa de tu foto de perfil">
          {preview ?? (
            <span>
              {displayName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase())
                .join('') || 'U'}
            </span>
          )}
        </div>
        <div className="avatar-controls">
          <label
            className={'avatar-dropzone' + (dragging ? ' is-dragging' : '')}
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled && !uploading) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void onSelect(Array.from(e.dataTransfer.files));
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M8 5 10 3h4l2 2h4v15H4V5h4Z" />
              <circle cx="12" cy="12" r="4" />
            </svg>
            <strong>{items.length ? 'Cambiar foto' : 'Subir foto'}</strong>
            <span>Arrastra tu imagen aquí o elige un archivo</span>
            <small>JPG, JPEG, JFIF, PNG o WebP · Máximo 5 MB</small>
            <input
              aria-label={label}
              type="file"
              accept=".jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/jpg,image/pjpeg,image/jfif,image/png,image/webp"
              disabled={disabled || uploading}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = '';
                void onSelect(files);
              }}
            />
          </label>
          {items.map((item) => (
            <div key={item.key} className="avatar-file-actions">
              {item.status === 'uploading' ? (
                <span role="status">Subiendo imagen 1…</span>
              ) : item.status === 'error' ? (
                <>
                  <span role="alert">{item.error}</span>
                  <button type="button" disabled={disabled} onClick={() => void onRetry(item)}>
                    Reintentar imagen 1
                  </button>
                </>
              ) : (
                <small>Imagen 1</small>
              )}
              <button
                type="button"
                className="avatar-remove"
                disabled={disabled || uploading || removing}
                onClick={async () => {
                  await onRemove(item);
                  setRemoved(true);
                }}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
                </svg>
                {removing ? 'Quitando…' : 'Quitar foto'}
              </button>
            </div>
          ))}
          {removed && !items.length && (
            <p className="avatar-removal-notice" role="status">
              Foto quitada de la vista previa. Guarda el perfil para confirmar la eliminación.
            </p>
          )}
          <small className="muted">Los cambios de foto se aplican al guardar el perfil.</small>
        </div>
      </div>
      <ErrorNotice message={error} />
    </fieldset>
  );
}
