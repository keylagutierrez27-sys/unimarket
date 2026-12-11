import { Link, useSearchParams } from 'react-router-dom';
import type { S2RequestPage, S2AgreementPage } from '@unimarket/contracts/agreements';
import { usePrivateQuery } from '../../app/use-operation';
import { Loading, ErrorNotice, Empty } from '../../components/forms/feedback';
import { labels, Pagination, date } from './shared';
export function OperationsInbox() {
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
    <>
      <div className="page-heading">
        <h1>Mis operaciones</h1>
        <Link className="button secondary" to="/medios-de-cobro">
          Mis medios de cobro
        </Link>
      </div>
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
          Participación
          <select value={role} onChange={(e) => change('role', e.target.value)}>
            <option value="buyer">Como comprador</option>
            <option value="seller">Como vendedor</option>
          </select>
        </label>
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
                <h2>
                  <Link to={(kind === 'requests' ? '/solicitudes/' : '/acuerdos/') + item.id}>
                    {item.listingTitle}
                  </Link>
                </h2>
                <p>
                  {labels[item.status]} · {date(item.createdAt)}
                </p>
                <Link to={(kind === 'requests' ? '/solicitudes/' : '/acuerdos/') + item.id}>
                  Ver detalle
                </Link>
              </article>
            ))}
          </div>
          <Pagination value={q.data.pagination} onPage={(n) => change('page', String(n))} />
        </>
      )}
    </>
  );
}
