import type { ListingReader } from '../application/listing-reader';
import { sql, type Database } from '../../../platform/d1';
export class D1ListingReader implements ListingReader {
  constructor(private db: Database) {}
  available(id: string) {
    return sql(
      this.db,
      "SELECT l.id,l.owner_id ownerId,l.title,l.type,l.price_cents priceCents FROM catalog_listings l JOIN catalog_categories c ON c.id=l.category_id JOIN users_accounts a ON a.id=l.owner_id WHERE l.id=? AND l.status='AVAILABLE' AND l.restricted=0 AND c.active=1 AND a.enabled=1 AND a.verified_at IS NOT NULL",
      id,
    ).first<{
      id: string;
      ownerId: string;
      title: string;
      type: 'PRODUCT' | 'SERVICE';
      priceCents: number | null;
    }>();
  }
}
