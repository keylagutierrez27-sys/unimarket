import type { ReviewEligibilityReader } from '../application/review-eligibility';
import { sql, type Database } from '../../../platform/d1';
export class D1ReviewEligibility implements ReviewEligibilityReader {
  constructor(private db: Database) {}
  async canReview(agreementId: string, authorId: string) {
    return !!(await sql(
      this.db,
      "SELECT a.id FROM agreements_agreements a WHERE a.id=? AND a.status='COMPLETED' AND ? IN(a.buyer_id,a.seller_id) AND NOT EXISTS(SELECT 1 FROM trust_reviews r WHERE r.agreement_id=a.id AND r.author_id=?)",
      agreementId,
      authorId,
      authorId,
    ).first());
  }
}
