import type { S2Agreement, S2Pagination } from '@unimarket/contracts/agreements';
import { ErrorNotice } from '../../components/forms/feedback';
export const labels: Record<string, string> = {
  PENDING: 'Pendiente',
  CONTINUE: 'Continuar',
  REJECTED: 'Rechazada',
  PENDING_ACCEPTANCE: 'Pendiente de aceptación',
  ACCEPTED: 'Aceptado',
  CANCELLED: 'Cancelado',
  COMPLETED: 'Completado',
  UNREPORTED: 'Sin reporte',
  REPORTED: 'Reportado',
  OBSERVED: 'Observado',
  CONFIRMED: 'Confirmado',
  FULFILLMENT_REPORTED: 'Cumplimiento informado',
  RECEIPT_CONFIRMED: 'Recepción confirmada',
  NONE: 'Sin reembolso',
  REFUNDED: 'Reembolsado',
  DISPUTED: 'En revisión',
  REQUESTED: 'Solicitada',
  CREATE_REQUEST: 'Solicitud creada',
  DECIDE_REQUEST: 'Solicitud resuelta',
  CREATE_AGREEMENT: 'Acuerdo creado',
  PROPOSE_VERSION: 'Nueva versión',
  ACCEPT_VERSION: 'Versión aceptada',
  REPORT_PAYMENT: 'Pago reportado',
  OBSERVE_PAYMENT: 'Pago observado',
  CONFIRM_PAYMENT: 'Pago confirmado',
  FULFILLMENT: 'Cumplimiento informado',
  RECEIPT: 'Recepción confirmada',
  COMPLETE: 'Acuerdo completado',
  CANCEL: 'Cancelación solicitada',
  DECIDE_CANCELLATION: 'Anulación resuelta',
  REPORT_REFUND: 'Reembolso reportado',
  CONFIRM_REFUND: 'Reembolso recibido',
  UPLOAD_MEDIA: 'Archivo privado adjuntado',
};
export const money = (c: number | null) =>
  c === null
    ? '—'
    : new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(c / 100);
export const date = (v: string | null) => (v ? new Date(v).toLocaleString('es-PE') : '—');
export function cents(value: string) {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value))
    throw new Error('Ingresa un monto con hasta dos decimales.');
  const [whole, fraction = ''] = value.replace(',', '.').split('.');
  const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(n) || n <= 0 || n > 100000000)
    throw new Error('Monto fuera del rango permitido.');
  return n;
}
export function StateBadges({ agreement: a }: { agreement: S2Agreement }) {
  return (
    <dl className="operation-states">
      {[
        ['Acuerdo', a.status],
        ['Pago', a.payment.status],
        ['Entrega', a.deliveryStatus],
        ...(a.refund.status !== 'NONE' ? [['Reembolso', a.refund.status]] : []),
      ].map(([title, state]) => (
        <div key={title}>
          <dt>{title}</dt>
          <dd>
            <span className={'state-badge state-' + state}>{labels[state] ?? state}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function OperationFeedback({
  operation,
  reload,
}: {
  operation: { error: string; conflict: boolean };
  reload?: () => void;
}) {
  return (
    <ErrorNotice message={operation.error}>
      {operation.conflict && (
        <p>
          Conservamos tu borrador.{' '}
          {reload ? (
            <button type="button" onClick={reload}>
              Recargar estado para revisar
            </button>
          ) : (
            'Actualiza el estado de la operación para revisar'
          )}
          . Revisa los datos antes de enviar de nuevo.
        </p>
      )}
    </ErrorNotice>
  );
}
export function Pagination({
  value,
  onPage,
}: {
  value: S2Pagination;
  onPage: (page: number) => void;
}) {
  return (
    <nav className="pagination" aria-label="Paginación de operaciones">
      <button
        className="button secondary"
        disabled={value.page <= 1}
        onClick={() => onPage(value.page - 1)}
      >
        Anterior
      </button>
      <span>
        Página {value.page} de {Math.max(1, value.totalPages)} · {value.total} resultados
      </span>
      <button
        className="button secondary"
        disabled={value.page >= value.totalPages}
        onClick={() => onPage(value.page + 1)}
      >
        Siguiente
      </button>
    </nav>
  );
}
