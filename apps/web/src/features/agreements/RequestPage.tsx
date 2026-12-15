import { OperationProgress } from './OperationProgress';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { S2Request } from '@unimarket/contracts/agreements';
import { usePrivateQuery, useOperation } from '../../app/use-operation';
import { useSession } from '../../app/session';
import { Loading, ErrorNotice } from '../../components/forms/feedback';
import { VersionEditor } from './VersionEditor';
import { labels, date, OperationFeedback } from './shared';
export function RequestPage() {
  const { id } = useParams(),
    q = usePrivateQuery<S2Request>('/requests/' + id),
    op = useOperation(),
    navigate = useNavigate(),
    { user } = useSession(),
    r = q.data;
  return (
    <section className="operation-workspace">
      <Link to="/operaciones">← Mis operaciones</Link>
      <h1>Detalle de solicitud</h1>
      {q.loading && <Loading />}
      <ErrorNotice message={q.error}>
        <button onClick={q.reload}>Reintentar</button>
      </ErrorNotice>
      {r && (
        <>
          <section className="operation-card">
            <h2>{r.listingTitle}</h2>
            <OperationProgress product={r.listingType === 'PRODUCT'} />
            {r.listingType === 'PRODUCT' && (
              <div className="direct-purchase-notice">
                <strong>
                  Compra directa ·{' '}
                  {r.productAmountCents
                    ? new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(
                        r.productAmountCents / 100,
                      )
                    : 'Solicitud anterior sin condiciones fijas'}
                </strong>
                <p>
                  {r.productConditions ??
                    'El comprador debe enviar una nueva solicitud desde la publicación para usar la compra directa.'}
                </p>
                {r.productDueAt && <p>Entrega hasta: {date(r.productDueAt)}</p>}
              </div>
            )}
            <Link to={'/publicaciones/' + r.listingId}>Ver publicación</Link>
            <p>
              Estado: <strong>{labels[r.status]}</strong>
            </p>
            <p>
              Tu participación: {r.buyerId === user?.id ? 'Comprador' : 'Vendedor'} · Creada:{' '}
              {date(r.createdAt)}
            </p>
            {r.resolvedAt && <p>Resuelta: {date(r.resolvedAt)}</p>}
            <OperationFeedback operation={op} reload={q.reload} />
            {r.allowedActions.includes('DECIDE_REQUEST') && (
              <div className="form-actions">
                <button
                  className="button"
                  disabled={op.busy}
                  onClick={() =>
                    void op.run(
                      '/requests/' + r.id + '/decision',
                      { expectedVersion: r.version, decision: 'CONTINUE' },
                      q.reload,
                    )
                  }
                >
                  {r.listingType === 'PRODUCT' ? 'Aceptar solicitud' : 'Aceptar continuar'}
                </button>
                <button
                  className="button secondary"
                  disabled={op.busy}
                  onClick={() =>
                    void op.run(
                      '/requests/' + r.id + '/decision',
                      { expectedVersion: r.version, decision: 'REJECT' },
                      q.reload,
                    )
                  }
                >
                  Rechazar solicitud
                </button>
              </div>
            )}
            {r.agreementId && (
              <Link className="button" to={'/acuerdos/' + r.agreementId}>
                Ver acuerdo
              </Link>
            )}
            {r.status === 'PENDING' && r.buyerId === user?.id && (
              <p className="operation-waiting">Esperando que el vendedor acepte tu solicitud.</p>
            )}
            {r.status === 'CONTINUE' && !r.agreementId && r.listingType !== 'PRODUCT' && (
              <p>
                Continuar permite definir las condiciones; aún deben aceptarlas ambos participantes.
              </p>
            )}
          </section>
          {r.listingType !== 'PRODUCT' && r.allowedActions.includes('CREATE_AGREEMENT') && (
            <VersionEditor
              path={'/requests/' + r.id + '/agreements'}
              first
              expectedVersion={r.version}
              tutoring={{ listingId: r.listingId, initial: r.tutoringSelection }}
              reload={q.reload}
              onSaved={(result) => navigate('/acuerdos/' + result.resource.id)}
            />
          )}
        </>
      )}
    </section>
  );
}
