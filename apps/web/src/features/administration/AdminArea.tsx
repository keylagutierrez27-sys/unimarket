import { AdminHeader, AdminSummary } from './AdminVisuals';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { S3CategoriesList, S3IncidentsPage } from '@unimarket/contracts/slice3';
import { useSession } from '../../app/session';
import { usePrivateQuery } from '../../app/use-operation';
import { QueryState, Pager, State } from '../slice3/shared';
import { ModerationPanel } from './ModerationPanel';
import { CategoriesPanel } from './CategoriesPanel';
import { AdminMailPanel } from './AdminMailPanel';
import { AuditPanel } from './AuditPanel';
import { ReportsPanel } from './ReportsPanel';
import { limaDate } from '../slice3/policies';
export function AdminGuard({ children }: { children: ReactNode }) {
  const s = useSession(),
    q = usePrivateQuery<S3CategoriesList>(s.user?.role === 'ADMIN' ? '/admin/categories' : null);
  if (s.status !== 'authenticated' || s.user?.role !== 'ADMIN')
    return <p role="alert">Esta sección requiere una cuenta ADMIN con segundo factor.</p>;
  if (!q.data)
    return (
      <>
        <p>Comprobando acceso administrativo y MFA…</p>
        <QueryState query={q} />
      </>
    );
  return <>{children}</>;
}
function AdminIncidents() {
  const [s, set] = useSearchParams(),
    page = Math.max(1, Number(s.get('page')) || 1),
    status = s.get('status') ?? '',
    q = usePrivateQuery<S3IncidentsPage>(
      '/admin/incidents?page=' + page + (status ? '&status=' + status : ''),
    );
  return (
    <section className="admin-section">
      <h2>Incidentes reportados</h2>
      <p>
        La bandeja muestra metadatos. Revisar contenido o evidencias requiere una asignación
        justificada.
      </p>
      <AdminSummary
        items={[
          {
            label: 'Incidentes encontrados',
            value: q.data?.pagination.total,
            hint: 'Según los filtros actuales',
          },
          {
            label: 'Pendientes visibles',
            value: q.data?.items.filter((i) => i.status !== 'RESOLVED').length,
            hint: 'En esta página',
          },
          {
            label: 'Resueltos visibles',
            value: q.data?.items.filter((i) => i.status === 'RESOLVED').length,
            hint: 'En esta página',
          },
        ]}
      />
      <label className="admin-single-filter">
        Estado de revisión
        <select
          value={status}
          onChange={(e) =>
            set({ tab: 'incidents', ...(e.target.value ? { status: e.target.value } : {}) })
          }
        >
          <option value="">Todos</option>
          <option value="OPEN">Abiertos</option>
          <option value="IN_REVIEW">En revisión</option>
          <option value="RESOLVED">Resueltos</option>
        </select>
      </label>
      <QueryState query={q} />
      <ul className="record-list">
        {q.data?.items.map((i) => (
          <li key={i.id} data-admin-state={i.status}>
            <Link to={'/administracion/incidentes/' + i.id}>
              Revisar incidente del {limaDate(i.createdAt)}
            </Link>
            <State value={i.status} />
          </li>
        ))}
      </ul>
      {q.data && !q.data.items.length && (
        <p className="admin-empty">Sin incidentes con estos filtros.</p>
      )}
      {q.data && (
        <Pager
          value={q.data.pagination}
          onPage={(n) => set({ tab: 'incidents', page: String(n), ...(status ? { status } : {}) })}
        />
      )}
    </section>
  );
}
export function AdminArea() {
  const [s] = useSearchParams(),
    tab = s.get('tab') ?? 'listings',
    tabs = [
      ['listings', 'Publicaciones'],
      ['users', 'Cuentas'],
      ['incidents', 'Incidentes'],
      ['categories', 'Categorías'],
      ['audit', 'Auditoría'],
      ['reports', 'Reportes Excel'],
      ['mail', 'Correo'],
    ];
  return (
    <div className="admin-workspace">
      <AdminHeader title="Administración">
        Acciones protegidas por rol ADMIN y segundo factor. Cada intervención conserva auditoría.
      </AdminHeader>
      <nav className="admin-tabs" aria-label="Secciones de administración">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            to={'/administracion?tab=' + key}
            aria-current={tab === key ? 'page' : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="admin-panel" key={tab}>
        {tab === 'users' ? (
          <ModerationPanel kind="users" />
        ) : tab === 'incidents' ? (
          <AdminIncidents />
        ) : tab === 'categories' ? (
          <CategoriesPanel />
        ) : tab === 'audit' ? (
          <AuditPanel />
        ) : tab === 'reports' ? (
          <ReportsPanel />
        ) : tab === 'mail' ? (
          <AdminMailPanel />
        ) : (
          <ModerationPanel kind="listings" />
        )}
      </div>
    </div>
  );
}
