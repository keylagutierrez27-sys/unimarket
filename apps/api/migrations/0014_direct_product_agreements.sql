-- Preserve buyer consent to the exact fixed terms shown at request time.
ALTER TABLE agreements_requests ADD COLUMN product_amount_cents INTEGER;
ALTER TABLE agreements_requests ADD COLUMN product_conditions TEXT;
ALTER TABLE agreements_requests ADD COLUMN product_due_at INTEGER;
CREATE TRIGGER product_request_terms_immutable
BEFORE UPDATE OF product_amount_cents,product_conditions,product_due_at ON agreements_requests
WHEN NEW.product_amount_cents IS NOT OLD.product_amount_cents
 OR NEW.product_conditions IS NOT OLD.product_conditions OR NEW.product_due_at IS NOT OLD.product_due_at
BEGIN SELECT RAISE(ABORT,'PRODUCT_TERMS_IMMUTABLE'); END;
CREATE TRIGGER product_request_price BEFORE INSERT ON agreements_requests
WHEN NEW.product_amount_cents IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM catalog_listings l WHERE l.id=NEW.listing_id AND l.type='PRODUCT'
 AND l.price_kind='FIXED' AND l.price_cents=NEW.product_amount_cents
 AND length(trim(NEW.product_conditions))>=10 AND NEW.product_due_at>NEW.created_at)
BEGIN SELECT RAISE(ABORT,'PRODUCT_PRICE_CONFLICT'); END;
CREATE TRIGGER product_no_negotiation BEFORE INSERT ON agreements_versions
WHEN NEW.version>1 AND EXISTS(SELECT 1 FROM agreements_agreements a
 JOIN catalog_listings l ON l.id=a.listing_id WHERE a.id=NEW.agreement_id AND l.type='PRODUCT')
BEGIN SELECT RAISE(ABORT,'PRODUCT_VERSION_BLOCKED'); END;
CREATE TRIGGER product_initial_terms BEFORE INSERT ON agreements_versions
WHEN NEW.version=1 AND EXISTS(SELECT 1 FROM agreements_agreements a
 JOIN agreements_requests r ON r.id=a.request_id WHERE a.id=NEW.agreement_id AND r.product_amount_cents IS NOT NULL
 AND (NEW.amount_cents<>r.product_amount_cents OR NEW.conditions<>r.product_conditions OR NEW.due_at<>r.product_due_at))
BEGIN SELECT RAISE(ABORT,'PRODUCT_TERMS_CONFLICT'); END;
CREATE TRIGGER product_paid_before_delivery BEFORE UPDATE OF fulfilled_at ON agreements_deliveries
WHEN NEW.fulfilled_at IS NOT NULL AND OLD.fulfilled_at IS NULL AND EXISTS(
 SELECT 1 FROM agreements_agreements a JOIN catalog_listings l ON l.id=a.listing_id
 JOIN payments_records p ON p.agreement_id=a.id WHERE a.id=NEW.agreement_id AND l.type='PRODUCT' AND p.status<>'RECEIVED')
BEGIN SELECT RAISE(ABORT,'PRODUCT_PAYMENT_REQUIRED'); END;
