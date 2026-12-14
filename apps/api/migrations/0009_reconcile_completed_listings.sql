-- Reconcile listings left available by completed agreements before 0008/application update.
-- Only verified money + seller fulfillment + buyer receipt qualify; no agreement/payment is changed.
CREATE TABLE _0009_completed_listing_candidates AS
SELECT l.id AS listing_id,a.id AS agreement_id,l.version AS old_version,
  COALESCE((SELECT e.actor_id FROM administration_audit_entries e
    WHERE e.action='COMPLETE' AND e.entity_id=a.id AND e.actor_id IS NOT NULL
    ORDER BY e.created_at DESC,e.id DESC LIMIT 1),d.received_by) AS source_actor_id,
  CAST(strftime('%s','now') AS INTEGER) AS reconciled_at
FROM catalog_listings l
JOIN agreements_agreements a ON a.listing_id=l.id
JOIN agreements_deliveries d ON d.agreement_id=a.id
JOIN payments_records p ON p.agreement_id=a.id
WHERE l.status<>'SOLD' AND a.status='COMPLETED' AND p.status='RECEIVED'
  AND d.fulfilled_by=a.seller_id AND d.received_by=a.buyer_id AND d.received_at IS NOT NULL
  AND a.id=(SELECT a2.id FROM agreements_agreements a2
    JOIN agreements_deliveries d2 ON d2.agreement_id=a2.id
    JOIN payments_records p2 ON p2.agreement_id=a2.id
    WHERE a2.listing_id=l.id AND a2.status='COMPLETED' AND p2.status='RECEIVED'
      AND d2.fulfilled_by=a2.seller_id AND d2.received_by=a2.buyer_id AND d2.received_at IS NOT NULL
    ORDER BY a2.updated_at DESC,a2.id DESC LIMIT 1);

-- source_actor_id references the recorded historical completion/receipt, not a new human action.
INSERT INTO catalog_listing_history(listing_id,version,actor_id,snapshot_json,created_at)
SELECT l.id,l.version+1,x.source_actor_id,
  json_object('content',json_object('type',l.type,'title',l.title,'description',l.description,
    'categoryId',l.category_id,'pricingMode',l.price_kind,'priceCents',l.price_cents,
    'condition',l.condition,'serviceKind',l.service_kind,'modality',l.modality,
    'imageIds',json((SELECT json_group_array(media_id) FROM
      (SELECT media_id FROM catalog_listing_images WHERE listing_id=l.id ORDER BY position)))),
    'status','SOLD','completedAgreementId',x.agreement_id,'origin','MIGRATION_0009'),x.reconciled_at
FROM catalog_listings l JOIN _0009_completed_listing_candidates x ON x.listing_id=l.id;

-- Null actor explicitly identifies this reconciliation as a system migration.
INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,metadata_json,created_at)
SELECT lower(hex(randomblob(4)))||'-'||lower(hex(randomblob(2)))||'-4'||substr(lower(hex(randomblob(2))),2)||'-8'||substr(lower(hex(randomblob(2))),2)||'-'||lower(hex(randomblob(6))),
  NULL,'COMPLETE_LISTING','LISTING',listing_id,
  json_object('origin','MIGRATION_0009','completedAgreementId',agreement_id,'sourceActorId',source_actor_id),reconciled_at
FROM _0009_completed_listing_candidates;

-- The existing cache trigger advances catalog_cache_state atomically for each listing changed.
UPDATE catalog_listings SET status='SOLD',version=version+1,
  updated_at=MAX(updated_at,(SELECT reconciled_at FROM _0009_completed_listing_candidates x WHERE x.listing_id=catalog_listings.id))
WHERE id IN (SELECT listing_id FROM _0009_completed_listing_candidates);
DROP TABLE _0009_completed_listing_candidates;
