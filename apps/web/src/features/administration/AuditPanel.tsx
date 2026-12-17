import { useState } from 'react';
import type { S3AuditPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, Pager } from '../slice3/shared';
import { limaDate } from '../slice3/policies';
export function AuditPanel() {
  const [filters, setFilters] = useState({
      from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
      to: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      actor: '',
      action: '',
    }),
    [applied, apply] = useState(filters),
    [page, setPage] = useState(1),
    params = new URLSearchParams({
      from: applied.from + 'T00:00:00Z',
      to: applied.to + 'T00:00:00Z',
      page: String(page),
      ...(applied.actor ? { actorId: applied.actor } : {}),
      ...(applied.action ? { action: applied.action } : {}),
    }),
    q = usePrivateQuery<S3AuditPage>('/admin/audit?' + params);
  return (
    <>
      <h2>Auditoría inmutable</h2>
      <p>Consulta de acciones críticas. No se permite editar ni borrar entradas.</p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          apply(filters);
          setPage(1);
        }}
      >
        <label>
          Auditoría desde (UTC)
          <input
            required
            type="date"
            value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })}
          />
        </label>
        <label>
          Auditoría hasta (UTC, exclusivo)
          <input
            required
            type="date"
            value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })}
          />
        </label>
        <label>
          Identificador de actor (opcional)
          <input
            value={filters.actor}
            onChange={(e) => setFilters({ ...filters, actor: e.target.value })}
          />
        </label>
        <label>
          Acción (opcional)
          <input
            value={filters.action}
            onChange={(e) => setFilters({ ...filters, action: e.target.value })}
          />
        </label>
        <button className="button">Consultar auditoría</button>
      </form>
      <QueryState query={q} />
      <ol className="record-list admin-audit-list">
        {q.data?.items.map((a) => (
          <li key={a.id}>
            <strong>{a.action}</strong>
            <span>
              {limaDate(a.createdAt)} · {a.entityType} · {a.entityId}
            </span>
            <span>
              Actor: {a.actorId ?? 'Sistema'} · Resultado: {a.result ?? 'Sin detalle legado'}
            </span>
            {a.reason && <p>{a.reason}</p>}
          </li>
        ))}
      </ol>
      {q.data && !q.data.items.length && (
        <p className="admin-empty">No hay entradas en el período.</p>
      )}
      {q.data && <Pager value={q.data.pagination} onPage={setPage} />}
    </>
  );
}
