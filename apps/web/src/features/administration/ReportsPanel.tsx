import { AdminIcon, AdminSummary } from './AdminVisuals';
import { useEffect, useRef, useState } from 'react';
import type { S3Dashboard, S3CategoriesList } from '@unimarket/contracts/slice3';
import type { FacultyDto } from '@unimarket/contracts/responses';
import { usePrivateQuery } from '../../app/use-operation';
import { useQuery } from '../../app/use-query';
import { useSession } from '../../app/session';
import { errorMessage, ApiError } from '../../app/api-client';
import { QueryState, stateName } from '../slice3/shared';
import { limaDate, saveXlsx } from '../slice3/policies';
const names: Record<string, string> = {
  agreements: 'Acuerdos',
  payments: 'Pagos',
  tutoring: 'Tutorías',
  incidents: 'Incidentes',
  audit: 'Auditoría',
  'users.active': 'Usuarios activos',
  'listings.active': 'Publicaciones activas',
  'agreements.count': 'Acuerdos del período',
  'payments.reported': 'Pagos reportados (no aditivos)',
  'payments.confirmed': 'Pagos confirmados (no aditivos)',
  'payments.refunded': 'Reembolsos separados',
  'reservations.count': 'Reservas del período',
  'incidents.count': 'Incidentes del período',
  'audit.count': 'Entradas de auditoría',
};
export function ReportsPanel() {
  const session = useSession(),
    [filters, set] = useState({
      from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
      to: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      categoryId: '',
      facultyId: '',
    }),
    [applied, apply] = useState(filters),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(''),
    [message, setMessage] = useState(''),
    abort = useRef<AbortController | null>(null),
    params = new URLSearchParams({
      from: applied.from + 'T00:00:00Z',
      to: applied.to + 'T00:00:00Z',
      ...(applied.categoryId ? { categoryId: applied.categoryId } : {}),
      ...(applied.facultyId ? { facultyId: applied.facultyId } : {}),
    }),
    q = usePrivateQuery<S3Dashboard>('/admin/dashboard?' + params),
    categories = usePrivateQuery<S3CategoriesList>('/admin/categories'),
    faculties = useQuery<{ items: FacultyDto[] }>('/faculties');
  useEffect(() => () => abort.current?.abort(), [session.generation, session.status]);
  async function download(kind: string, fingerprint: string) {
    if (busy) return;
    setBusy(kind);
    setError('');
    setMessage('');
    const controller = new AbortController();
    abort.current = controller;
    try {
      const file = await session.blob(
        '/admin/reports/' +
          kind +
          '/export.xlsx?' +
          params +
          '&fingerprint=' +
          encodeURIComponent(fingerprint),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      await saveXlsx(file, kind);
      setMessage('Archivo Excel descargado.');
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof ApiError && e.status === 409
            ? 'El reporte cambió. Actualiza la vista previa y vuelve a descargar.'
            : e instanceof ApiError && e.status === 422
              ? 'Reduce el período o los filtros para exportar sin superar el límite.'
              : errorMessage(e),
        );
    } finally {
      if (!controller.signal.aborted) setBusy('');
    }
  }
  return (
    <>
      <h2>Reportes operativos y Excel</h2>
      <p>
        Pagos reportados y confirmados son medidas no aditivas. Los reembolsos se muestran
        separados. Facultad actual, no afiliación histórica.
      </p>
      <AdminSummary
        items={[
          {
            label: 'Reportes disponibles',
            value: q.data?.reports.filter((r) => r.exportable).length,
            hint: 'Listos para descargar con estos filtros',
          },
          {
            label: 'Tipos de reporte',
            value: q.data?.reports.length,
            hint: 'Acuerdos, pagos, tutorías, incidentes y auditoría',
          },
          {
            label: 'Categorías habilitadas',
            value: categories.data?.items.filter((c) => c.active).length,
            hint: 'Configuración actual',
          },
        ]}
      />
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          setError('');
          apply({ ...filters });
          q.reload();
        }}
      >
        <label>
          Reporte desde (UTC)
          <input
            required
            type="date"
            value={filters.from}
            onChange={(e) => set({ ...filters, from: e.target.value })}
          />
        </label>
        <label>
          Reporte hasta (UTC, exclusivo)
          <input
            required
            type="date"
            value={filters.to}
            onChange={(e) => set({ ...filters, to: e.target.value })}
          />
        </label>
        <label>
          Categoría del reporte
          <select
            value={filters.categoryId}
            onChange={(e) => set({ ...filters, categoryId: e.target.value })}
          >
            <option value="">Todas</option>
            {categories.data?.items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="UNKNOWN">Sin categoría</option>
          </select>
        </label>
        <label>
          Facultad actual
          <select
            value={filters.facultyId}
            onChange={(e) => set({ ...filters, facultyId: e.target.value })}
          >
            <option value="">Todas</option>
            {faculties.data?.items.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            <option value="UNKNOWN">Sin facultad</option>
          </select>
        </label>
        <button className="button">Actualizar vista previa</button>
      </form>
      <QueryState query={q} />
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {q.data && (
        <>
          <p>Corte: {limaDate(q.data.asOf)}</p>
          <ul className="record-list admin-metrics">
            {q.data.metrics.map((m, i) => (
              <li key={m.name + ':' + i}>
                <strong>{names[m.name] ?? m.name}</strong>
                <span>
                  {m.count}
                  {m.state ? ' · ' + (stateName[m.state] ?? m.state) : ''}
                </span>
                {m.amountCents !== null && <span>S/ {(m.amountCents / 100).toFixed(2)}</span>}
              </li>
            ))}
          </ul>
          {q.data.notes.map((n) => (
            <p key={n}>{n}</p>
          ))}
          <div className="s3-grid admin-report-grid">
            {q.data.reports.map((r) => (
              <section key={r.kind} className="operation-card">
                <h3>{names[r.kind]}</h3>
                <p>{r.rowCount} filas totales (incluye resumen y criterios).</p>
                <button
                  className="button admin-download"
                  disabled={!r.exportable || !!busy}
                  onClick={() => void download(r.kind, r.fingerprint)}
                >
                  <AdminIcon download />
                  {busy === r.kind
                    ? 'Generando Excel…'
                    : 'Descargar Excel (.xlsx): ' + names[r.kind]}
                </button>
                {!r.exportable && (
                  <p>Supera el límite de exportación. Acota el período o los filtros.</p>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
