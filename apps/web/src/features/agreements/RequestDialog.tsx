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
        Solicitar acuerdo
      </Link>
    );
  return (
    <>
      <button ref={trigger} className="button" onClick={() => setOpen(true)}>
        Solicitar acuerdo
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
        <h2 id="request-title">Solicitar acuerdo</h2>
        <p>
          Solicitarás «{listing.title}» a {listing.owner.displayName}. El propietario decidirá si
          desea continuar.
        </p>
        <p>
          Los datos de cobro estarán disponibles después de aceptar ambos la misma versión del
          acuerdo.
        </p>
        <OperationFeedback operation={op} reload={() => window.location.reload()} />
        <div className="form-actions">
          <button
            className="button"
            disabled={op.busy}
            onClick={() =>
              void op.run<S2MutationResult>('/requests', { listingId: listing.id }, (r) =>
                navigate('/solicitudes/' + r.resource.id),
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
