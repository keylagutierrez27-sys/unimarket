import type { S2TutoringSelection } from '@unimarket/contracts/agreements';
import type { S3Offer } from '@unimarket/contracts/slice3';
import { useQuery } from '../../app/use-query';
import { RequestSlotDialog } from '../tutoring/RequestSlotDialog';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ListingDto } from '@unimarket/contracts/responses';
import type { S2MutationResult } from '@unimarket/contracts/agreements';
import { useSession } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback } from './shared';
export function RequestDialog({ listing }: { listing: ListingDto }) {
  const session = useSession(),
    navigate = useNavigate(),
    [search, setSearch] = useSearchParams(),
    [open, setOpen] = useState(search.get('solicitar') === '1'),
    op = useOperation(),
    [selection, setSelection] = useState<S2TutoringSelection | null>(null),
    dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open && session.status === 'authenticated') {
      dialog.current?.showModal();
      return () => dialog.current?.close();
    }
  }, [open, session.status]);
  function close() {
    setOpen(false);
    if (search.has('solicitar')) {
      const next = new URLSearchParams(search);
      next.delete('solicitar');
      setSearch(next, { replace: true });
    }
    trigger.current?.focus();
  }
  const cta =
    listing.type === 'PRODUCT'
      ? 'Solicitar producto'
      : listing.serviceKind === 'TUTORING'
        ? 'Solicitar tutoría'
        : 'Solicitar servicio';
  if (session.status === 'loading') return null;
  if (listing.status !== 'AVAILABLE')
    return <p>Esta publicación no está disponible para solicitudes.</p>;
  if (session.user?.id === listing.owner.id) return <p>Esta publicación es tuya.</p>;
  if (session.user?.role === 'ADMIN')
    return <p>Las solicitudes se realizan con una cuenta de estudiante.</p>;
  if (session.status === 'anonymous')
    return (
      <Link
        className="button"
        to={
          '/login?returnTo=' + encodeURIComponent('/publicaciones/' + listing.id + '?solicitar=1')
        }
      >
        {cta}
      </Link>
    );
  return (
    <>
      <button ref={trigger} className="button" onClick={() => setOpen(true)}>
        {cta}
      </button>
      <dialog
        ref={dialog}
        className="operation-dialog"
        aria-labelledby="request-title"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <h2 id="request-title">{cta}</h2>
        <p>
          Solicitarás «{listing.title}» a {listing.owner.displayName}. El propietario decidirá si
          desea continuar.
        </p>
        {listing.type === 'PRODUCT' ? (
          <div className="direct-purchase-notice">
            <strong>
              Precio fijo:{' '}
              {new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(
                (listing.priceCents ?? 0) / 100,
              )}
            </strong>
            <p>
              Sin renegociación. Entrega coordinada en un lugar seguro del campus UNSCH dentro de 7
              días desde la solicitud. Al confirmar, aceptas estas condiciones. Los datos de cobro
              se habilitan cuando el vendedor acepta la solicitud. El pago P2P externo requiere
              confirmación manual del vendedor.
            </p>
          </div>
        ) : (
          <p>
            Los datos de cobro estarán disponibles después de aceptar ambos la misma versión del
            acuerdo.
          </p>
        )}
        {listing.serviceKind === 'TUTORING' && open && (
          <TutoringRequestFields id={listing.id} onSelection={setSelection} />
        )}
        <OperationFeedback operation={op} reload={() => window.location.reload()} />
        <div className="form-actions">
          <button
            className="button"
            disabled={op.busy || (listing.serviceKind === 'TUTORING' && !selection)}
            onClick={() =>
              void op.run<S2MutationResult>(
                '/requests',
                {
                  listingId: listing.id,
                  ...(listing.type === 'PRODUCT' ? { expectedPriceCents: listing.priceCents } : {}),
                  ...(selection ? { tutoringSelection: selection } : {}),
                },
                (r) => navigate('/solicitudes/' + r.resource.id),
              )
            }
          >
            {op.busy ? 'Enviando…' : 'Confirmar solicitud'}
          </button>
          <button className="button secondary" disabled={op.busy} onClick={close}>
            Volver
          </button>
        </div>
      </dialog>
    </>
  );
}

function TutoringRequestFields({
  id,
  onSelection,
}: {
  id: string;
  onSelection: (value: S2TutoringSelection | null) => void;
}) {
  const q = useQuery<S3Offer>('/tutoring/offers/' + id);
  return q.data && !q.data.legacyIncomplete ? (
    <RequestSlotDialog offer={q.data} onSelection={onSelection} />
  ) : (
    <p role="status">
      {q.loading
        ? 'Cargando datos de tutoría…'
        : 'El tutor debe completar sus datos académicos y disponibilidad antes de solicitar una sesión.'}
    </p>
  );
}
