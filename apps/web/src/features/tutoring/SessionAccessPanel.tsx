import { useEffect, useState, useRef } from 'react';
import type { S3Reservation, S3SessionAccess } from '@unimarket/contracts/slice3';
import { useSession, useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback } from '../agreements/shared';
import { errorMessage } from '../../app/api-client';
import { limaDate } from '../slice3/policies';
export function SessionAccessPanel({
  reservation: r,
  reload,
}: {
  reservation: S3Reservation;
  reload: () => void;
}) {
  const s = useSession(),
    op = useOperation(),
    [access, setAccess] = useState<S3SessionAccess | null>(null),
    [error, setError] = useState(''),
    [value, setValue] = useState(''),
    [version, setVersion] = useDraft('session-access-version:' + r.id, () => 0),
    [loading, setLoading] = useState(false),
    pending = useRef<AbortController | null>(null),
    allowed = s.user?.role === 'STUDENT' && r.allowedActions.includes('GET_SESSION_ACCESS');
  useEffect(() => {
    setAccess(null);
    setError('');
    return () => pending.current?.abort();
  }, [s.generation, s.status, r.version, allowed]);
  async function reveal() {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError('');
    try {
      const result = await s.request<S3SessionAccess>(
        '/tutoring/reservations/' + r.id + '/session-access',
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) {
        setAccess(result);
        setVersion(result.version);
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setAccess(null);
        setError(errorMessage(e));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (s.user?.role === 'ADMIN') return null;
  return (
    <section className="operation-card">
      <h2>Acceso de la sesión</h2>
      <p>
        Solo tutor y estudiante pueden consultar el acceso con reserva confirmada, acuerdo aceptado
        y pago confirmado.
      </p>
      {allowed ? (
        <button className="button secondary" disabled={loading} onClick={() => void reveal()}>
          {loading ? 'Consultando…' : 'Ver acceso de la sesión'}
        </button>
      ) : (
        <p>
          El acceso está bloqueado o aún no ha sido registrado. Actualiza el estado tras confirmar
          el pago.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {access && allowed && (
        <div className="notice">
          <p>
            {access.accessType === 'EXTERNAL_LINK' ? (
              <a href={access.value} target="_blank" rel="noopener noreferrer">
                Abrir sesión externa
              </a>
            ) : (
              access.value
            )}
          </p>
          <p>Actualizado: {limaDate(access.updatedAt)}</p>
          <button onClick={() => setAccess(null)}>Ocultar acceso</button>
        </div>
      )}
      {s.user?.id === r.tutorId && r.allowedActions.includes('SET_SESSION_ACCESS') && (
        <form
          className="operation-form"
          onSubmit={(e) => {
            e.preventDefault();
            void op.run<{ currentVersion: number }>(
              '/tutoring/reservations/' + r.id + '/session-access',
              {
                expectedVersion: version,
                expectedReservationVersion: r.version,
                accessType: r.modality === 'ONLINE' ? 'EXTERNAL_LINK' : 'LOCATION',
                value: value.trim(),
              },
              (result) => {
                setVersion(result.currentVersion);
                setValue('');
                setAccess(null);
                reload();
              },
              'PUT',
            );
          }}
        >
          <h3>Registrar o actualizar acceso</h3>
          <p>
            Para editar un acceso existente, consulta primero su versión cuando esté disponible.
            Guardar no revela el contenido antes del pago.
          </p>
          <label>
            {r.modality === 'ONLINE' ? 'Enlace HTTPS de sesión' : 'Lugar de la sesión'}
            <input
              required
              type={r.modality === 'ONLINE' ? 'url' : 'text'}
              maxLength={2000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              pattern={r.modality === 'ONLINE' ? 'https://.*' : undefined}
            />
          </label>
          <OperationFeedback operation={op} reload={reload} />
          <button className="button" disabled={op.busy}>
            Guardar acceso privado
          </button>
        </form>
      )}
    </section>
  );
}
