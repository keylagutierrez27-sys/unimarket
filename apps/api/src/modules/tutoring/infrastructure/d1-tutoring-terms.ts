import type { TutoringTermsPort, TutoringSelection } from '../application/public-contracts';
import { sql, type Database } from '../../../platform/d1';
import { AppError } from '../../../platform/application/errors';
import type { Row } from '../../../platform/application/slice3-operation-ports';
export class D1TutoringTerms implements TutoringTermsPort {
  constructor(
    private db: Database,
    private now: () => number,
  ) {}
  async validate(listingId: string, input: unknown) {
    const i = input as TutoringSelection,
      start = Math.floor(Date.parse(i.startAt) / 1000),
      end = Math.floor(Date.parse(i.endAt) / 1000);
    const r = await sql(
      this.db,
      `SELECT o.*,a.starts_at,a.ends_at,a.active,l.modality FROM tutoring_offers o JOIN catalog_listings l ON l.id=o.listing_id JOIN tutoring_availability a ON a.tutor_id=o.tutor_id WHERE o.listing_id=? AND a.id=?`,
      listingId,
      i.availabilityId,
    ).first<Row>();
    if (
      !r ||
      !r.school_id ||
      !r.allowed_modalities_json ||
      r.active !== 1 ||
      start <= this.now() ||
      end - start !== Number(r.duration_minutes) * 60 ||
      start < Number(r.starts_at) ||
      end > Number(r.ends_at) ||
      !(JSON.parse(String(r.allowed_modalities_json)) as string[]).includes(i.modality)
    )
      throw new AppError(
        409,
        'TUTORING_SELECTION_INVALID',
        'Seleccione un horario y modalidad vigentes',
      );
    return {
      ...i,
      startsAt: start,
      endsAt: end,
      durationMinutes: Number(r.duration_minutes),
      accessNotBefore: i.accessNotBefore ? Math.floor(Date.parse(i.accessNotBefore) / 1000) : null,
    };
  }
}
