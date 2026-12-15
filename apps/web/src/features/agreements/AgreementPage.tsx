import { OperationProgress, nextOperation } from './OperationProgress';
import { ReviewPanel } from '../trust/ReviewPanel';
import { AgreementTutoring } from '../tutoring/AgreementTutoring';
import { Link, useParams, useSearchParams, useLocation } from 'react-router-dom';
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
  const location = useLocation();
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
    <section className="operation-workspace">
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
              Tu participación:{' '}
              {a.serviceKind === 'TUTORING'
                ? a.buyerId === user?.id
                  ? 'Estudiante'
                  : 'Tutor'
                : a.buyerId === user?.id
                  ? 'Comprador'
                  : 'Vendedor'}{' '}
              · <Link to={'/publicaciones/' + a.listingId}>Ver publicación</Link>
            </p>
            <OperationProgress agreement={a} />
            <StateBadges agreement={a} />
            <p className="operation-waiting">{nextOperation(a, user?.id).message}</p>
            <p>
              {a.listingType !== 'PRODUCT' && (
                <>
                  Versión vigente: <strong>{a.currentVersionNumber}</strong> ·{' '}
                </>
              )}
              Monto: {money(a.amountCents)} · Entrega hasta: {date(a.dueAt)}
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
                {a.listingType === 'PRODUCT'
                  ? 'Confirmar acuerdo'
                  : 'Aceptar versión ' + a.currentVersionNumber}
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
            <details
              className="operation-disclosure"
              open={
                a.listingType !== 'PRODUCT' &&
                (a.status === 'PENDING_ACCEPTANCE' || location.pathname.endsWith('/versiones'))
                  ? true
                  : undefined
              }
            >
              <summary>
                {a.listingType === 'PRODUCT'
                  ? 'Condiciones de compra e historial'
                  : 'Propuestas e historial de versiones'}
              </summary>
              <VersionComparison
                versions={v.data.items}
                buyerId={a.buyerId}
                sellerId={a.sellerId}
              />
              <Link to={'/acuerdos/' + a.id + '/versiones'}>Enlace al historial de versiones</Link>
            </details>
          )}
          {a.listingType !== 'PRODUCT' && a.allowedActions.includes('CREATE_VERSION') && (
            <VersionEditor
              path={'/agreements/' + a.id + '/versions'}
              expectedVersion={a.version}
              initialAmount={a.amountCents}
              tutoring={{ listingId: a.listingId, initial: a.tutoringTerms }}
              onSaved={reload}
              reload={reload}
            />
          )}{' '}
          {a.status === 'ACCEPTED' &&
            a.payment.status !== 'CONFIRMED' &&
            a.buyerId === user?.id && <AcceptedInstructions agreementId={a.id} />}{' '}
          {(a.allowedActions.includes('REPORT_PAYMENT') ||
            a.allowedActions.includes('CLARIFY_PAYMENT')) && (
            <PaymentReportForm key={a.payment.currentReportVersion} agreement={a} reload={reload} />
          )}
          <ErrorNotice message={p.error}>
            <button onClick={p.reload}>Reintentar pago</button>
          </ErrorNotice>
          {p.data &&
            (a.allowedActions.includes('CONFIRM_PAYMENT') ? (
              <PaymentReviewPanel agreement={a} detail={p.data} reload={reload} />
            ) : (
              <details className="operation-disclosure">
                <summary>Comprobantes e historial de pago</summary>
                <PaymentReviewPanel agreement={a} detail={p.data} reload={reload} />
              </details>
            ))}
          <AgreementTutoring agreement={a} />
          <ReviewPanel agreement={a} reload={reload} />
          {(a.payment.status === 'CONFIRMED' || a.status === 'COMPLETED') && (
            <DeliveryPanel agreement={a} reload={reload} />
          )}
          {a.allowedActions.some((x) => ['REPORT_REFUND', 'CONFIRM_REFUND'].includes(x)) &&
            p.data && <RefundPanel agreement={a} refund={p.data.refund} reload={reload} />}
          <details
            className="operation-disclosure"
            open={a.allowedActions.includes('DECIDE_MUTUAL_CANCELLATION') ? true : undefined}
          >
            <summary>¿Hay un problema? Cancelación, reembolso o incidente</summary>
            {['ACCEPTED', 'CANCELLED', 'COMPLETED'].includes(a.status) && (
              <Link className="button secondary" to={'/incidentes/nuevo?type=AGREEMENT&id=' + a.id}>
                Reportar incidente del acuerdo
              </Link>
            )}
            <CancellationPanel agreement={a} reload={reload} />
            {(a.status === 'CANCELLED' || a.refund.id) &&
              !a.allowedActions.some((x) => ['REPORT_REFUND', 'CONFIRM_REFUND'].includes(x)) &&
              p.data && <RefundPanel agreement={a} refund={p.data.refund} reload={reload} />}
          </details>
          <details className="operation-disclosure">
            <summary>Historial de la operación</summary>
            <section className="operation-card">
              <h2>Eventos registrados</h2>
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
                        <strong>{labels[item.action] ?? item.action}</strong> ·{' '}
                        {date(item.createdAt)} ·{' '}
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
          </details>
        </>
      )}
    </section>
  );
}
