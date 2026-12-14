import { AvatarPhotoField } from './AvatarPhotoField';
import { useEffect, useState, type ChangeEvent } from 'react';
import { useSession } from '../../app/session';
import { errorMessage } from '../../app/api-client';
import { ErrorNotice } from './feedback';
export interface ImageItem {
  key: string;
  mediaId?: string;
  previewUrl?: string;
  file?: File;
  status: 'uploading' | 'ready' | 'error';
  error?: string;
  claimed?: boolean;
}
function Thumb({ item }: { item: ImageItem }) {
  const [url, setUrl] = useState(item.previewUrl ?? '');
  useEffect(() => {
    if (!item.file) {
      setUrl(item.previewUrl ?? '');
      return;
    }
    const local = URL.createObjectURL(item.file);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [item.file, item.previewUrl]);
  return url ? <img src={url} alt="Vista previa de imagen seleccionada" /> : null;
}
export function ImageUploader({
  items,
  onChange,
  purpose,
  max,
  label,
  disabled = false,
  displayName = 'Estudiante',
}: {
  items: ImageItem[];
  onChange(next: ImageItem[] | ((old: ImageItem[]) => ImageItem[])): void;
  purpose: 'PROFILE' | 'LISTING';
  max: number;
  label: string;
  disabled?: boolean;
  displayName?: string;
}) {
  const session = useSession(),
    [error, setError] = useState(''),
    [removing, setRemoving] = useState('');
  async function upload(item: ImageItem) {
    if (!item.file) return;
    onChange((old) =>
      old.map((i) => (i.key === item.key ? { ...i, status: 'uploading', error: undefined } : i)),
    );
    try {
      const form = new FormData();
      form.set('file', item.file);
      form.set('purpose', purpose);
      const result = await session.request<{ mediaId: string; previewUrl: string }>('/me/media', {
        method: 'POST',
        body: form,
      });
      onChange((old) =>
        old.map((i) =>
          i.key === item.key
            ? {
                key: i.key,
                mediaId: result.mediaId,
                previewUrl: result.previewUrl,
                status: 'ready',
                claimed: false,
              }
            : i,
        ),
      );
    } catch (e) {
      onChange((old) =>
        old.map((i) =>
          i.key === item.key ? { ...i, status: 'error', error: errorMessage(e) } : i,
        ),
      );
    }
  }
  async function select(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await selectFiles(files);
  }
  async function selectFiles(files: File[]) {
    if (!files.length || disabled || items.some((i) => i.status === 'uploading')) return;
    setError('');
    if ((purpose === 'PROFILE' ? files.length : items.length + files.length) > max) {
      setError(`Puedes añadir hasta ${max} ${max === 1 ? 'imagen' : 'imágenes'}.`);
      return;
    }
    if (
      files.some(
        (f) =>
          ![
            'image/jpeg',
            'image/jpg',
            'image/pjpeg',
            'image/jfif',
            'image/png',
            'image/webp',
          ].includes(f.type) ||
          f.size === 0 ||
          f.size > 5000000,
      )
    ) {
      setError('Elige imágenes JPG, JFIF, PNG o WebP de hasta 5 MB cada una.');
      return;
    }
    const added = files.map((file) => ({
      key: crypto.randomUUID(),
      file,
      status: 'uploading' as const,
    }));
    onChange((old) => (purpose === 'PROFILE' ? added : [...old, ...added]));
    for (const item of added) await upload(item);
  }
  async function remove(item: ImageItem) {
    setRemoving(item.key);
    setError('');
    try {
      if (item.mediaId && !item.claimed)
        await session.request('/me/media/' + item.mediaId, { method: 'DELETE' });
      onChange((old) => old.filter((i) => i.key !== item.key));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRemoving('');
    }
  }
  function move(index: number, direction: number) {
    onChange((old) => {
      const next = [...old];
      [next[index], next[index + direction]] = [next[index + direction], next[index]];
      return next;
    });
  }
  const uploading = items.some((i) => i.status === 'uploading');
  if (purpose === 'PROFILE')
    return (
      <AvatarPhotoField
        label={label}
        displayName={displayName}
        items={items}
        disabled={disabled}
        removing={!!removing}
        error={error}
        onSelect={selectFiles}
        onRemove={remove}
        onRetry={upload}
        preview={items[0] ? <Thumb item={items[0]} /> : null}
      />
    );
  return (
    <fieldset className="image-field">
      <legend>{label}</legend>
      <p className="muted">
        JPG, JFIF, PNG o WebP · Hasta 5 MB por imagen ·{' '}
        {max === 1 ? 'Una foto' : `Hasta ${max} imágenes`}
      </p>
      <ErrorNotice message={error} />
      <div className="upload-list">
        {items.map((item, index) => (
          <div className="upload-item" key={item.key}>
            <Thumb item={item} />
            <div>
              {item.status === 'uploading' ? (
                <span role="status">Subiendo imagen {index + 1}…</span>
              ) : item.status === 'error' ? (
                <>
                  <p role="alert">{item.error}</p>
                  <button type="button" disabled={disabled} onClick={() => void upload(item)}>
                    Reintentar imagen {index + 1}
                  </button>
                </>
              ) : (
                <small>
                  Imagen {index + 1}
                  {index === 0 && max > 1 ? ' · Portada' : ''}
                </small>
              )}
              <div className="image-actions">
                {max > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={'Mover imagen ' + (index + 1) + ' antes'}
                      disabled={disabled || index === 0 || uploading}
                      onClick={() => move(index, -1)}
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      aria-label={'Mover imagen ' + (index + 1) + ' después'}
                      disabled={disabled || index === items.length - 1 || uploading}
                      onClick={() => move(index, 1)}
                    >
                      →
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={disabled || item.status === 'uploading' || !!removing}
                  onClick={() => void remove(item)}
                >
                  {removing === item.key ? 'Quitando…' : 'Quitar imagen ' + (index + 1)}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {uploading && (
        <progress
          aria-label="Progreso de imágenes"
          value={items.filter((i) => i.status === 'ready').length}
          max={items.length}
        />
      )}
      <label className="upload-input">
        {max === 1 ? 'Elegir foto' : 'Añadir imágenes'}
        <input
          aria-label={label}
          type="file"
          accept=".jpg,.jpeg,.jfif,.png,.webp,image/jpeg,image/jpg,image/pjpeg,image/jfif,image/png,image/webp"
          multiple={max > 1}
          disabled={disabled || uploading || items.length >= max}
          onChange={(e) => void select(e)}
        />
      </label>
      <small>Los cambios de imágenes se aplican al guardar el formulario.</small>
    </fieldset>
  );
}
