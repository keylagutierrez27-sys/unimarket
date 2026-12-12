import type { ReactNode } from 'react';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import type { S3Pagination } from '@unimarket/contracts/slice3';
export const stateName: Record<string, string> = {
  PENDING_PAYMENT: 'Pendiente de pago',
  CONFIRMED: 'Confirmado',
  REQUESTED: 'Solicitado',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
  OPEN: 'Abierto',
  IN_REVIEW: 'En revisión',
  RESOLVED: 'Resuelto',
  PROPOSED: 'Propuesta pendiente',
  ACCEPTED: 'Aceptado',
  PENDING: 'Pendiente',
  SENDING: 'En envío',
  SENT: 'Enviado',
  FAILED: 'Fallido',
  RECEIVED: 'Recibido',
  REFUNDED: 'Reembolso recibido',
  FULFILLMENT_REPORTED: 'Entrega informada',
  RECEIPT_CONFIRMED: 'Recepción confirmada',
  UNREPORTED: 'Sin reportar',
  REPORTED: 'Reportado',
  OBSERVED: 'Observado',
  COMPLETED: 'Completado',
  PENDING_ACCEPTANCE: 'Pendiente de aceptación',
};
export function State({ value }: { value: string }) {
  return <span className="state-badge">{stateName[value] ?? value}</span>;
}
export function QueryState({
  query,
}: {
  query: { loading: boolean; error: string; reload(): void };
}) {
  return (
    <>
      {query.loading && <Loading />}
      <ErrorNotice message={query.error}>
        <button onClick={query.reload}>Reintentar consulta</button>
      </ErrorNotice>
    </>
  );
}
export function Pager({ value, onPage }: { value: S3Pagination; onPage: (page: number) => void }) {
  return (
    <nav className="form-actions" aria-label="Páginas de resultados">
      <button disabled={value.page <= 1} onClick={() => onPage(value.page - 1)}>
        Anterior
      </button>
      <span>
        Página {value.page} de {Math.max(1, value.totalPages)} · {value.total} resultados
      </span>
      <button disabled={value.page >= value.totalPages} onClick={() => onPage(value.page + 1)}>
        Siguiente
      </button>
    </nav>
  );
}
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="operation-card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
export const emptyPagination = { page: 1, pageSize: 20, total: 0, totalPages: 0 };
