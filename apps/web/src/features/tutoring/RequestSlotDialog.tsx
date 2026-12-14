import { useEffect, useMemo, useState } from 'react';
import type { S3Offer, S3FreeAvailabilityList } from '@unimarket/contracts/slice3';
import type { S2TutoringSelection } from '@unimarket/contracts/agreements';
import { useQuery } from '../../app/use-query';
import { limaDate, limaInput, toInstant } from '../slice3/policies';
import { QueryState } from '../slice3/shared';
export function RequestSlotDialog({
  offer,
  onSelection,
  initial,
}: {
  offer: Pick<S3Offer, 'tutorId' | 'durationMinutes' | 'allowedModalities'>;
  onSelection: (value: S2TutoringSelection | null) => void;
  initial?: S2TutoringSelection | null;
}) {
  const range = useMemo(() => {
      const now = Date.now();
      return (
        'from=' +
        encodeURIComponent(new Date(now).toISOString()) +
        '&to=' +
        encodeURIComponent(new Date(now + 30 * 86400000).toISOString())
      );
    }, []),
    q = useQuery<S3FreeAvailabilityList>(
      '/tutoring/tutors/' + offer.tutorId + '/availability?' + range,
    ),
    [block, setBlock] = useState(initial?.availabilityId ?? ''),
    [start, setStart] = useState(initial ? limaInput(initial.startAt) : ''),
    [modality, setModality] = useState<'ONLINE' | 'IN_PERSON'>(
      initial?.modality ?? offer.allowedModalities[0] ?? 'ONLINE',
    );
  useEffect(() => {
    try {
      if (!offer.durationMinutes) return onSelection(null);
      const slot = q.data?.items.find((x, index) => x.availabilityId + ':' + index === block),
        startAt = toInstant(start),
        endAt = new Date(Date.parse(startAt) + offer.durationMinutes * 60000).toISOString();
      if (
        !slot ||
        Date.parse(startAt) < Date.parse(slot.startAt) ||
        Date.parse(endAt) > Date.parse(slot.endAt) ||
        Date.parse(startAt) <= Date.now()
      )
        return onSelection(null);
      onSelection({ availabilityId: slot.availabilityId, startAt, endAt, modality });
    } catch {
      onSelection(null);
    }
  }, [block, start, modality, q.data, offer.durationMinutes, onSelection]);
  return (
    <fieldset>
      <legend>Horario propuesto de tutoría</legend>
      <p>
        America/Lima (UTC−05:00). Solicitar no reserva ni garantiza exclusividad. Duración:{' '}
        {offer.durationMinutes ? offer.durationMinutes + ' minutos.' : 'Por definir.'}
      </p>
      <QueryState query={q} />
      <label>
        Bloque disponible
        <select
          required
          value={block}
          onChange={(e) => {
            setBlock(e.target.value);
            const av = q.data?.items.find(
              (x, index) => x.availabilityId + ':' + index === e.target.value,
            );
            if (av) setStart(limaInput(av.startAt));
          }}
        >
          <option value="">Selecciona un bloque</option>
          {q.data?.items.map((a, i) => (
            <option key={a.availabilityId + ':' + i} value={a.availabilityId + ':' + i}>
              {limaDate(a.startAt)} — {limaDate(a.endAt)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Inicio de la sesión
        <input
          required
          type="datetime-local"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        Modalidad de la sesión
        <select value={modality} onChange={(e) => setModality(e.target.value as typeof modality)}>
          {offer.allowedModalities.map((m) => (
            <option key={m} value={m}>
              {m === 'ONLINE' ? 'En línea' : 'Presencial'}
            </option>
          ))}
        </select>
      </label>
      {!q.loading && !q.data?.items.length && <p>Sin disponibilidad en los próximos 30 días.</p>}
    </fieldset>
  );
}
