import type { ReputationReader } from '../application/reputation-reader';
import { sql, type Database } from '../../../platform/d1';
export class D1ReputationReader implements ReputationReader {
  constructor(private db: Database) {}
  async summaries(ids: string[]) {
    const result = new Map<string, { average: number | null; count: number }>();
    if (!ids.length) return result;
    const rows = await sql(
      this.db,
      `SELECT * FROM trust_reputation_summary WHERE user_id IN (${ids.map(() => '?').join(',')})`,
      ...ids,
    ).all<{ user_id: string; average_rating: number; review_count: number }>();
    for (const r of rows.results)
      result.set(r.user_id, { average: r.average_rating, count: r.review_count });
    return result;
  }
}
