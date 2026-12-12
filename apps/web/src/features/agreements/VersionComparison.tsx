import { limaDate } from '../slice3/policies';
import { useState } from 'react';
import type { S2Version } from '@unimarket/contracts/agreements';
import { money, date } from './shared';
export function VersionComparison({
  versions,
  buyerId,
  sellerId,
}: {
  versions: S2Version[];
  buyerId: string;
  sellerId: string;
}) {
  const [left, setLeft] = useState<number | null>(null),
    [right, setRight] = useState<number | null>(null);
  const a = versions.find((v) => v.versionNumber === left) ?? versions.at(-2) ?? versions[0],
    b = versions.find((v) => v.versionNumber === right) ?? versions.at(-1);
  return (
    <section className="operation-card">
      <h2>Historial y comparador de versiones</h2>
      {versions.length > 1 && (
        <div className="two-columns">
          <label>
            Comparar versión
            <select value={a?.versionNumber} onChange={(e) => setLeft(Number(e.target.value))}>
              {versions.map((v) => (
                <option key={v.versionNumber} value={v.versionNumber}>
                  {v.versionNumber}
                </option>
              ))}
            </select>
          </label>
          <label>
            Con versión
            <select value={b?.versionNumber} onChange={(e) => setRight(Number(e.target.value))}>
              {versions.map((v) => (
                <option key={v.versionNumber} value={v.versionNumber}>
                  {v.versionNumber}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="version-comparison">
        {[a, ...(b && b !== a ? [b] : [])]
          .filter((v): v is S2Version => !!v)
          .map((v) => (
            <article key={v.versionNumber}>
              <h3>Versión {v.versionNumber}</h3>
              <p>
                {money(v.amountCents)} · Plazo: {date(v.dueAt)}
              </p>
              <p className="preserve-lines">{v.conditions}</p>
              {v.tutoringTerms && (
                <p>
                  Horario académico (Lima): {limaDate(v.tutoringTerms.startAt)} —{' '}
                  {limaDate(v.tutoringTerms.endAt)} · {v.tutoringTerms.durationMinutes} minutos ·{' '}
                  {v.tutoringTerms.modality === 'ONLINE' ? 'En línea' : 'Presencial'}
                  {v.tutoringTerms.accessNotBefore
                    ? ' · Acceso no antes de ' + limaDate(v.tutoringTerms.accessNotBefore)
                    : ''}
                </p>
              )}
              <p>Creada: {date(v.createdAt)}</p>
              <ul>
                <li>
                  Comprador:{' '}
                  {v.acceptances.some((x) => x.userId === buyerId) ? 'Aceptó' : 'Sin aceptar'}
                </li>
                <li>
                  Vendedor:{' '}
                  {v.acceptances.some((x) => x.userId === sellerId) ? 'Aceptó' : 'Sin aceptar'}
                </li>
              </ul>
              {v.acceptances.map((x) => (
                <p key={x.userId}>
                  {x.userId === buyerId ? 'Comprador' : 'Vendedor'} aceptó el {date(x.acceptedAt)}
                </p>
              ))}
            </article>
          ))}
      </div>
      <details>
        <summary>Todas las versiones ({versions.length})</summary>
        {versions.map((v) => (
          <article key={v.versionNumber}>
            <h3>
              Versión {v.versionNumber} · {money(v.amountCents)}
            </h3>
            <p className="preserve-lines">{v.conditions}</p>
            <p>
              Plazo: {date(v.dueAt)} · {v.acceptances.length}/2 aceptaciones
            </p>
          </article>
        ))}
      </details>
    </section>
  );
}
