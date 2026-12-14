import { Link, useSearchParams } from 'react-router-dom';
import type { S3NotificationsPage } from '@unimarket/contracts/slice3';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { OperationFeedback } from '../agreements/shared';
import { Pager, QueryState } from '../slice3/shared';
import { limaDate, notificationPath } from '../slice3/policies';
const notificationTitles: Record<string, string> = {
  CREATE_REQUEST: 'Nueva solicitud de acuerdo',
  DECIDE_REQUEST: 'Respuesta a tu solicitud',
  CREATE_AGREEMENT: 'Nuevo acuerdo',
  CREATE_VERSION: 'Nueva versión del acuerdo',
  ACCEPT_VERSION: 'Aceptación de condiciones del acuerdo',
  REPORT_PAYMENT: 'Pago externo reportado',
  CONFIRM_PAYMENT: 'Pago confirmado por el receptor',
  OBSERVE_PAYMENT: 'Observación de pago',
  CLARIFY_PAYMENT: 'Aclaración del pago',
  FULFILLMENT: 'Entrega informada',
  RECEIPT: 'Recepción confirmada',
  COMPLETE: 'Acuerdo completado',
  CANCEL: 'Acuerdo cancelado',
  RESERVATION_CREATED: 'Reserva de tutoría creada',
  RESERVATION_CONFIRMATION_RESULT: 'Actualización de confirmación de reserva',
  RESCHEDULE_PROPOSED: 'Propuesta de reprogramación de tutoría',
  RESCHEDULE_DECIDED: 'Respuesta a la reprogramación de tutoría',
  SESSION_ACCESS_UPDATED: 'Acceso de la sesión actualizado',
  REVIEW_CREATED: 'Nueva reseña recibida',
  INCIDENT_CREATED: 'Incidente registrado',
  INCIDENT_ASSIGNED: 'Asignación de revisión de incidente',
  INCIDENT_ASSIGNMENT_REVOKED: 'Asignación de revisión revocada',
  REVIEW_STARTED: 'Incidente en revisión',
  INCIDENT_RESOLVED: 'Incidente resuelto',
  LISTING_RESTRICTED: 'Publicación restringida',
  LISTING_REHABILITATED: 'Publicación rehabilitada',
  USER_RESTRICTED: 'Cuenta suspendida',
  USER_REHABILITATED: 'Cuenta reactivada',
};
export function NotificationCenter() {
  const [s, set] = useSearchParams(),
    q = usePrivateQuery<S3NotificationsPage>('/me/notifications?' + s.toString()),
    op = useOperation();
  const visible = q.data?.items ?? [],
    cutoff = visible.length
      ? new Date(Math.max(...visible.map((n) => Date.parse(n.createdAt)))).toISOString()
      : null;
  return (
    <section className="personal-workspace personal-workspace--narrow notifications-workspace">
      <header className="personal-page-heading">
        <p className="eyebrow">MANTENTE AL DÍA</p>
        <h1>Centro de notificaciones</h1>
      </header>
      <div className="personal-toolbar">
        <label>
          Mostrar notificaciones
          <select value={s.get('read') ?? 'all'} onChange={(e) => set({ read: e.target.value })}>
            <option value="all">Todas</option>
            <option value="unread">No leídas</option>
            <option value="read">Leídas</option>
          </select>
        </label>
        <button
          className="button secondary"
          disabled={op.busy || !cutoff}
          onClick={() =>
            cutoff && void op.run('/me/notifications/read-all', { readBefore: cutoff }, q.reload)
          }
        >
          Marcar todas hasta la fecha visible como leídas
        </button>
        <p className="personal-toolbar-help">
          Los avisos posteriores al último aviso visible conservarán su estado.
        </p>
      </div>
      <QueryState query={q} />
      <OperationFeedback operation={op} reload={q.reload} />
      <ul className="record-list personal-records">
        {visible.map((n) => (
          <li key={n.id} className={'notification-card ' + (n.readAt ? 'is-read' : 'is-unread')}>
            <div className="personal-item-copy">
              <strong>{notificationTitles[n.eventType] ?? 'Actualización de tu operación'}</strong>
              <div className="notification-meta">
                <span className={'notification-status ' + (n.readAt ? 'is-read' : 'is-unread')}>
                  {n.readAt ? 'Leída' : 'No leída'}
                </span>
                <time dateTime={n.createdAt}>{limaDate(n.createdAt)}</time>
              </div>
            </div>
            <div className="notification-actions">
              <Link to={notificationPath(n.targetPath)}>Abrir notificación</Link>
              {!n.readAt && (
                <button
                  disabled={op.busy}
                  onClick={() => void op.run('/me/notifications/' + n.id + '/read', {}, q.reload)}
                >
                  Marcar como leída
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {q.data && !visible.length && (
        <p className="personal-empty">No hay notificaciones con este filtro.</p>
      )}
      {q.data && (
        <div className="personal-pagination">
          <Pager
            value={q.data.pagination}
            onPage={(n) => {
              const p = new URLSearchParams(s);
              p.set('page', String(n));
              set(p);
            }}
          />
        </div>
      )}
    </section>
  );
}
