import { useState } from 'react';
import type { S3Availability, S3AvailabilityPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useDraft } from '../../app/session';
import { OperationFeedback } from '../agreements/shared';
import { QueryState, Pager } from '../slice3/shared';
import { limaDate, limaInput, toInstant } from '../slice3/policies';
function BlockForm({ row, onSaved }: { row?: S3Availability; onSaved: () => void }) {
  const [d, set, clear] = useDraft('availability:' + (row?.id ?? 'new'), () => ({
      start: row ? limaInput(row.startAt) : '',
      end: row ? limaInput(row.endAt) : '',
    })),
    op = useOperation(),
    [error, setError] = useState('');
  return (
    <form
      className="operation-form"
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        try {
          const startAt = toInstant(d.start),
            endAt = toInstant(d.end);
          if (endAt <= startAt) throw new Error('El fin debe ser posterior al inicio.');
          void op.run(
            '/me/tutoring/availability' + (row ? '/' + row.id : ''),
            { ...(row ? { expectedVersion: row.version, active: true } : {}), startAt, endAt },
            () => {
              clear();
              onSaved();
            },
            row ? 'PATCH' : 'POST',
          );
        } catch (x) {
          setError((x as Error).message);
        }
      }}
    >
      <h3>{row ? 'Editar bloque' : 'Nuevo bloque'}</h3>
      <p>Zona horaria: America/Lima (UTC−05:00).</p>
      <label>
        Inicio del bloque
        <input
          required
          type="datetime-local"
          value={d.start}
          onChange={(e) => set({ ...d, start: e.target.value })}
        />
      </label>
      <label>
        Fin del bloque
        <input
          required
          type="datetime-local"
          value={d.end}
          onChange={(e) => set({ ...d, end: e.target.value })}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <OperationFeedback operation={op} reload={onSaved} />
      <button className="button" disabled={op.busy}>
        {row ? 'Guardar horario' : 'Agregar disponibilidad'}
      </button>
    </form>
  );
}
export function AvailabilityEditor() {
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10)),
    [page, setPage] = useState(1),
    [edit, setEdit] = useState<string | null>(null),
    [revision, setRevision] = useState(0),
    to = new Date(
      (Number.isFinite(Date.parse(from + 'T00:00:00Z'))
        ? Date.parse(from + 'T00:00:00Z')
        : Date.now()) +
        30 * 86400000,
    ).toISOString(),
    q = usePrivateQuery<S3AvailabilityPage>(
      from
        ? '/me/tutoring/availability?from=' +
            encodeURIComponent(from + 'T00:00:00Z') +
            '&to=' +
            encodeURIComponent(to) +
            '&page=' +
            page
        : null,
    ),
    op = useOperation();
  const reload = () => q.reload(),
    current = q.data?.items.find((r) => r.id === edit);
  return (
    <section className="operation-card">
      <h2>Mi disponibilidad</h2>
      <p>
        Los bloques activos no pueden solaparse. Un bloque con reservas confirmadas debe conservar
        su cobertura.
      </p>
      <label>
        Consultar desde
        <input
          type="date"
          required
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <QueryState query={q} />
      {q.data && !q.data.items.length && <p>No hay bloques en estos 30 días.</p>}
      <ul className="record-list">
        {q.data?.items.map((r) => (
          <li key={r.id}>
            <strong>
              {limaDate(r.startAt)} — {limaDate(r.endAt)}
            </strong>
            <span>{r.active ? 'Activo' : 'Inactivo'}</span>
            <button type="button" onClick={() => setEdit(r.id)}>
              Editar bloque
            </button>
            {r.active && (
              <button
                disabled={op.busy}
                onClick={() =>
                  void op.run(
                    '/me/tutoring/availability/' + r.id,
                    { expectedVersion: r.version },
                    reload,
                    'DELETE',
                  )
                }
              >
                Desactivar bloque
              </button>
            )}
          </li>
        ))}
      </ul>
      {q.data && <Pager value={q.data.pagination} onPage={setPage} />}
      <OperationFeedback operation={op} reload={reload} />
      {current && (
        <BlockForm
          key={current.id}
          row={current}
          onSaved={() => {
            setEdit(null);
            reload();
          }}
        />
      )}
      <BlockForm
        key={revision}
        onSaved={() => {
          setRevision((n) => n + 1);
          reload();
        }}
      />
    </section>
  );
}
