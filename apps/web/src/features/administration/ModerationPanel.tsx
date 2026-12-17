import { AdminSummary } from './AdminVisuals';
import { useState } from 'react';
import type { S3AdminListingsPage, S3AdminUsersPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useDraft } from '../../app/session';
import { Pager, QueryState } from '../slice3/shared';
import { OperationFeedback } from '../agreements/shared';
type Target = { id: string; name: string; version: number; restricted: boolean };
function Decision({
  target,
  kind,
  current,
  reload,
}: {
  target: Target;
  kind: 'listings' | 'users';
  current: Target | undefined;
  reload: () => void;
}) {
  const [reason, set] = useDraft('moderation:' + kind + ':' + target.id, () => ''),
    [confirmed, setConfirmed] = useState(false),
    [version, setVersion] = useState(target.version),
    [saved, setSaved] = useState(false),
    op = useOperation(),
    action = target.restricted ? 'REHABILITATE' : 'RESTRICT';
  return (
    <form
      className="operation-card operation-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!confirmed) return;
        void op.run(
          '/admin/' + kind + '/' + target.id + '/moderation',
          { expectedVersion: version, action, reason: reason.trim() },
          () => {
            setSaved(true);
            setConfirmed(false);
            reload();
          },
        );
      }}
    >
      <h3>Intervenir: {target.name}</h3>
      <p>
        {kind === 'users'
          ? 'Suspender invalida las sesiones de la cuenta. Reactivar no restaura sesiones anteriores.'
          : 'La restricción oculta la publicación del catálogo sin borrar su historia.'}
      </p>
      <label>
        Motivo de moderación
        <textarea required maxLength={1000} value={reason} onChange={(e) => set(e.target.value)} />
      </label>
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />{' '}
        Confirmo la intervención y su impacto
      </label>
      <OperationFeedback operation={op} reload={reload} />
      {op.conflict && current && (
        <button
          type="button"
          onClick={() => {
            setVersion(current.version);
            setConfirmed(false);
            op.clear();
          }}
        >
          Revisar la versión actual ({current.version})
        </button>
      )}
      {saved && <p role="status">Intervención registrada.</p>}
      <button className="button" disabled={op.busy || !reason.trim() || !confirmed}>
        {action === 'REHABILITATE'
          ? 'Confirmar reactivación'
          : kind === 'users'
            ? 'Confirmar suspensión'
            : 'Confirmar restricción'}
      </button>
    </form>
  );
}
export function ModerationPanel({ kind }: { kind: 'listings' | 'users' }) {
  const [page, setPage] = useState(1),
    [filter, setFilter] = useState(''),
    [query, setQuery] = useState(''),
    [selected, setSelected] = useState<Target | null>(null),
    q = usePrivateQuery<S3AdminListingsPage | S3AdminUsersPage>(
      '/admin/' + kind + '?page=' + page + (query ? '&q=' + encodeURIComponent(query.trim()) : ''),
    );
  const targets: Target[] =
    q.data?.items.map((r) =>
      'title' in r
        ? { id: r.id, name: r.title, version: r.version, restricted: r.restricted }
        : { id: r.id, name: r.displayName, version: r.version, restricted: !r.enabled },
    ) ?? [];
  return (
    <>
      <h2>{kind === 'users' ? 'Moderación de cuentas' : 'Moderación de publicaciones'}</h2>
      <AdminSummary
        items={[
          {
            label: 'Resultados encontrados',
            value: q.data?.pagination.total,
            hint: 'Según la búsqueda actual',
          },
          {
            label: 'Habilitados visibles',
            value: q.data ? targets.filter((t) => !t.restricted).length : undefined,
            hint: 'En esta página',
          },
          {
            label: 'Restringidos visibles',
            value: q.data ? targets.filter((t) => t.restricted).length : undefined,
            hint: 'En esta página',
          },
        ]}
      />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setQuery(filter);
        }}
      >
        <label>
          Buscar {kind === 'users' ? 'cuentas' : 'publicaciones'}
          <input value={filter} onChange={(e) => setFilter(e.target.value)} />
        </label>
        <button className="button">Buscar</button>
      </form>
      <QueryState query={q} />
      <ul className="record-list">
        {targets.map((t) => (
          <li key={t.id}>
            <strong>{t.name}</strong>
            <span className="admin-badge" data-tone={t.restricted ? 'warning' : 'positive'}>
              {t.restricted ? 'Restringido' : 'Habilitado'}
            </span>
            {(kind !== 'users' ||
              q.data?.items.some((r) => r.id === t.id && 'role' in r && r.role === 'STUDENT')) && (
              <button onClick={() => setSelected(t)}>
                {t.restricted
                  ? 'Reactivar'
                  : kind === 'users'
                    ? 'Suspender cuenta'
                    : 'Restringir publicación'}
              </button>
            )}
          </li>
        ))}
      </ul>
      {q.data && !targets.length && <p className="admin-empty">Sin resultados.</p>}
      {q.data && <Pager value={q.data.pagination} onPage={setPage} />}
      <div aria-live="polite">
        {selected && (
          <Decision
            key={selected.id}
            target={selected}
            current={targets.find((t) => t.id === selected.id)}
            kind={kind}
            reload={q.reload}
          />
        )}
      </div>
    </>
  );
}
