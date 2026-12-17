import { AdminHeader, AdminSummary } from './AdminVisuals';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type {
  S3AssignedAdminIncident,
  S3IncidentsPage,
  S3AdminUsersPage,
} from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useSession, useDraft } from '../../app/session';
import { IncidentContent } from '../trust/IncidentPage';
import { OperationFeedback } from '../agreements/shared';
import { QueryState, State } from '../slice3/shared';
export function AdminIncidentPage() {
  const { id } = useParams(),
    session = useSession(),
    [page, setPage] = useState(1),
    meta = usePrivateQuery<S3IncidentsPage>('/admin/incidents?page=' + page),
    details = usePrivateQuery<S3AssignedAdminIncident>('/admin/incidents/' + id),
    admins = usePrivateQuery<S3AdminUsersPage>('/admin/users?pageSize=50'),
    op = useOperation(),
    [reason, setReason] = useDraft('admin-case-reason:' + id, () => ''),
    [resolution, setResolution] = useDraft('admin-case-resolution:' + id, () => ''),
    [assignee, setAssignee] = useState(session.user?.id ?? '');
  const row = meta.data?.items.find((i) => i.id === id),
    i = details.data;
  useEffect(() => {
    if (meta.data && !row && page < meta.data.pagination.totalPages) setPage((n) => n + 1);
  }, [meta.data, row, page]);
  useEffect(() => {
    window.addEventListener('focus', details.reload);
    return () => window.removeEventListener('focus', details.reload);
  }, [details.reload]);
  const reload = () => {
    meta.reload();
    details.reload();
  };
  return (
    <div className="admin-workspace admin-case">
      <Link className="admin-back" to="/administracion?tab=incidents">
        ← Bandeja administrativa
      </Link>
      <AdminHeader title="Revisión administrativa del incidente">
        Revisa el expediente, documenta las intervenciones y conserva la trazabilidad de cada
        resolución.
      </AdminHeader>
      <AdminSummary
        items={[
          {
            label: 'Versión del expediente',
            value: i?.version ?? row?.version,
            hint: 'Última versión cargada',
          },
          {
            label: 'Evidencias del caso',
            value: i?.evidence.length,
            hint: 'Disponibles con asignación activa',
          },
          {
            label: 'Responsables activos',
            value: i?.assignments.filter((a) => !a.revokedAt).length,
            hint: 'Asignaciones del expediente autorizado',
          },
        ]}
      />
      <QueryState query={meta} />
      {row && (
        <section className="operation-card" data-admin-state={row.status}>
          <h2>Metadatos del caso</h2>
          <State value={row.status} />
          <p>El contenido y las evidencias requieren asignación activa y justificada.</p>
          {row.status !== 'RESOLVED' && !i && (
            <form
              className="operation-form"
              onSubmit={(e) => {
                e.preventDefault();
                void op.run(
                  '/admin/incidents/' + id + '/review',
                  { expectedVersion: row.version, reason: reason.trim() },
                  reload,
                );
              }}
            >
              <label>
                Motivo para tomar revisión
                <textarea
                  required
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button className="button" disabled={op.busy || !reason.trim()}>
                Tomar revisión
              </button>
            </form>
          )}
        </section>
      )}
      {details.loading && <p role="status">Comprobando asignación del expediente…</p>}
      {details.error && (
        <p role="status">
          El expediente no está disponible para esta cuenta o requiere asignación. Actualiza la
          bandeja antes de tomar revisión.
        </p>
      )}
      {i && (
        <>
          <div data-admin-state={i.status}>
            <IncidentContent incident={i} reload={reload} />
          </div>
          {i.status !== 'RESOLVED' && (
            <section className="operation-card">
              <h2>Responsables del expediente</h2>
              <form
                className="operation-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void op.run(
                    '/admin/incidents/' + i.id + '/assignments',
                    { expectedVersion: i.version, adminId: assignee, reason: reason.trim() },
                    reload,
                  );
                }}
              >
                <label>
                  Administrador responsable
                  <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    {admins.data?.items
                      .filter((a) => a.role === 'ADMIN' && a.enabled)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.displayName}
                          {a.id === session.user?.id ? ' (mi cuenta)' : ''}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Motivo de asignación o revocación
                  <textarea
                    required
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
                <button className="button" disabled={op.busy || !reason.trim() || !assignee}>
                  Asignar responsable
                </button>
              </form>
              <ul className="record-list">
                {i.assignments.map((a) => (
                  <li key={a.adminId} data-admin-state={a.revokedAt ? 'REVOKED' : 'ACTIVE'}>
                    {a.adminId === session.user?.id ? 'Mi asignación' : 'Responsable asignado'} ·{' '}
                    {a.revokedAt ? 'Revocada' : 'Activa'}
                    {!a.revokedAt && (
                      <button
                        disabled={op.busy || !reason.trim()}
                        onClick={() =>
                          void op.run(
                            '/admin/incidents/' + i.id + '/assignments/' + a.adminId,
                            { expectedVersion: i.version, reason: reason.trim() },
                            reload,
                            'DELETE',
                          )
                        }
                      >
                        Revocar asignación
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {i.status === 'IN_REVIEW' && (
            <form
              className="operation-card operation-form"
              onSubmit={(e) => {
                e.preventDefault();
                void op.run(
                  '/admin/incidents/' + i.id + '/resolutions',
                  { expectedVersion: i.version, reason: resolution.trim() },
                  reload,
                );
              }}
            >
              <h2>Resolver incidente</h2>
              <label>
                Resolución documentada
                <textarea
                  required
                  maxLength={1000}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                />
              </label>
              <p>
                Esta acción registra la resolución sin mover dinero ni confirmar operaciones por las
                partes.
              </p>
              <button className="button" disabled={op.busy || !resolution.trim()}>
                Registrar resolución
              </button>
            </form>
          )}
        </>
      )}
      <OperationFeedback operation={op} reload={reload} />
      <button className="button secondary" onClick={reload}>
        Actualizar expediente
      </button>
    </div>
  );
}
