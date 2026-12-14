import type { OperationCommand } from '../../../platform/application/operation-ports';
import { sql, type Database } from '../../../platform/d1';

/** Catalog-owned writes participate in the same D1 batch as the guarded agreement completion. */
export class D1CompletedListingMutations {
  constructor(
    private db: Database,
    private id: () => string,
  ) {}
  async build(c: OperationCommand) {
    if (c.action !== 'COMPLETE') return [];
    const listingId = String(c.data.listingId);
    return [
      sql(
        this.db,
        `INSERT INTO catalog_listing_history(listing_id,version,actor_id,snapshot_json,created_at)
        SELECT l.id,l.version+1,?,json_object('content',json_object(
          'type',l.type,'title',l.title,'description',l.description,'categoryId',l.category_id,
          'pricingMode',l.price_kind,'priceCents',l.price_cents,'condition',l.condition,
          'serviceKind',l.service_kind,'modality',l.modality,
          'imageIds',json((SELECT json_group_array(media_id) FROM (SELECT media_id FROM catalog_listing_images WHERE listing_id=l.id ORDER BY position)))
        ),'status','SOLD','completedAgreementId',?),?
        FROM catalog_listings l WHERE l.id=? AND l.status<>'SOLD'`,
        c.actor.id,
        c.agreementId!,
        c.now,
        listingId,
      ),
      sql(
        this.db,
        `INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,created_at)
        SELECT ?,?,'COMPLETE_LISTING','LISTING',id,? FROM catalog_listings WHERE id=? AND status<>'SOLD'`,
        this.id(),
        c.actor.id,
        c.now,
        listingId,
      ),
      // Existing cache_catalog_listings_update advances catalog_cache_state in this transaction.
      sql(
        this.db,
        "UPDATE catalog_listings SET status='SOLD',version=version+1,updated_at=? WHERE id=? AND status<>'SOLD'",
        c.now,
        listingId,
      ),
    ];
  }
}
