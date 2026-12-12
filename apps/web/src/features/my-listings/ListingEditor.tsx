import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { PrivateListingDto } from '@unimarket/contracts/responses';
import { useSession, useDraft } from '../../app/session';
import { useQuery } from '../../app/use-query';
import { ApiError, errorMessage } from '../../app/api-client';
import { ImageUploader, type ImageItem } from '../../components/forms/ImageUploader';
import { ErrorNotice } from '../../components/forms/feedback';
import { ProductForm } from './ProductForm';
import { ServiceForm } from './ServiceForm';
import { parseSoles, centsInput } from '../catalog/format';
import type { CategoryDto } from '../catalog/CatalogFilters';
interface Draft {
  type: 'PRODUCT' | 'SERVICE';
  title: string;
  description: string;
  categoryId: string;
  pricingMode: 'FIXED' | 'QUOTE';
  price: string;
  condition: string;
  modality: string;
  images: ImageItem[];
  version: number;
}
export function ListingEditor({ initial }: { initial?: PrivateListingDto }) {
  const [search] = useSearchParams();
  const session = useSession(),
    navigate = useNavigate(),
    categories = useQuery<{ items: CategoryDto[] }>('/categories');
  const [draft, setDraft, clear] = useDraft<Draft>(
    'listing:' +
      (initial?.listing.id ?? (search.get('type') === 'SERVICE' ? 'new-service' : 'new')),
    () => ({
      type: initial?.listing.type ?? (search.get('type') === 'SERVICE' ? 'SERVICE' : 'PRODUCT'),
      title: initial?.listing.title ?? '',
      description: initial?.listing.description ?? '',
      categoryId: initial?.listing.category.id ?? '',
      pricingMode: initial?.listing.pricingMode ?? 'FIXED',
      price: centsInput(initial?.listing.priceCents),
      condition: initial?.listing.condition ?? 'GOOD',
      modality: initial?.listing.modality ?? 'ONLINE',
      images:
        initial?.imageIds.map((id) => ({
          key: id,
          mediaId: id,
          previewUrl: '/api/v1/me/media/' + id,
          status: 'ready',
          claimed: true,
        })) ?? [],
      version: initial?.listing.version ?? 1,
    }),
  );
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [conflict, setConflict] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (draft.images.some((i) => i.status !== 'ready'))
        throw new Error('Espera o reintenta las imágenes antes de guardar.');
      if (draft.type === 'PRODUCT' && !draft.images.length)
        throw new Error('Añade al menos una imagen para tu producto.');
      const priceCents = draft.pricingMode === 'QUOTE' ? null : parseSoles(draft.price);
      const kinds: Record<string, string> = {
        'cat-tutorias': 'TUTORING',
        'cat-programacion': 'PROGRAMMING',
        'cat-diseno': 'DESIGN',
        'cat-impresiones': 'PRINTING',
      };
      const content = {
        type: draft.type,
        title: draft.title,
        description: draft.description,
        categoryId: draft.categoryId,
        pricingMode: draft.type === 'PRODUCT' ? 'FIXED' : draft.pricingMode,
        priceCents,
        imageIds: draft.images.map((i) => i.mediaId!),
        ...(draft.type === 'PRODUCT'
          ? { condition: draft.condition }
          : { serviceKind: kinds[draft.categoryId], modality: draft.modality }),
      };
      await session.request<PrivateListingDto>(
        '/me/listings' + (initial ? '/' + initial.listing.id : ''),
        {
          method: initial ? 'PATCH' : 'POST',
          body: JSON.stringify(initial ? { ...content, expectedVersion: draft.version } : content),
        },
      );
      clear();
      navigate('/mis-publicaciones', {
        state: { notice: initial ? 'Publicación actualizada.' : 'Publicación creada.' },
      });
    } catch (e) {
      setError(errorMessage(e));
      setConflict(e instanceof ApiError && e.status === 409);
    } finally {
      setBusy(false);
    }
  }
  async function reconcile() {
    if (!initial) return;
    try {
      const current = await session.request<PrivateListingDto>(
        '/me/listings/' + initial.listing.id,
      );
      setDraft((old) => ({ ...old, version: current.listing.version }));
      setConflict(false);
      setError('Versión actual cargada; conservamos tu borrador. Revísalo antes de guardar.');
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  const disabled = busy || session.status !== 'authenticated';
  return (
    <form className="surface editor-form" onSubmit={submit}>
      <ErrorNotice message={error}>
        {conflict && (
          <button type="button" onClick={() => void reconcile()}>
            Usar versión actual y conservar mi borrador
          </button>
        )}
      </ErrorNotice>
      <label>
        Tipo de publicación
        <select
          value={draft.type}
          disabled={!!initial}
          onChange={(e) =>
            setDraft({
              ...draft,
              type: e.target.value as Draft['type'],
              categoryId: '',
              pricingMode: 'FIXED',
            })
          }
        >
          <option value="PRODUCT">Producto</option>
          <option value="SERVICE">Servicio</option>
        </select>
        {initial && <small>El tipo no cambia después de publicar.</small>}
      </label>
      <label>
        Título
        <input
          value={draft.title}
          minLength={5}
          maxLength={120}
          required
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </label>
      <label>
        Descripción
        <textarea
          value={draft.description}
          rows={5}
          minLength={10}
          maxLength={5000}
          required
          onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        />
      </label>
      <label>
        Categoría
        <select
          value={draft.categoryId}
          required
          onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
        >
          <option value="">Elige una categoría</option>
          {categories.data?.items
            .filter((c) => c.listingType === draft.type)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
      </label>
      {categories.error && (
        <p role="alert">
          No se cargaron las categorías.{' '}
          <button type="button" onClick={categories.reload}>
            Reintentar
          </button>
        </p>
      )}
      {draft.type === 'PRODUCT' ? (
        <ProductForm
          condition={draft.condition}
          onChange={(condition) => setDraft({ ...draft, condition })}
        />
      ) : (
        <ServiceForm
          modality={draft.modality}
          pricingMode={draft.pricingMode}
          onModality={(modality) => setDraft({ ...draft, modality })}
          onPricing={(pricingMode) => setDraft({ ...draft, pricingMode })}
        />
      )}
      {draft.pricingMode === 'FIXED' && (
        <label>
          Precio (S/)
          <input
            inputMode="decimal"
            value={draft.price}
            required
            placeholder="0.00"
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
          />
        </label>
      )}
      {draft.pricingMode === 'QUOTE' && (
        <p className="notice">Se mostrará “Por cotización”, sin un precio fijo.</p>
      )}
      <ImageUploader
        items={draft.images}
        onChange={(next) =>
          setDraft((old) => ({
            ...old,
            images: typeof next === 'function' ? next(old.images) : next,
          }))
        }
        purpose="LISTING"
        max={4}
        label="Imágenes de la publicación"
        disabled={disabled}
      />
      <div className="form-actions">
        <Link className="button secondary" to="/mis-publicaciones">
          Cancelar
        </Link>
        <button
          className="button"
          disabled={disabled || draft.images.some((i) => i.status !== 'ready')}
        >
          {busy ? 'Guardando…' : initial ? 'Guardar cambios' : 'Publicar oferta'}
        </button>
      </div>
    </form>
  );
}
