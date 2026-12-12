import { useState } from 'react';
import type { ListingDto, SchoolDto } from '@unimarket/contracts/responses';
import type { S3Offer } from '@unimarket/contracts/slice3';
import { useQuery } from '../../app/use-query';
import { useDraft } from '../../app/session';
import { useOperation } from '../../app/use-operation';
import { OperationFeedback } from '../agreements/shared';
export function TutoringOfferEditor({
  listing,
  initial,
  onSaved,
}: {
  listing: ListingDto;
  initial: S3Offer | null;
  onSaved: () => void;
}) {
  const schools = useQuery<{ items: SchoolDto[] }>('/schools'),
    op = useOperation(),
    [saved, setSaved] = useState(false);
  const [draft, set] = useDraft('offer:' + listing.id, () => ({
    course: initial?.course ?? '',
    topic: initial?.topic ?? '',
    schoolId: initial?.schoolId ?? '',
    durationMinutes: initial?.durationMinutes ?? 60,
    online: initial?.allowedModalities.includes('ONLINE') ?? listing.modality !== 'IN_PERSON',
    inPerson: initial?.allowedModalities.includes('IN_PERSON') ?? listing.modality === 'IN_PERSON',
  }));
  return (
    <form
      className="operation-card operation-form"
      onSubmit={(e) => {
        e.preventDefault();
        void op.run(
          '/me/tutoring/offers/' + listing.id,
          {
            expectedVersion: initial?.version ?? 0,
            course: draft.course.trim(),
            topic: draft.topic.trim(),
            schoolId: draft.schoolId,
            durationMinutes: draft.durationMinutes,
            allowedModalities: [
              ...(draft.online ? ['ONLINE'] : []),
              ...(draft.inPerson ? ['IN_PERSON'] : []),
            ],
          },
          () => {
            setSaved(true);
            onSaved();
          },
          'PUT',
        );
      }}
    >
      <h3>Datos académicos: {listing.title}</h3>
      {initial?.legacyIncomplete && <p>Completa los datos académicos de esta oferta anterior.</p>}
      <label>
        Curso
        <input
          required
          maxLength={120}
          value={draft.course}
          onChange={(e) => set({ ...draft, course: e.target.value })}
        />
      </label>
      <label>
        Tema
        <textarea
          required
          maxLength={300}
          value={draft.topic}
          onChange={(e) => set({ ...draft, topic: e.target.value })}
        />
      </label>
      <label>
        Escuela de la tutoría
        <select
          required
          value={draft.schoolId}
          onChange={(e) => set({ ...draft, schoolId: e.target.value })}
        >
          <option value="">Selecciona una escuela</option>
          {schools.data?.items.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Duración en minutos
        <input
          type="number"
          min="1"
          required
          value={draft.durationMinutes}
          onChange={(e) => set({ ...draft, durationMinutes: Number(e.target.value) })}
        />
      </label>
      <fieldset>
        <legend>Modalidades compatibles</legend>
        {listing.modality !== 'IN_PERSON' && (
          <label>
            <input
              type="checkbox"
              checked={draft.online}
              onChange={(e) => set({ ...draft, online: e.target.checked })}
            />{' '}
            En línea
          </label>
        )}
        {listing.modality !== 'ONLINE' && (
          <label>
            <input
              type="checkbox"
              checked={draft.inPerson}
              onChange={(e) => set({ ...draft, inPerson: e.target.checked })}
            />{' '}
            Presencial
          </label>
        )}
      </fieldset>
      <OperationFeedback operation={op} reload={onSaved} />
      {schools.error && <p role="alert">{schools.error}</p>}
      {saved && <p role="status">Datos académicos guardados.</p>}
      <button
        className="button"
        disabled={op.busy || (!draft.online && !draft.inPerson) || listing.status !== 'AVAILABLE'}
      >
        Guardar oferta académica
      </button>
      {listing.status !== 'AVAILABLE' && (
        <p>Reactiva la publicación para editar su oferta académica.</p>
      )}
    </form>
  );
}
