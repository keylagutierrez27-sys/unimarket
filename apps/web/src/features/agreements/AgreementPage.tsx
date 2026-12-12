import { ReviewPanel } from '../trust/ReviewPanel';
import { AgreementTutoring } from '../tutoring/AgreementTutoring';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type {
  S2Agreement,
  S2VersionList,
  S2PaymentDetail,
  S2HistoryPage,
} from '@unimarket/contracts/agreements';
import { useSession } from '../../app/session';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import { VersionEditor } from './VersionEditor';
import { VersionComparison } from './VersionComparison';
import { DeliveryPanel } from './DeliveryPanel';
import { CancellationPanel } from './CancellationPanel';
import { AcceptedInstructions, PaymentReportForm } from '../payments/PaymentReportForm';
import { PaymentReviewPanel } from '../payments/PaymentReviewPanel';
import { RefundPanel } from '../payments/RefundPanel';
import { StateBadges, OperationFeedback, money, date, labels, Pagination } from './shared';
export function AgreementPage() {
  const { id } = useParams(),
    { user } = useSession(),
    q = usePrivateQuery<S2Agreement>('/agreements/' + id),
    v = usePrivateQuery<S2VersionList>(q.data ? '/agreements/' + id + '/versions' : null),
    p = usePrivateQuery<S2PaymentDetail>(q.data ? '/agreements/' + id + '/payment' : null),
    [search, setSearch] = useSearchParams(),
    historyPage = Math.max(1, Number(search.get('historyPage')) || 1),
    h = usePrivateQuery<S2HistoryPage>(
      q.data ? '/agreements/' + id + '/history?page=' + historyPage + '&pageSize=20' : null,
    ),
    op = useOperation(),
    a = q.data;
  const reload = () => {
    q.reload();
    v.reload();
    p.reload();
    h.reload();
  };
  return (
    <>
      <Link to="/operaciones?tab=agreements">← Mis acuerdos</Link>
      <h1>Seguimiento del acuerdo</h1>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button onClick={reload}>Reintentar</button>
      </ErrorNotice>
      {a && (
        <>
          <section className="operation-card">
            <h2>{a.listingTitle}</h2>
            <p>
              Tu participación: {a.buyerId === user?.id ? 'Comprador' : 'Vendedor'} ·{' '}
              <Link to={'/publicaciones/' + a.listingId}>Ver publicación</Link>
            </p>
            <StateBadges agreement={a} />
            <p>
              Versión vigente: <strong>{a.currentVersionNumber}</strong> · Monto:{' '}
              {money(a.amountCents)} · Plazo: {date(a.dueAt)}
            </p>
            {a.status === 'PENDING_ACCEPTANCE' && (
              <p>
                Los datos de cobro permanecerán bloqueados hasta que ambos acepten la misma versión.
              </p>
            )}
            <OperationFeedback operation={op} reload={reload} />
            {a.allowedActions.includes('ACCEPT_VERSION') && (
              <button
                className="button"
                disabled={op.busy || !v.data}
                onClick={() =>
                  void op.run(
                    '/agreements/' + a.id + '/acceptances',
                    { expectedVersion: a.version, versionNumber: a.currentVersionNumber },
                    reload,
                  )
                }
              >
                Aceptar versión {a.currentVersionNumber}
              </button>
            )}
            <button className="button secondary" onClick={reload}>
              Actualizar estado
            </button>
          </section>
          <ErrorNotice message={v.error}>
            <button onClick={v.reload}>Reintentar versiones</button>
          </ErrorNotice>
          {v.data && (
            <VersionComparison versions={v.data.items} buyerId={a.buyerId} sellerId={a.sellerId} />
          )}
          <Link to={'/acuerdos/' + a.id + '/versiones'}>Enlace al historial de versiones</Link>
          {a.allowedActions.includes('CREATE_VERSION') && (
            <VersionEditor
              path={'/agreements/' + a.id + '/versions'}
              expectedVersion={a.version}
              initialAmount={a.amountCents}
              tutoring={{ listingId: a.listingId, initial: a.tutoringTerms }}
              onSaved={reload}
              reload={reload}
            />
          )}{' '}
          {a.status === 'ACCEPTED' && a.buyerId === user?.id && (
            <AcceptedInstructions agreementId={a.id} />
          )}{' '}
          {(a.allowedActions.includes('REPORT_PAYMENT') ||
            a.allowedActions.includes('CLARIFY_PAYMENT')) && (
            <PaymentReportForm key={a.payment.currentReportVersion} agreement={a} reload={reload} />
          )}
          <ErrorNotice message={p.error}>
            <button onClick={p.reload}>Reintentar pago</button>
          </ErrorNotice>
          {p.data && <PaymentReviewPanel agreement={a} detail={p.data} reload={reload} />}
          <AgreementTutoring agreement={a} />
          <ReviewPanel agreement={a} reload={reload} />
          {['ACCEPTED', 'CANCELLED', 'COMPLETED'].includes(a.status) && (
            <Link className="button secondary" to={'/incidentes/nuevo?type=AGREEMENT&id=' + a.id}>
              Reportar incidente del acuerdo
            </Link>
          )}
          <DeliveryPanel agreement={a} reload={reload} />
          <CancellationPanel agreement={a} reload={reload} />
          {(a.status === 'CANCELLED' || a.refund.id) && p.data && (
            <RefundPanel agreement={a} refund={p.data.refund} reload={reload} />
          )}
          <section className="operation-card">
            <h2>Historial de la operación</h2>
            {h.loading && <Loading />}
            <ErrorNotice message={h.error}>
              <button onClick={h.reload}>Reintentar historial</button>
            </ErrorNotice>
            {h.data && (
              <>
                {!h.data.items.length && <p>No hay eventos registrados.</p>}
                <ol className="operation-history">
                  {h.data.items.map((item) => (
                    <li key={item.id}>
                      <strong>{labels[item.action] ?? item.action}</strong> · {date(item.createdAt)}{' '}
                      ·{' '}
                      {item.actorId === a.buyerId
                        ? 'Comprador'
                        : item.actorId === a.sellerId
                          ? 'Vendedor'
                          : 'Participante'}
                      {item.versionNumber && <span> · Versión {item.versionNumber}</span>}
                      {item.reason && <p>{item.reason}</p>}
                    </li>
                  ))}
                </ol>
                <Pagination
                  value={h.data.pagination}
                  onPage={(n) => {
                    const next = new URLSearchParams(search);
                    next.set('historyPage', String(n));
                    setSearch(next);
                  }}
                />
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
