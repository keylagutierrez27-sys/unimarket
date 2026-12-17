import { AdminSummary } from './AdminVisuals';
import { useState } from 'react';
import type { S3CategoriesList, S3Category } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useDraft } from '../../app/session';
import { QueryState } from '../slice3/shared';
import { OperationFeedback } from '../agreements/shared';
function CategoryForm({ category, reload }: { category?: S3Category; reload: () => void }) {
  const [d, set] = useDraft('category:' + (category?.id ?? 'new'), () => ({
      name: category?.name ?? '',
      listingType: category?.listingType ?? 'PRODUCT',
      active: category?.active ?? true,
      reason: '',
    })),
    op = useOperation(),
    [message, setMessage] = useState('');
  return (
    <form
      className="operation-card operation-form"
      onSubmit={(e) => {
        e.preventDefault();
        void op.run(
          '/admin/categories' + (category ? '/' + category.id : ''),
          category
            ? {
                expectedVersion: category.version,
                name: d.name.trim(),
                active: d.active,
                reason: d.reason.trim(),
              }
            : { name: d.name.trim(), listingType: d.listingType, reason: d.reason.trim() },
          () => {
            setMessage('Categoría guardada.');
            reload();
          },
          category ? 'PATCH' : 'POST',
        );
      }}
    >
      <h3>{category ? 'Editar categoría' : 'Crear categoría'}</h3>
      <label>
        Nombre de categoría
        <input
          required
          maxLength={80}
          value={d.name}
          onChange={(e) => set({ ...d, name: e.target.value })}
        />
      </label>
      {category ? (
        <p>Tipo: {category.listingType === 'PRODUCT' ? 'Producto' : 'Servicio'} (se conserva).</p>
      ) : (
        <label>
          Tipo de publicación
          <select
            value={d.listingType}
            onChange={(e) => set({ ...d, listingType: e.target.value as typeof d.listingType })}
          >
            <option value="PRODUCT">Producto</option>
            <option value="SERVICE">Servicio</option>
          </select>
        </label>
      )}
      {category && (
        <label>
          <input
            type="checkbox"
            checked={d.active}
            onChange={(e) => set({ ...d, active: e.target.checked })}
          />{' '}
          Categoría activa
        </label>
      )}
      <label>
        Motivo de cambio de categoría
        <textarea
          required
          maxLength={1000}
          value={d.reason}
          onChange={(e) => set({ ...d, reason: e.target.value })}
        />
      </label>
      <OperationFeedback operation={op} reload={reload} />
      {message && <p role="status">{message}</p>}
      <button className="button" disabled={op.busy || !d.reason.trim()}>
        Guardar categoría
      </button>
      {category?.active && (
        <button
          type="button"
          className="button secondary"
          disabled={op.busy || !d.reason.trim()}
          onClick={() =>
            void op.run(
              '/admin/categories/' + category.id,
              { expectedVersion: category.version, reason: d.reason.trim() },
              () => {
                setMessage('Categoría desactivada sin borrar referencias.');
                reload();
              },
              'DELETE',
            )
          }
        >
          Desactivar categoría
        </button>
      )}
    </form>
  );
}
export function CategoriesPanel() {
  const q = usePrivateQuery<S3CategoriesList>('/admin/categories'),
    [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <h2>Gestión de categorías</h2>
      <p>
        La baja es lógica; conserva publicaciones e historia. El identificador se genera
        automáticamente.
      </p>
      <AdminSummary
        items={[
          {
            label: 'Categorías activas',
            value: q.data?.items.filter((c) => c.active).length,
            hint: 'Configuración actual',
          },
          {
            label: 'Categorías registradas',
            value: q.data?.items.length,
            hint: 'Incluye categorías inactivas',
          },
          {
            label: 'Categorías de servicios',
            value: q.data?.items.filter((c) => c.listingType === 'SERVICE').length,
            hint: 'Configuración actual',
          },
        ]}
      />
      <QueryState query={q} />
      <ul className="record-list">
        {q.data?.items.map((c) => (
          <li key={c.id}>
            <strong>{c.name}</strong>
            <span className="admin-badge" data-tone={c.active ? 'positive' : 'neutral'}>
              {c.active ? 'Activa' : 'Inactiva'}
            </span>
            <button onClick={() => setSelected(c.id)}>Editar {c.name}</button>
          </li>
        ))}
      </ul>
      <div className="admin-form-grid">
        {selected && q.data?.items.find((c) => c.id === selected) && (
          <CategoryForm
            key={selected}
            category={q.data.items.find((c) => c.id === selected)!}
            reload={q.reload}
          />
        )}
        <CategoryForm reload={q.reload} />
      </div>
    </>
  );
}
