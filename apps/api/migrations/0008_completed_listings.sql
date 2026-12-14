-- Allow automatic SOLD status for both product and service listings after completion.
-- Rebuild preserves every column, key, index and trigger; no historical migration is edited.
-- References to catalog_listings have NO ACTION deletes (no cascading child deletion).
PRAGMA defer_foreign_keys=ON;
DROP TRIGGER "administration_mutation_guard";
DROP TRIGGER "agreements_seller_insert";
DROP TRIGGER "cache_catalog_listings_delete";
DROP TRIGGER "cache_catalog_listings_insert";
DROP TRIGGER "cache_catalog_listings_update";
DROP TRIGGER "catalog_category_type_insert";
DROP TRIGGER "catalog_category_type_update";
DROP TRIGGER "catalog_create_eligible";
DROP TRIGGER "catalog_image_owner_insert";
DROP TRIGGER "catalog_image_owner_update";
DROP TRIGGER "catalog_owner_type_immutable";
DROP TRIGGER "catalog_product_images_insert";
DROP TRIGGER "catalog_product_images_update";
DROP TRIGGER "catalog_product_last_image";
DROP TRIGGER "slice2_request_guard";
DROP TRIGGER "slice3_cas_guard";
DROP TRIGGER "slice3_lock_owner_guard";
DROP TRIGGER "tutoring_offer_identity";

CREATE TABLE catalog_listings_0008 (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users_accounts(id),
  type TEXT NOT NULL CHECK (type IN ('PRODUCT','SERVICE')),
  category_id TEXT NOT NULL REFERENCES catalog_categories(id),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 5 AND 120),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 10 AND 5000),
  search_text TEXT NOT NULL,
  price_kind TEXT NOT NULL CHECK (price_kind IN ('FIXED','QUOTE')),
  price_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'PEN' CHECK (currency='PEN'),
  condition TEXT CHECK (condition IN ('LIKE_NEW','GOOD','FAIR')),
  service_kind TEXT CHECK (service_kind IN ('TUTORING','PROGRAMMING','DESIGN','PRINTING')),
  modality TEXT CHECK (modality IN ('IN_PERSON','ONLINE','BOTH')),
  status TEXT NOT NULL DEFAULT 'PAUSED' CHECK (status IN ('AVAILABLE','PAUSED','SOLD','UNAVAILABLE')),
  restricted INTEGER NOT NULL DEFAULT 0 CHECK (restricted IN (0,1)),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version>=1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((price_kind='FIXED' AND price_cents IS NOT NULL AND typeof(price_cents)='integer' AND price_cents>0 AND price_cents<=100000000)
    OR (price_kind='QUOTE' AND price_cents IS NULL)),
  CHECK ((type='PRODUCT' AND price_kind='FIXED' AND condition IS NOT NULL
    AND service_kind IS NULL AND modality IS NULL)
    OR (type='SERVICE' AND condition IS NULL AND service_kind IS NOT NULL AND modality IS NOT NULL)),
  UNIQUE(id,owner_id)
);
INSERT INTO catalog_listings_0008(id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,currency,condition,service_kind,modality,status,restricted,version,created_at,updated_at) SELECT id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,currency,condition,service_kind,modality,status,restricted,version,created_at,updated_at FROM catalog_listings;
DROP TABLE catalog_listings;
ALTER TABLE catalog_listings_0008 RENAME TO catalog_listings;

CREATE INDEX catalog_filters_idx ON catalog_listings(type,category_id,status,restricted,price_cents);
CREATE INDEX catalog_modality_idx ON catalog_listings(modality,status,restricted);
CREATE INDEX catalog_owner_idx ON catalog_listings(owner_id,status,updated_at DESC,id);
CREATE INDEX catalog_public_idx ON catalog_listings(status,restricted,created_at DESC,id DESC);

CREATE TRIGGER administration_mutation_guard BEFORE INSERT ON administration_mutation_guards
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a WHERE a.id=NEW.actor_id AND a.enabled=1 AND a.verified_at IS NOT NULL)
 OR (NEW.entity_type='PROFILE' AND NOT EXISTS(SELECT 1 FROM users_profiles p
  WHERE p.user_id=NEW.entity_id AND p.user_id=NEW.actor_id AND p.version=NEW.expected_version))
 OR (NEW.entity_type='LISTING' AND NOT EXISTS(SELECT 1 FROM catalog_listings l
  WHERE l.id=NEW.entity_id AND l.owner_id=NEW.actor_id AND l.version=NEW.expected_version AND l.restricted=0))
BEGIN SELECT RAISE(ABORT,'MUTATION_CONFLICT'); END;

CREATE TRIGGER agreements_seller_insert BEFORE INSERT ON agreements_requests
WHEN NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=NEW.listing_id AND l.owner_id=NEW.seller_id)
BEGIN SELECT RAISE(ABORT,'REQUEST_SELLER_INVALID'); END;

CREATE TRIGGER cache_catalog_listings_delete AFTER DELETE ON catalog_listings BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;

CREATE TRIGGER cache_catalog_listings_insert AFTER INSERT ON catalog_listings BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;

CREATE TRIGGER cache_catalog_listings_update AFTER UPDATE ON catalog_listings BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;

CREATE TRIGGER catalog_category_type_insert BEFORE INSERT ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM catalog_categories c WHERE c.id=NEW.category_id AND c.listing_type=NEW.type AND c.active=1)
BEGIN SELECT RAISE(ABORT,'CATEGORY_INVALID'); END;

CREATE TRIGGER catalog_category_type_update BEFORE UPDATE OF category_id,type ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM catalog_categories c WHERE c.id=NEW.category_id AND c.listing_type=NEW.type AND c.active=1)
BEGIN SELECT RAISE(ABORT,'CATEGORY_INVALID'); END;

CREATE TRIGGER catalog_create_eligible BEFORE INSERT ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a WHERE a.id=NEW.owner_id AND a.enabled=1 AND a.verified_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'LISTING_ACCOUNT_INVALID'); END;

CREATE TRIGGER catalog_image_owner_insert BEFORE INSERT ON catalog_listing_images
WHEN NOT EXISTS(SELECT 1 FROM media_objects m JOIN catalog_listings l ON l.id=NEW.listing_id
  WHERE m.id=NEW.media_id AND m.owner_id=l.owner_id AND m.context='LISTING' AND m.state='CLAIMED'
  AND m.claimed_entity_id=NEW.listing_id)
BEGIN SELECT RAISE(ABORT,'IMAGE_CONTEXT_INVALID'); END;

CREATE TRIGGER catalog_image_owner_update BEFORE UPDATE ON catalog_listing_images
WHEN NOT EXISTS(SELECT 1 FROM media_objects m JOIN catalog_listings l ON l.id=NEW.listing_id
  WHERE m.id=NEW.media_id AND m.owner_id=l.owner_id AND m.context='LISTING' AND m.state='CLAIMED'
  AND m.claimed_entity_id=NEW.listing_id)
BEGIN SELECT RAISE(ABORT,'IMAGE_CONTEXT_INVALID'); END;

CREATE TRIGGER catalog_owner_type_immutable BEFORE UPDATE OF owner_id,type ON catalog_listings
WHEN NEW.owner_id<>OLD.owner_id OR NEW.type<>OLD.type
BEGIN SELECT RAISE(ABORT,'LISTING_IDENTITY_IMMUTABLE'); END;

CREATE TRIGGER catalog_product_images_insert BEFORE INSERT ON catalog_listings
WHEN NEW.type='PRODUCT' AND NEW.status='AVAILABLE'
BEGIN SELECT RAISE(ABORT,'PRODUCT_IMAGES_REQUIRED'); END;

CREATE TRIGGER catalog_product_images_update BEFORE UPDATE OF status ON catalog_listings
WHEN NEW.type='PRODUCT' AND NEW.status='AVAILABLE' AND NOT EXISTS(
 SELECT 1 FROM catalog_listing_images i WHERE i.listing_id=NEW.id)
BEGIN SELECT RAISE(ABORT,'PRODUCT_IMAGES_REQUIRED'); END;

CREATE TRIGGER catalog_product_last_image BEFORE DELETE ON catalog_listing_images
WHEN EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=OLD.listing_id AND l.type='PRODUCT'
 AND l.status='AVAILABLE') AND (SELECT count(*) FROM catalog_listing_images i WHERE i.listing_id=OLD.listing_id)<=1
BEGIN SELECT RAISE(ABORT,'PRODUCT_IMAGES_REQUIRED'); END;

CREATE TRIGGER slice2_request_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action='CREATE_REQUEST' AND NOT EXISTS(SELECT 1 FROM catalog_listings l JOIN catalog_categories c ON c.id=l.category_id JOIN users_accounts u ON u.id=l.owner_id
 WHERE l.id=json_extract(NEW.data_json,'$.listingId') AND l.owner_id=json_extract(NEW.data_json,'$.sellerId') AND l.owner_id<>NEW.actor_id AND l.status='AVAILABLE' AND l.restricted=0 AND c.active=1 AND u.enabled=1 AND u.verified_at IS NOT NULL))
 OR (NEW.action IN('DECIDE_REQUEST','CREATE_AGREEMENT') AND NOT EXISTS(SELECT 1 FROM agreements_requests r JOIN catalog_listings l ON l.id=r.listing_id JOIN catalog_categories c ON c.id=l.category_id JOIN users_accounts u ON u.id=r.seller_id WHERE r.id=NEW.request_id
 AND ((NEW.action='DECIDE_REQUEST' AND r.status='PENDING' AND r.seller_id=NEW.actor_id) OR (NEW.action='CREATE_AGREEMENT' AND r.status='CONTINUE' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.request_id=r.id)))
 AND (json_extract(NEW.data_json,'$.decision')='REJECT' OR (l.status='AVAILABLE' AND l.restricted=0 AND c.active=1 AND u.enabled=1 AND u.verified_at IS NOT NULL))))
BEGIN SELECT RAISE(ABORT,'REQUEST_STATE_INVALID'); END;

CREATE TRIGGER slice3_cas_guard BEFORE INSERT ON administration_idempotency_keys WHEN NEW.operation LIKE 'S3.%' AND EXISTS(SELECT 1 FROM json_each(NEW.guard_json,'$.locks') j WHERE NOT ((json_extract(j.value,'$.kind')='offer' AND COALESCE((SELECT lock_version FROM tutoring_offers WHERE listing_id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='availability' AND COALESCE((SELECT lock_version FROM tutoring_availability WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='reservation' AND COALESCE((SELECT version FROM tutoring_reservations WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='reschedule' AND COALESCE((SELECT lock_version FROM tutoring_reschedules WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='incident' AND COALESCE((SELECT lock_version FROM trust_incidents WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='category' AND COALESCE((SELECT lock_version FROM catalog_categories WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='listing' AND COALESCE((SELECT version FROM catalog_listings WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='account' AND COALESCE((SELECT auth_version FROM users_accounts WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='agreement' AND COALESCE((SELECT lock_version FROM agreements_agreements WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='sessionAccess' AND COALESCE((SELECT lock_version FROM tutoring_session_access WHERE reservation_id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')))) BEGIN SELECT RAISE(ABORT,'S3_VERSION_CONFLICT'); END;

CREATE TRIGGER slice3_lock_owner_guard BEFORE INSERT ON administration_idempotency_keys
WHEN NEW.operation LIKE 'S3.%' AND (
 (NEW.operation IN ('S3.updateAvailability','S3.deactivateAvailability') AND EXISTS(SELECT 1 FROM json_each(NEW.guard_json,'$.locks') j JOIN tutoring_availability av ON av.id=json_extract(j.value,'$.id') WHERE json_extract(j.value,'$.kind')='availability' AND av.tutor_id<>NEW.actor_id))
 OR (NEW.operation='S3.upsertTutoringOffer' AND NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=json_extract(NEW.guard_json,'$.resourceId') AND l.owner_id=NEW.actor_id AND l.restricted=0 AND l.status='AVAILABLE' AND l.service_kind='TUTORING'))
 OR (NEW.operation='S3.resolveIncident' AND NOT EXISTS(SELECT 1 FROM trust_incident_access x WHERE x.incident_id=json_extract(NEW.guard_json,'$.resourceId') AND x.user_id=NEW.actor_id AND x.revoked_at IS NULL AND length(trim(x.justification))>0))
) BEGIN SELECT RAISE(ABORT,'S3_AUTHORIZATION_CONFLICT'); END;

CREATE TRIGGER tutoring_offer_identity BEFORE INSERT ON tutoring_offers
WHEN NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=NEW.listing_id AND l.type='SERVICE'
 AND l.service_kind='TUTORING' AND l.owner_id=NEW.tutor_id)
BEGIN SELECT RAISE(ABORT,'TUTORING_OFFER_INVALID'); END;

PRAGMA defer_foreign_keys=OFF;
