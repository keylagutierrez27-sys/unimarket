-- UniMarket design contract. Destination during implementation:
-- apps/api/migrations/0001_initial.sql. No app migration is applied by speckit-plan.
-- Times: Unix seconds UTC. IDs: UUID strings allocated by the application.
-- D1 enables foreign keys. Run the statements through Wrangler migrations, not BEGIN.
PRAGMA foreign_keys = ON;

-- Shared infrastructure metadata; each module owns its context-specific link.
CREATE TABLE users_faculties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE users_schools (
  id TEXT PRIMARY KEY,
  faculty_id TEXT NOT NULL REFERENCES users_faculties(id),
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (faculty_id,name)
);
CREATE INDEX users_schools_faculty_idx ON users_schools(faculty_id,active);
CREATE TABLE users_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (email=lower(trim(email))),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algorithm TEXT NOT NULL DEFAULT 'PBKDF2-SHA256' CHECK (password_algorithm='PBKDF2-SHA256'),
  password_iterations INTEGER NOT NULL CHECK (password_iterations>0),
  password_pepper_version TEXT NOT NULL DEFAULT 'v1',
  role TEXT NOT NULL DEFAULT 'STUDENT' CHECK (role IN ('STUDENT','ADMIN')),
  verified_at INTEGER,
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  auth_version INTEGER NOT NULL DEFAULT 1 CHECK (auth_version>=1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX users_accounts_state_idx ON users_accounts(enabled,verified_at);
CREATE TABLE media_objects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users_accounts(id),
  object_key TEXT NOT NULL UNIQUE,
  context TEXT NOT NULL CHECK (context IN ('PROFILE','LISTING','PAYMENT','INCIDENT')),
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes>0),
  sha256 TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'STAGED' CHECK (state IN ('STAGED','CLAIMED','ABANDONED')),
  claimed_entity_id TEXT,
  claimed_at INTEGER,
  abandoned_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK ((state='STAGED' AND claimed_entity_id IS NULL AND claimed_at IS NULL AND abandoned_at IS NULL)
    OR (state='CLAIMED' AND claimed_entity_id IS NOT NULL AND claimed_at IS NOT NULL AND abandoned_at IS NULL)
    OR (state='ABANDONED' AND claimed_entity_id IS NULL AND claimed_at IS NULL AND abandoned_at IS NOT NULL)),
  CHECK (context NOT IN ('PROFILE','LISTING') OR
    (content_type IN ('image/jpeg','image/png','image/webp') AND size_bytes<=5000000)),
  UNIQUE(id,owner_id)
);
CREATE INDEX media_owner_context_idx ON media_objects(owner_id,context,state);
CREATE TABLE users_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users_accounts(id),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 2 AND 80),
  school_id TEXT REFERENCES users_schools(id),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description)<=1000),
  photo_id TEXT UNIQUE REFERENCES media_objects(id),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version>=1),
  updated_at INTEGER NOT NULL
);
CREATE INDEX users_profiles_school_idx ON users_profiles(school_id);
CREATE TABLE users_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  auth_version INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  mfa_verified_at INTEGER,
  CHECK (expires_at>created_at AND expires_at<=created_at+86400)
);
CREATE INDEX users_sessions_user_idx ON users_sessions(user_id,revoked_at,expires_at);
CREATE TABLE users_auth_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  purpose TEXT NOT NULL CHECK (purpose IN ('VERIFY_EMAIL','RESET_PASSWORD')),
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  invalidated_at INTEGER,
  CHECK (expires_at=created_at+86400)
);
CREATE UNIQUE INDEX users_auth_tokens_active_idx ON users_auth_tokens(user_id,purpose)
  WHERE consumed_at IS NULL AND invalidated_at IS NULL;
CREATE INDEX users_auth_tokens_expiry_idx ON users_auth_tokens(expires_at);
CREATE TABLE users_mfa_credentials (
  user_id TEXT PRIMARY KEY REFERENCES users_accounts(id),
  encrypted_secret TEXT NOT NULL,
  key_version TEXT NOT NULL,
  enabled_at INTEGER NOT NULL,
  last_accepted_step INTEGER
);
CREATE TABLE users_mfa_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  challenge_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK (expires_at>created_at),
  consumed_at INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0)
);
CREATE INDEX users_mfa_challenges_user_idx ON users_mfa_challenges(user_id,expires_at);
CREATE TABLE users_rate_limits (
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1 CHECK (count>0),
  expires_at INTEGER NOT NULL,
  PRIMARY KEY(scope,key_hash,window_start)
);

-- M02 catalog. Search text is application-normalized NFD, marks removed, lowercase.
CREATE TABLE catalog_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('PRODUCT','SERVICE')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE TABLE catalog_listings (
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
  CHECK (status<>'SOLD' OR type='PRODUCT'),
  UNIQUE(id,owner_id)
);
CREATE INDEX catalog_public_idx ON catalog_listings(status,restricted,created_at DESC,id DESC);
CREATE INDEX catalog_owner_idx ON catalog_listings(owner_id,status,updated_at DESC,id);
CREATE INDEX catalog_filters_idx ON catalog_listings(type,category_id,status,restricted,price_cents);
CREATE INDEX catalog_modality_idx ON catalog_listings(modality,status,restricted);
CREATE TABLE catalog_listing_images (
  listing_id TEXT NOT NULL REFERENCES catalog_listings(id),
  media_id TEXT NOT NULL UNIQUE REFERENCES media_objects(id),
  position INTEGER NOT NULL CHECK (position BETWEEN 1 AND 4),
  PRIMARY KEY(listing_id,position)
);
CREATE TABLE catalog_listing_history (
  listing_id TEXT NOT NULL REFERENCES catalog_listings(id),
  version INTEGER NOT NULL CHECK (version>=1),
  actor_id TEXT NOT NULL REFERENCES users_accounts(id),
  snapshot_json TEXT NOT NULL CHECK (json_valid(snapshot_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(listing_id,version)
);
CREATE TRIGGER catalog_owner_type_immutable BEFORE UPDATE OF owner_id,type ON catalog_listings
WHEN NEW.owner_id<>OLD.owner_id OR NEW.type<>OLD.type
BEGIN SELECT RAISE(ABORT,'LISTING_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER catalog_category_type_insert BEFORE INSERT ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM catalog_categories c WHERE c.id=NEW.category_id AND c.listing_type=NEW.type AND c.active=1)
BEGIN SELECT RAISE(ABORT,'CATEGORY_INVALID'); END;
CREATE TRIGGER catalog_category_type_update BEFORE UPDATE OF category_id,type ON catalog_listings
WHEN NOT EXISTS(SELECT 1 FROM catalog_categories c WHERE c.id=NEW.category_id AND c.listing_type=NEW.type AND c.active=1)
BEGIN SELECT RAISE(ABORT,'CATEGORY_INVALID'); END;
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
CREATE TRIGGER users_profile_photo_insert BEFORE INSERT ON users_profiles
WHEN NEW.photo_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM media_objects m
  WHERE m.id=NEW.photo_id AND m.owner_id=NEW.user_id AND m.context='PROFILE' AND m.state='CLAIMED'
  AND m.claimed_entity_id=NEW.user_id)
BEGIN SELECT RAISE(ABORT,'PHOTO_CONTEXT_INVALID'); END;
CREATE TRIGGER users_profile_photo_update BEFORE UPDATE OF photo_id ON users_profiles
WHEN NEW.photo_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM media_objects m
  WHERE m.id=NEW.photo_id AND m.owner_id=NEW.user_id AND m.context='PROFILE' AND m.state='CLAIMED'
  AND m.claimed_entity_id=NEW.user_id)
BEGIN SELECT RAISE(ABORT,'PHOTO_CONTEXT_INVALID'); END;

-- M04 agreements. These tables do not expose routes in Slice 1.
CREATE TABLE agreements_requests (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES catalog_listings(id),
  buyer_id TEXT NOT NULL REFERENCES users_accounts(id),
  seller_id TEXT NOT NULL REFERENCES users_accounts(id),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','CONTINUE','REJECTED')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  CHECK (buyer_id<>seller_id)
);
CREATE INDEX agreements_requests_participants_idx ON agreements_requests(buyer_id,seller_id,status);
CREATE TABLE agreements_agreements (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES agreements_requests(id),
  listing_id TEXT NOT NULL REFERENCES catalog_listings(id),
  buyer_id TEXT NOT NULL REFERENCES users_accounts(id),
  seller_id TEXT NOT NULL REFERENCES users_accounts(id),
  status TEXT NOT NULL DEFAULT 'PENDING_ACCEPTANCE' CHECK (status IN ('PENDING_ACCEPTANCE','ACCEPTED','CANCELLED','COMPLETED')),
  current_version INTEGER NOT NULL DEFAULT 1 CHECK (current_version>=1),
  lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK (buyer_id<>seller_id),
  FOREIGN KEY(id,current_version) REFERENCES agreements_versions(agreement_id,version) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX agreements_buyer_idx ON agreements_agreements(buyer_id,status,created_at DESC);
CREATE INDEX agreements_seller_idx ON agreements_agreements(seller_id,status,created_at DESC);
CREATE TABLE agreements_versions (
  agreement_id TEXT NOT NULL REFERENCES agreements_agreements(id),
  version INTEGER NOT NULL CHECK (version>=1),
  amount_cents INTEGER NOT NULL CHECK (amount_cents>0),
  currency TEXT NOT NULL DEFAULT 'PEN' CHECK (currency='PEN'),
  conditions TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  created_by TEXT NOT NULL REFERENCES users_accounts(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(agreement_id,version)
);
CREATE TABLE agreements_acceptances (
  agreement_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  accepted_at INTEGER NOT NULL,
  PRIMARY KEY(agreement_id,version,user_id),
  FOREIGN KEY(agreement_id,version) REFERENCES agreements_versions(agreement_id,version)
);
CREATE TABLE agreements_deliveries (
  agreement_id TEXT PRIMARY KEY REFERENCES agreements_agreements(id),
  fulfilled_by TEXT REFERENCES users_accounts(id),
  fulfilled_at INTEGER,
  received_by TEXT REFERENCES users_accounts(id),
  received_at INTEGER,
  CHECK ((fulfilled_at IS NULL AND fulfilled_by IS NULL) OR (fulfilled_at IS NOT NULL AND fulfilled_by IS NOT NULL)),
  CHECK ((received_at IS NULL AND received_by IS NULL) OR (received_at IS NOT NULL AND received_by IS NOT NULL AND fulfilled_at IS NOT NULL))
);
CREATE TABLE agreements_cancellations (
  id TEXT PRIMARY KEY,
  agreement_id TEXT NOT NULL REFERENCES agreements_agreements(id),
  requested_by TEXT NOT NULL REFERENCES users_accounts(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('REQUESTED','ACCEPTED','REJECTED')),
  resolved_by TEXT REFERENCES users_accounts(id),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX agreements_cancellations_agreement_idx ON agreements_cancellations(agreement_id,created_at);
CREATE TRIGGER agreements_accept_current BEFORE INSERT ON agreements_acceptances
WHEN NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id
  AND a.current_version=NEW.version AND a.status IN ('PENDING_ACCEPTANCE','ACCEPTED')
  AND NEW.user_id IN (a.buyer_id,a.seller_id))
BEGIN SELECT RAISE(ABORT,'ACCEPTANCE_INVALID'); END;
CREATE TRIGGER agreements_versions_no_update BEFORE UPDATE ON agreements_versions
BEGIN SELECT RAISE(ABORT,'VERSION_IMMUTABLE'); END;
CREATE TRIGGER agreements_versions_no_delete BEFORE DELETE ON agreements_versions
BEGIN SELECT RAISE(ABORT,'VERSION_IMMUTABLE'); END;
CREATE TRIGGER agreements_acceptances_no_update BEFORE UPDATE ON agreements_acceptances
BEGIN SELECT RAISE(ABORT,'ACCEPTANCE_IMMUTABLE'); END;
CREATE TRIGGER agreements_acceptances_no_delete BEFORE DELETE ON agreements_acceptances
BEGIN SELECT RAISE(ABORT,'ACCEPTANCE_IMMUTABLE'); END;
CREATE TRIGGER agreements_accepted_gate BEFORE UPDATE OF status ON agreements_agreements
WHEN NEW.status IN ('ACCEPTED','COMPLETED') AND
  (SELECT count(*) FROM agreements_acceptances x WHERE x.agreement_id=NEW.id AND x.version=NEW.current_version
    AND x.user_id IN (NEW.buyer_id,NEW.seller_id))<>2
BEGIN SELECT RAISE(ABORT,'BOTH_ACCEPTANCES_REQUIRED'); END;

-- M05 payment records describe external money; never initiate money transfers.
CREATE TABLE payments_details (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users_accounts(id),
  method TEXT NOT NULL CHECK (method IN ('YAPE','PLIN','TRANSFER')),
  holder_name TEXT NOT NULL,
  destination_encrypted TEXT NOT NULL,
  key_version TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at INTEGER NOT NULL
);
CREATE INDEX payments_details_owner_idx ON payments_details(owner_id,active);
CREATE TABLE payments_records (
  id TEXT PRIMARY KEY,
  agreement_id TEXT NOT NULL UNIQUE REFERENCES agreements_agreements(id),
  receiver_id TEXT NOT NULL REFERENCES users_accounts(id),
  status TEXT NOT NULL DEFAULT 'UNREPORTED' CHECK (status IN ('UNREPORTED','REPORTED','OBSERVED','RECEIVED')),
  received_by TEXT REFERENCES users_accounts(id),
  received_at INTEGER,
  lock_version INTEGER NOT NULL DEFAULT 1 CHECK (lock_version>=1),
  created_at INTEGER NOT NULL,
  CHECK ((status='RECEIVED' AND received_by=receiver_id AND received_at IS NOT NULL)
    OR (status<>'RECEIVED' AND received_by IS NULL AND received_at IS NULL))
);
CREATE INDEX payments_records_receiver_idx ON payments_records(receiver_id,status);
CREATE TABLE payments_reports (
  payment_id TEXT NOT NULL REFERENCES payments_records(id),
  report_version INTEGER NOT NULL CHECK (report_version>=1),
  reporter_id TEXT NOT NULL REFERENCES users_accounts(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents>0),
  method TEXT NOT NULL CHECK (method IN ('YAPE','PLIN','TRANSFER')),
  paid_at INTEGER NOT NULL,
  reference TEXT,
  evidence_id TEXT NOT NULL REFERENCES media_objects(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(payment_id,report_version)
);
CREATE TABLE payments_events (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments_records(id),
  event_type TEXT NOT NULL CHECK (event_type IN ('REPORTED','OBSERVED','RECEIVED','CLARIFIED')),
  actor_id TEXT NOT NULL REFERENCES users_accounts(id),
  report_version INTEGER,
  reason TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(payment_id,report_version) REFERENCES payments_reports(payment_id,report_version)
);
CREATE INDEX payments_events_payment_idx ON payments_events(payment_id,created_at,id);
CREATE TABLE payments_refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments_records(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents>0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('REPORTED','CONFIRMED','DISPUTED')),
  evidence_id TEXT REFERENCES media_objects(id),
  reported_by TEXT NOT NULL REFERENCES users_accounts(id),
  confirmed_by TEXT REFERENCES users_accounts(id),
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER
);
CREATE INDEX payments_refunds_payment_idx ON payments_refunds(payment_id,created_at);
CREATE TRIGGER payments_receiver_insert BEFORE INSERT ON payments_records
WHEN NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id AND a.seller_id=NEW.receiver_id)
BEGIN SELECT RAISE(ABORT,'PAYMENT_RECEIVER_INVALID'); END;
CREATE TRIGGER payments_received_immutable BEFORE UPDATE ON payments_records
WHEN OLD.status='RECEIVED' AND (NEW.status<>'RECEIVED' OR NEW.received_by IS NOT OLD.received_by OR NEW.received_at IS NOT OLD.received_at)
BEGIN SELECT RAISE(ABORT,'PAYMENT_RECEIPT_IMMUTABLE'); END;
CREATE TRIGGER payments_reports_no_update BEFORE UPDATE ON payments_reports
BEGIN SELECT RAISE(ABORT,'PAYMENT_REPORT_IMMUTABLE'); END;
CREATE TRIGGER payments_reports_no_delete BEFORE DELETE ON payments_reports
BEGIN SELECT RAISE(ABORT,'PAYMENT_REPORT_IMMUTABLE'); END;
CREATE TRIGGER payments_events_no_update BEFORE UPDATE ON payments_events
BEGIN SELECT RAISE(ABORT,'PAYMENT_EVENT_IMMUTABLE'); END;
CREATE TRIGGER payments_events_no_delete BEFORE DELETE ON payments_events
BEGIN SELECT RAISE(ABORT,'PAYMENT_EVENT_IMMUTABLE'); END;
CREATE TRIGGER agreements_completed_gate BEFORE UPDATE OF status ON agreements_agreements
WHEN NEW.status='COMPLETED' AND
  (NOT EXISTS(SELECT 1 FROM payments_records p WHERE p.agreement_id=NEW.id AND p.status='RECEIVED')
   OR NOT EXISTS(SELECT 1 FROM agreements_deliveries d WHERE d.agreement_id=NEW.id
    AND d.fulfilled_by=NEW.seller_id AND d.received_by=NEW.buyer_id AND d.received_at IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'COMPLETION_CONDITIONS_MISSING'); END;

-- M03 tutoring. Half-open intervals [starts_at,ends_at) permit adjacent sessions.
CREATE TABLE tutoring_offers (
  listing_id TEXT PRIMARY KEY REFERENCES catalog_listings(id),
  tutor_id TEXT NOT NULL REFERENCES users_accounts(id),
  course TEXT NOT NULL,
  topic TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes>0)
);
CREATE INDEX tutoring_offers_tutor_idx ON tutoring_offers(tutor_id);
CREATE TABLE tutoring_availability (
  id TEXT PRIMARY KEY,
  tutor_id TEXT NOT NULL REFERENCES users_accounts(id),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at>starts_at),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
CREATE INDEX tutoring_availability_tutor_idx ON tutoring_availability(tutor_id,starts_at,ends_at);
CREATE TABLE tutoring_reservations (
  id TEXT PRIMARY KEY,
  listing_id TEXT NOT NULL REFERENCES tutoring_offers(listing_id),
  agreement_id TEXT NOT NULL UNIQUE REFERENCES agreements_agreements(id),
  tutor_id TEXT NOT NULL REFERENCES users_accounts(id),
  student_id TEXT NOT NULL REFERENCES users_accounts(id),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at>starts_at),
  modality TEXT NOT NULL CHECK (modality IN ('IN_PERSON','ONLINE')),
  status TEXT NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','PENDING_PAYMENT','CONFIRMED','REJECTED','CANCELLED')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version>=1),
  created_at INTEGER NOT NULL,
  CHECK (student_id<>tutor_id)
);
CREATE INDEX tutoring_reservations_overlap_idx ON tutoring_reservations(tutor_id,starts_at,ends_at) WHERE status='CONFIRMED';
CREATE INDEX tutoring_reservations_student_idx ON tutoring_reservations(student_id,status,starts_at);
CREATE TABLE tutoring_session_access (
  reservation_id TEXT PRIMARY KEY REFERENCES tutoring_reservations(id),
  access_encrypted TEXT NOT NULL,
  key_version TEXT NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users_accounts(id),
  updated_at INTEGER NOT NULL
);
CREATE TABLE tutoring_reschedules (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL REFERENCES tutoring_reservations(id),
  proposed_by TEXT NOT NULL REFERENCES users_accounts(id),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL CHECK (ends_at>starts_at),
  status TEXT NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED','ACCEPTED','REJECTED')),
  resolved_by TEXT REFERENCES users_accounts(id),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX tutoring_reschedules_reservation_idx ON tutoring_reschedules(reservation_id,status);
CREATE TRIGGER tutoring_overlap_insert BEFORE INSERT ON tutoring_reservations
WHEN NEW.status='CONFIRMED' AND EXISTS(SELECT 1 FROM tutoring_reservations r
 WHERE r.tutor_id=NEW.tutor_id AND r.status='CONFIRMED'
 AND r.starts_at<NEW.ends_at AND NEW.starts_at<r.ends_at)
BEGIN SELECT RAISE(ABORT,'RESERVATION_OVERLAP'); END;
CREATE TRIGGER tutoring_overlap_update BEFORE UPDATE OF status,tutor_id,starts_at,ends_at ON tutoring_reservations
WHEN NEW.status='CONFIRMED' AND EXISTS(SELECT 1 FROM tutoring_reservations r
 WHERE r.id<>NEW.id AND r.tutor_id=NEW.tutor_id AND r.status='CONFIRMED'
 AND r.starts_at<NEW.ends_at AND NEW.starts_at<r.ends_at)
BEGIN SELECT RAISE(ABORT,'RESERVATION_OVERLAP'); END;
CREATE TRIGGER tutoring_payment_insert BEFORE INSERT ON tutoring_reservations
WHEN NEW.status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM payments_records p
 JOIN agreements_agreements a ON a.id=p.agreement_id WHERE p.agreement_id=NEW.agreement_id
 AND p.status='RECEIVED' AND a.status='ACCEPTED' AND a.seller_id=NEW.tutor_id AND a.buyer_id=NEW.student_id)
BEGIN SELECT RAISE(ABORT,'RESERVATION_PAYMENT_REQUIRED'); END;
CREATE TRIGGER tutoring_payment_update BEFORE UPDATE OF status,agreement_id,tutor_id,student_id ON tutoring_reservations
WHEN NEW.status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM payments_records p
 JOIN agreements_agreements a ON a.id=p.agreement_id WHERE p.agreement_id=NEW.agreement_id
 AND p.status='RECEIVED' AND a.status='ACCEPTED' AND a.seller_id=NEW.tutor_id AND a.buyer_id=NEW.student_id)
BEGIN SELECT RAISE(ABORT,'RESERVATION_PAYMENT_REQUIRED'); END;
CREATE TRIGGER tutoring_no_reactivation BEFORE UPDATE OF status ON tutoring_reservations
WHEN OLD.status IN ('CANCELLED','REJECTED') AND NEW.status<>OLD.status
BEGIN SELECT RAISE(ABORT,'RESERVATION_TERMINAL'); END;

-- M06 trust. No fake reputation rows are seeded.
CREATE TABLE trust_reviews (
  id TEXT PRIMARY KEY,
  agreement_id TEXT NOT NULL REFERENCES agreements_agreements(id),
  author_id TEXT NOT NULL REFERENCES users_accounts(id),
  subject_id TEXT NOT NULL REFERENCES users_accounts(id),
  rating INTEGER NOT NULL CHECK (typeof(rating)='integer' AND rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  valid INTEGER NOT NULL DEFAULT 1 CHECK (valid IN (0,1)),
  created_at INTEGER NOT NULL,
  CHECK (author_id<>subject_id),
  UNIQUE(agreement_id,author_id)
);
CREATE INDEX trust_reviews_subject_idx ON trust_reviews(subject_id,valid,created_at);
CREATE VIEW trust_reputation_summary AS SELECT subject_id AS user_id,
 count(*) AS review_count,avg(rating) AS average_rating
 FROM trust_reviews WHERE valid=1 GROUP BY subject_id;
CREATE TRIGGER trust_review_completed BEFORE INSERT ON trust_reviews
WHEN NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id
 AND a.status='COMPLETED' AND ((a.buyer_id=NEW.author_id AND a.seller_id=NEW.subject_id)
 OR (a.seller_id=NEW.author_id AND a.buyer_id=NEW.subject_id)))
BEGIN SELECT RAISE(ABORT,'REVIEW_NOT_ELIGIBLE'); END;
CREATE TABLE trust_incidents (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users_accounts(id),
  target_user_id TEXT REFERENCES users_accounts(id),
  target_listing_id TEXT REFERENCES catalog_listings(id),
  target_agreement_id TEXT REFERENCES agreements_agreements(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_REVIEW','RESOLVED')),
  created_at INTEGER NOT NULL,
  CHECK ((target_user_id IS NOT NULL)+(target_listing_id IS NOT NULL)+(target_agreement_id IS NOT NULL)=1)
);
CREATE INDEX trust_incidents_reporter_idx ON trust_incidents(reporter_id,status,created_at);
CREATE TABLE trust_incident_evidence (
  incident_id TEXT NOT NULL REFERENCES trust_incidents(id),
  media_id TEXT NOT NULL REFERENCES media_objects(id),
  added_by TEXT NOT NULL REFERENCES users_accounts(id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(incident_id,media_id)
);
CREATE TABLE trust_incident_access (
  incident_id TEXT NOT NULL REFERENCES trust_incidents(id),
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  granted_by TEXT NOT NULL REFERENCES users_accounts(id),
  justification TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  revoked_at INTEGER,
  PRIMARY KEY(incident_id,user_id)
);
CREATE TABLE trust_incident_resolutions (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES trust_incidents(id),
  admin_id TEXT NOT NULL REFERENCES users_accounts(id),
  resolution TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX trust_resolutions_incident_idx ON trust_incident_resolutions(incident_id,created_at);

-- M07 notifications and durable outbox. Email envelopes with auth tokens are encrypted.
CREATE TABLE notifications_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  created_at INTEGER NOT NULL,
  published_at INTEGER
);
CREATE INDEX notifications_events_pending_idx ON notifications_events(created_at) WHERE published_at IS NULL;
CREATE TABLE notifications_notifications (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES notifications_events(id),
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  type TEXT NOT NULL,
  target_path TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  UNIQUE(event_id,user_id,type)
);
CREATE INDEX notifications_recipient_idx ON notifications_notifications(user_id,read_at,created_at DESC);
CREATE TABLE notifications_email_tasks (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES notifications_events(id),
  user_id TEXT NOT NULL REFERENCES users_accounts(id),
  template TEXT NOT NULL,
  encrypted_payload TEXT NOT NULL,
  key_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','SENDING','SENT','FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0),
  next_attempt_at INTEGER NOT NULL,
  lease_until INTEGER,
  provider_message_id TEXT,
  last_error_code TEXT,
  created_at INTEGER NOT NULL,
  sent_at INTEGER,
  UNIQUE(event_id,user_id,template)
);
CREATE INDEX notifications_email_due_idx ON notifications_email_tasks(status,next_attempt_at,lease_until);

-- M08 administration and cross-module request deduplication.
CREATE TABLE administration_audit_entries (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users_accounts(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  created_at INTEGER NOT NULL
);
CREATE INDEX administration_audit_entity_idx ON administration_audit_entries(entity_type,entity_id,created_at);
CREATE INDEX administration_audit_actor_idx ON administration_audit_entries(actor_id,created_at);
CREATE TABLE administration_moderation_actions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL REFERENCES users_accounts(id),
  user_id TEXT REFERENCES users_accounts(id),
  listing_id TEXT REFERENCES catalog_listings(id),
  action TEXT NOT NULL CHECK (action IN ('RESTRICT','REHABILITATE')),
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  CHECK ((user_id IS NOT NULL)+(listing_id IS NOT NULL)=1)
);
CREATE INDEX administration_moderation_user_idx ON administration_moderation_actions(user_id,created_at);
CREATE INDEX administration_moderation_listing_idx ON administration_moderation_actions(listing_id,created_at);
CREATE TABLE administration_idempotency_keys (
  actor_id TEXT NOT NULL REFERENCES users_accounts(id),
  operation TEXT NOT NULL,
  request_key TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL CHECK (status_code BETWEEN 200 AND 599),
  response_json TEXT NOT NULL CHECK (json_valid(response_json)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(actor_id,operation,request_key)
);
CREATE TRIGGER administration_audit_no_update BEFORE UPDATE ON administration_audit_entries
BEGIN SELECT RAISE(ABORT,'AUDIT_IMMUTABLE'); END;
CREATE TRIGGER administration_audit_no_delete BEFORE DELETE ON administration_audit_entries
BEGIN SELECT RAISE(ABORT,'AUDIT_IMMUTABLE'); END;

INSERT INTO catalog_categories(id,slug,name,listing_type) VALUES
 ('cat-libros','libros','Libros','PRODUCT'),
 ('cat-separatas','separatas','Separatas','PRODUCT'),
 ('cat-articulos','electronica-articulos','Electrónica/Artículos','PRODUCT'),
 ('cat-tutorias','tutorias','Tutorías','SERVICE'),
 ('cat-programacion','programacion','Programación','SERVICE'),
 ('cat-diseno','diseno','Diseño','SERVICE'),
 ('cat-impresiones','impresiones','Impresiones','SERVICE');
-- Faculties and schools source: https://enlinea.unsch.edu.pe/index.php/facultades/ (2026-12-06).


-- A first INSERT into this table is the transaction guard for token consumption.
-- Invalid/replayed/expired tokens throw, unlike a zero-row UPDATE in D1.batch().
CREATE TABLE users_auth_consumptions (
  token_id TEXT PRIMARY KEY REFERENCES users_auth_tokens(id),
  operation_id TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('VERIFY_EMAIL','RESET_PASSWORD')),
  consumed_at INTEGER NOT NULL
);
CREATE TRIGGER users_auth_consume_guard BEFORE INSERT ON users_auth_consumptions
WHEN NOT EXISTS(SELECT 1 FROM users_auth_tokens t WHERE t.id=NEW.token_id
 AND t.purpose=NEW.purpose AND t.consumed_at IS NULL AND t.invalidated_at IS NULL
 AND t.expires_at>NEW.consumed_at AND t.created_at<=NEW.consumed_at)
BEGIN SELECT RAISE(ABORT,'AUTH_TOKEN_INVALID'); END;
CREATE TRIGGER users_auth_consume_mark AFTER INSERT ON users_auth_consumptions
BEGIN UPDATE users_auth_tokens SET consumed_at=NEW.consumed_at WHERE id=NEW.token_id; END;
CREATE TRIGGER media_identity_immutable BEFORE UPDATE OF owner_id,context,object_key,content_type,size_bytes,sha256 ON media_objects
WHEN NEW.owner_id<>OLD.owner_id OR NEW.context<>OLD.context OR NEW.object_key<>OLD.object_key
 OR NEW.content_type<>OLD.content_type OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256
BEGIN SELECT RAISE(ABORT,'MEDIA_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER media_state_transition BEFORE UPDATE OF state,claimed_entity_id,claimed_at,abandoned_at ON media_objects
WHEN (OLD.state='ABANDONED' AND (NEW.state<>'ABANDONED' OR NEW.abandoned_at IS NOT OLD.abandoned_at))
 OR (OLD.state='CLAIMED' AND (NEW.state<>'CLAIMED'
  OR NEW.claimed_entity_id IS NOT OLD.claimed_entity_id OR NEW.claimed_at IS NOT OLD.claimed_at))
BEGIN SELECT RAISE(ABORT,'MEDIA_STATE_IMMUTABLE'); END;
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
CREATE TRIGGER agreements_initial_pending BEFORE INSERT ON agreements_agreements
WHEN NEW.status<>'PENDING_ACCEPTANCE'
BEGIN SELECT RAISE(ABORT,'AGREEMENT_INITIAL_STATE_INVALID'); END;
CREATE TRIGGER agreements_seller_insert BEFORE INSERT ON agreements_requests
WHEN NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=NEW.listing_id AND l.owner_id=NEW.seller_id)
BEGIN SELECT RAISE(ABORT,'REQUEST_SELLER_INVALID'); END;
CREATE TRIGGER tutoring_offer_identity BEFORE INSERT ON tutoring_offers
WHEN NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=NEW.listing_id AND l.type='SERVICE'
 AND l.service_kind='TUTORING' AND l.owner_id=NEW.tutor_id)
BEGIN SELECT RAISE(ABORT,'TUTORING_OFFER_INVALID'); END;
CREATE TRIGGER tutoring_reservation_identity BEFORE INSERT ON tutoring_reservations
WHEN NOT EXISTS(SELECT 1 FROM tutoring_offers o JOIN agreements_agreements a ON a.id=NEW.agreement_id
 WHERE o.listing_id=NEW.listing_id AND o.tutor_id=NEW.tutor_id AND a.seller_id=NEW.tutor_id
 AND a.buyer_id=NEW.student_id AND a.listing_id=NEW.listing_id)
BEGIN SELECT RAISE(ABORT,'RESERVATION_IDENTITY_INVALID'); END;

INSERT INTO users_faculties(id,name) VALUES
 ('fac-agrarias','Ciencias Agrarias'),
 ('fac-biologicas','Ciencias Biológicas'),
 ('fac-educacion','Ciencias de la Educación'),
 ('fac-economicas','Ciencias Económicas, Administrativas y Contables'),
 ('fac-sociales','Ciencias Sociales'),
 ('fac-derecho','Derecho y Ciencias Políticas'),
 ('fac-minas','Ingeniería de Minas, Geología y Civil'),
 ('fac-quimica','Ingeniería Química y Metalurgia'),
 ('fac-salud','Ciencias de la Salud');
INSERT INTO users_schools(id,faculty_id,name) VALUES
 ('esc-agronomia','fac-agrarias','Agronomía'),
 ('esc-ing-agricola','fac-agrarias','Ingeniería Agrícola'),
 ('esc-veterinaria','fac-agrarias','Medicina Veterinaria'),
 ('esc-agroforestal','fac-agrarias','Ingeniería Agroforestal'),
 ('esc-biologia','fac-biologicas','Biología'),
 ('esc-educ-inicial','fac-educacion','Educación Inicial'),
 ('esc-educ-primaria','fac-educacion','Educación Primaria'),
 ('esc-educ-secundaria','fac-educacion','Educación Secundaria'),
 ('esc-educ-fisica','fac-educacion','Educación Física'),
 ('esc-administracion','fac-economicas','Administración de Empresas'),
 ('esc-contabilidad','fac-economicas','Contabilidad y Auditoría'),
 ('esc-economia','fac-economicas','Economía'),
 ('esc-trabajo-social','fac-sociales','Trabajo Social'),
 ('esc-antropologia','fac-sociales','Antropología Social'),
 ('esc-comunicacion','fac-sociales','Ciencias de la Comunicación'),
 ('esc-arqueologia','fac-sociales','Arqueología e Historia'),
 ('esc-derecho','fac-derecho','Derecho'),
 ('esc-ing-minas','fac-minas','Ingeniería de Minas'),
 ('esc-ing-civil','fac-minas','Ingeniería Civil'),
 ('esc-ing-sistemas','fac-minas','Ingeniería de Sistemas'),
 ('esc-fisico-matematicas','fac-minas','Ciencias Físico-Matemáticas'),
 ('esc-ing-quimica','fac-quimica','Ingeniería Química'),
 ('esc-alimentarias','fac-quimica','Ingeniería en Industrias Alimentarias'),
 ('esc-agroindustrial','fac-quimica','Ingeniería Agroindustrial'),
 ('esc-obstetricia','fac-salud','Obstetricia'),
 ('esc-enfermeria','fac-salud','Enfermería'),
 ('esc-farmacia','fac-salud','Farmacia y Bioquímica'),
 ('esc-medicina','fac-salud','Medicina Humana');

-- Shared D1 transaction guard for M01/M02 compare-and-swap operations.
-- Insert first in the same batch as UPDATE/history/media operations. Abort on stale version.
CREATE TABLE administration_mutation_guards (
  operation_id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('PROFILE','LISTING')),
  entity_id TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users_accounts(id),
  expected_version INTEGER NOT NULL CHECK (expected_version>=1),
  created_at INTEGER NOT NULL
);
CREATE INDEX administration_mutation_entity_idx ON administration_mutation_guards(entity_type,entity_id);
CREATE TRIGGER administration_mutation_guard BEFORE INSERT ON administration_mutation_guards
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a WHERE a.id=NEW.actor_id AND a.enabled=1 AND a.verified_at IS NOT NULL)
 OR (NEW.entity_type='PROFILE' AND NOT EXISTS(SELECT 1 FROM users_profiles p
  WHERE p.user_id=NEW.entity_id AND p.user_id=NEW.actor_id AND p.version=NEW.expected_version))
 OR (NEW.entity_type='LISTING' AND NOT EXISTS(SELECT 1 FROM catalog_listings l
  WHERE l.id=NEW.entity_id AND l.owner_id=NEW.actor_id AND l.version=NEW.expected_version AND l.restricted=0))
BEGIN SELECT RAISE(ABORT,'MUTATION_CONFLICT'); END;


