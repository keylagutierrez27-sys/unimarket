-- Recheck eligibility within the same transaction that creates an offer.
CREATE TRIGGER catalog_create_eligible BEFORE INSERT ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a WHERE a.id=NEW.owner_id AND a.enabled=1 AND a.verified_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'LISTING_ACCOUNT_INVALID'); END;
