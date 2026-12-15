import { OperationProgress, nextOperation } from './OperationProgress';
import { useSession } from '../../app/session';
import type { S2Agreement } from '@unimarket/contracts/agreements';
import { Link, useSearchParams } from 'react-router-dom';
import type { S2RequestPage, S2AgreementPage } from '@unimarket/contracts/agreements';
import { usePrivateQuery } from '../../app/use-operation';
import { Loading, ErrorNotice, Empty } from '../../components/forms/feedback';
import { labels, Pagination, date } from './shared';
export function OperationsInbox() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams(),
    kind = params.get('tab') === 'agreements' ? 'agreements' : 'requests',
    role = params.get('role') === 'seller' ? 'seller' : 'buyer',
    status = params.get('status') ?? '',
    page = Math.max(1, Number(params.get('page')) || 1);
  const query = new URLSearchParams({
      role,
      page: String(page),
      pageSize: '20',
      ...(status ? { status } : {}),
    }),
    q = usePrivateQuery<S2RequestPage | S2AgreementPage>('/' + kind + '?' + query);
  function change(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key !== 'page') next.set('page', '1');
    if (key === 'tab') next.delete('status');
    setParams(next);
  }
  return (
    <section className="operation-workspace">
      <div className="page-heading">
        <h1>Mis operaciones</h1>
        <Link className="button secondary" to="/medios-de-cobro">
          Mis medios de cobro
        </Link>
      </div>
      <div className="operation-role-tabs" aria-label="Mis compras y ventas">
        <button
          className="button secondary"
          aria-pressed={role === 'buyer'}
          onClick={() => change('role', 'buyer')}
        >
          Mis compras / Tutorías solicitadas
        </button>
        <button
          className="button secondary"
          aria-pressed={role === 'seller'}
          onClick={() => change('role', 'seller')}
        >
          Mis ventas / Tutorías impartidas
        </button>
      </div>
      <p className="muted">
        {role === 'buyer'
          ? 'Tus compras y servicios solicitados, con el siguiente paso a la vista.'
          : 'Tus ventas y servicios ofrecidos, con las acciones que te corresponden.'}
      </p>
      <div className="operation-tabs" aria-label="Tipo de operación">
        {[
          ['requests', 'Solicitudes'],
          ['agreements', 'Acuerdos'],
        ].map(([value, text]) => (
          <button
            className="button secondary"
            key={value}
            aria-pressed={kind === value}
            onClick={() => change('tab', value)}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="management-toolbar">
        <label>
          Estado
          <select value={status} onChange={(e) => change('status', e.target.value)}>
            <option value="">Todos</option>
            {(kind === 'requests'
              ? ['PENDING', 'CONTINUE', 'REJECTED']
              : ['PENDING_ACCEPTANCE', 'ACCEPTED', 'CANCELLED', 'COMPLETED']
            ).map((v) => (
              <option key={v} value={v}>
                {labels[v]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button onClick={q.reload}>Reintentar</button>
      </ErrorNotice>
      {q.data && (
        <>
          {!q.data.items.length && <Empty title="Todavía no hay operaciones con estos filtros" />}
          <div className="operations-list">
            {q.data.items.map((item) => (
              <article className="operation-card" key={item.id}>
                <h2>{item.listingTitle}</h2>
                <p>
                  {labels[item.status]} · {date(item.createdAt)}
                </p>
                {'payment' in item && <OperationProgress agreement={item as S2Agreement} />}
                <p className="operation-waiting">
                  {'payment' in item
                    ? nextOperation(item as S2Agreement, user?.id).message
                    : item.status === 'PENDING'
                      ? role === 'seller'
                        ? 'Tienes una solicitud por responder.'
                        : 'Esperando que el vendedor acepte tu solicitud.'
                      : 'Revisa la resolución de tu solicitud.'}
                </p>
                <Link
                  className="button"
                  to={
                    'agreementId' in item && item.agreementId
                      ? '/acuerdos/' + item.agreementId
                      : (kind === 'requests' ? '/solicitudes/' : '/acuerdos/') + item.id
                  }
                >
                  {'payment' in item
                    ? nextOperation(item as S2Agreement, user?.id).label
                    : item.status === 'PENDING' && role === 'seller'
                      ? 'Aceptar solicitud'
                      : 'agreementId' in item && item.agreementId
                        ? 'Ver acuerdo'
                        : 'Ver solicitud'}
                </Link>
              </article>
            ))}
          </div>
          <Pagination value={q.data.pagination} onPage={(n) => change('page', String(n))} />
        </>
      )}
    </section>
  );
}
