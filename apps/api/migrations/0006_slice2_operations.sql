-- Additive Slice 2. Keep 0001-0005 and the SQL vocabulary RECEIVED intact.
ALTER TABLE agreements_requests ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE agreements_cancellations ADD COLUMN mode TEXT CHECK(mode IN('UNILATERAL','MUTUAL'));
ALTER TABLE agreements_cancellations ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE agreements_cancellations ADD COLUMN agreement_version INTEGER;
ALTER TABLE agreements_cancellations ADD COLUMN agreement_lock_snapshot INTEGER;
ALTER TABLE agreements_cancellations ADD COLUMN payment_lock_snapshot INTEGER;
ALTER TABLE agreements_cancellations ADD COLUMN payment_status_snapshot TEXT;
ALTER TABLE agreements_cancellations ADD COLUMN source_report_version INTEGER;
ALTER TABLE agreements_cancellations ADD COLUMN source_amount_cents INTEGER;
ALTER TABLE payments_details ADD COLUMN qr_media_id TEXT REFERENCES media_objects(id);
ALTER TABLE payments_details ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE payments_details ADD COLUMN updated_at INTEGER;
UPDATE payments_details SET updated_at=created_at;
ALTER TABLE payments_records ADD COLUMN confirmed_report_version INTEGER;
ALTER TABLE payments_reports ADD COLUMN payment_details_id TEXT REFERENCES payments_details(id);
ALTER TABLE payments_reports ADD COLUMN details_version INTEGER;
ALTER TABLE payments_reports ADD COLUMN details_snapshot_encrypted TEXT;
ALTER TABLE payments_reports ADD COLUMN snapshot_key_version TEXT;
ALTER TABLE payments_reports ADD COLUMN clarification TEXT;
ALTER TABLE payments_refunds ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE payments_refunds ADD COLUMN source_report_version INTEGER;
ALTER TABLE payments_refunds ADD COLUMN source_payment_status TEXT;
ALTER TABLE payments_refunds ADD COLUMN cancelled_agreement_version INTEGER;
ALTER TABLE media_objects ADD COLUMN visibility TEXT NOT NULL DEFAULT 'PRIVATE' CHECK(visibility='PRIVATE');

-- Fail preflight rather than inventing a confirmed revision or removing history.
CREATE TABLE slice2_preflight(value INTEGER CHECK(value=0));
INSERT INTO slice2_preflight SELECT count(*) FROM payments_records p WHERE p.status='RECEIVED' AND
 (SELECT count(*) FROM payments_events e JOIN payments_reports r ON r.payment_id=e.payment_id AND r.report_version=e.report_version
 WHERE e.payment_id=p.id AND e.event_type='RECEIVED' AND e.actor_id=p.receiver_id)<>1;
INSERT INTO slice2_preflight SELECT count(*) FROM (SELECT payment_id FROM payments_refunds GROUP BY payment_id HAVING count(*)>1);
INSERT INTO slice2_preflight SELECT count(*) FROM payments_refunds f JOIN payments_records p ON p.id=f.payment_id JOIN agreements_agreements a ON a.id=p.agreement_id
 WHERE f.reported_by<>a.seller_id OR (f.status='CONFIRMED' AND (f.confirmed_by IS NOT a.buyer_id OR f.confirmed_at IS NULL));
UPDATE payments_records SET confirmed_report_version=(SELECT e.report_version FROM payments_events e WHERE e.payment_id=payments_records.id AND e.event_type='RECEIVED') WHERE status='RECEIVED';
DROP TABLE slice2_preflight;

CREATE TABLE payments_media_links(
 media_id TEXT PRIMARY KEY REFERENCES media_objects(id),
 purpose TEXT NOT NULL CHECK(purpose IN('PAYMENT_PROOF','REFUND_PROOF','PAYMENT_QR')),
 agreement_id TEXT REFERENCES agreements_agreements(id),
 payment_details_id TEXT REFERENCES payments_details(id),created_at INTEGER NOT NULL,
 CHECK((purpose='PAYMENT_QR' AND agreement_id IS NULL) OR (purpose<>'PAYMENT_QR' AND agreement_id IS NOT NULL AND payment_details_id IS NULL))
);
CREATE TABLE payments_refund_events(id TEXT PRIMARY KEY,refund_id TEXT NOT NULL REFERENCES payments_refunds(id),
 event_type TEXT NOT NULL CHECK(event_type IN('REPORTED','REFUNDED')),actor_id TEXT NOT NULL REFERENCES users_accounts(id),created_at INTEGER NOT NULL);
CREATE TABLE agreements_operation_guards(
 operation_id TEXT PRIMARY KEY,agreement_id TEXT REFERENCES agreements_agreements(id),request_id TEXT REFERENCES agreements_requests(id),
 actor_id TEXT NOT NULL REFERENCES users_accounts(id),actor_session_id TEXT NOT NULL REFERENCES users_sessions(id),actor_auth_version INTEGER NOT NULL,
 action TEXT NOT NULL CHECK(action IN('CREATE_REQUEST','DECIDE_REQUEST','CREATE_AGREEMENT','PROPOSE_VERSION','ACCEPT_VERSION','FULFILLMENT','RECEIPT','COMPLETE','CANCEL','DECIDE_CANCELLATION','CREATE_DETAILS','UPDATE_DETAILS','DEACTIVATE_DETAILS','REPORT_PAYMENT','CONFIRM_PAYMENT','OBSERVE_PAYMENT','REPORT_REFUND','CONFIRM_REFUND','UPLOAD_MEDIA')),
 expected_agreement_version INTEGER,expected_request_version INTEGER,expected_payment_version INTEGER,expected_report_version INTEGER,
 target_version INTEGER,target_id TEXT,data_json TEXT NOT NULL CHECK(json_valid(data_json)),created_at INTEGER NOT NULL
);
CREATE INDEX agreements_requests_buyer_created ON agreements_requests(buyer_id,created_at DESC,id);
CREATE INDEX agreements_requests_seller_created ON agreements_requests(seller_id,status,created_at DESC,id);
CREATE UNIQUE INDEX agreements_pending_cancellation ON agreements_cancellations(agreement_id) WHERE status='REQUESTED';
CREATE INDEX payments_media_agreement ON payments_media_links(agreement_id,purpose,media_id);
CREATE INDEX payments_media_details ON payments_media_links(payment_details_id,purpose);
CREATE UNIQUE INDEX payments_single_refund ON payments_refunds(payment_id);
CREATE INDEX payments_refund_history ON payments_refund_events(refund_id,created_at,id);
CREATE INDEX trust_incident_agreement ON trust_incidents(target_agreement_id,id) WHERE target_agreement_id IS NOT NULL;

CREATE TRIGGER slice2_actor_guard BEFORE INSERT ON agreements_operation_guards
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a JOIN users_sessions s ON s.user_id=a.id WHERE a.id=NEW.actor_id
 AND a.enabled=1 AND a.verified_at IS NOT NULL AND a.role='STUDENT' AND a.auth_version=NEW.actor_auth_version
 AND s.id=NEW.actor_session_id AND s.auth_version=a.auth_version AND s.revoked_at IS NULL AND s.expires_at>NEW.created_at)
BEGIN SELECT RAISE(ABORT,'OPERATION_ACTOR_INVALID'); END;
CREATE TRIGGER slice2_cas_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.agreement_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id
 AND NEW.actor_id IN(a.buyer_id,a.seller_id) AND a.lock_version=NEW.expected_agreement_version))
 OR (NEW.request_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM agreements_requests r WHERE r.id=NEW.request_id
 AND NEW.actor_id IN(r.buyer_id,r.seller_id) AND r.lock_version=NEW.expected_request_version))
 OR (NEW.expected_payment_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM payments_records p WHERE p.agreement_id=NEW.agreement_id AND p.lock_version=NEW.expected_payment_version))
 OR (NEW.expected_report_version IS NOT NULL AND NEW.expected_report_version<>(SELECT coalesce(max(r.report_version),0) FROM payments_reports r JOIN payments_records p ON p.id=r.payment_id WHERE p.agreement_id=NEW.agreement_id))
BEGIN SELECT RAISE(ABORT,'OPERATION_CONFLICT'); END;
CREATE TRIGGER slice2_request_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action='CREATE_REQUEST' AND NOT EXISTS(SELECT 1 FROM catalog_listings l JOIN catalog_categories c ON c.id=l.category_id JOIN users_accounts u ON u.id=l.owner_id
 WHERE l.id=json_extract(NEW.data_json,'$.listingId') AND l.owner_id=json_extract(NEW.data_json,'$.sellerId') AND l.owner_id<>NEW.actor_id AND l.status='AVAILABLE' AND l.restricted=0 AND c.active=1 AND u.enabled=1 AND u.verified_at IS NOT NULL))
 OR (NEW.action IN('DECIDE_REQUEST','CREATE_AGREEMENT') AND NOT EXISTS(SELECT 1 FROM agreements_requests r JOIN catalog_listings l ON l.id=r.listing_id JOIN catalog_categories c ON c.id=l.category_id JOIN users_accounts u ON u.id=r.seller_id WHERE r.id=NEW.request_id
 AND ((NEW.action='DECIDE_REQUEST' AND r.status='PENDING' AND r.seller_id=NEW.actor_id) OR (NEW.action='CREATE_AGREEMENT' AND r.status='CONTINUE' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.request_id=r.id)))
 AND (json_extract(NEW.data_json,'$.decision')='REJECT' OR (l.status='AVAILABLE' AND l.restricted=0 AND c.active=1 AND u.enabled=1 AND u.verified_at IS NOT NULL))))
BEGIN SELECT RAISE(ABORT,'REQUEST_STATE_INVALID'); END;
CREATE TRIGGER slice2_agreement_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action IN('PROPOSE_VERSION','ACCEPT_VERSION') AND NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id AND a.status='PENDING_ACCEPTANCE'
 AND (NEW.action<>'ACCEPT_VERSION' OR (a.current_version=NEW.target_version AND NOT EXISTS(SELECT 1 FROM agreements_acceptances x WHERE x.agreement_id=a.id AND x.version=a.current_version AND x.user_id=NEW.actor_id)))))
 OR (NEW.action='FULFILLMENT' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN agreements_deliveries d ON d.agreement_id=a.id WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED' AND a.seller_id=NEW.actor_id AND d.fulfilled_at IS NULL))
 OR (NEW.action='RECEIPT' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN agreements_deliveries d ON d.agreement_id=a.id WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED' AND a.buyer_id=NEW.actor_id AND d.fulfilled_at IS NOT NULL AND d.received_at IS NULL))
 OR (NEW.action='COMPLETE' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN agreements_deliveries d ON d.agreement_id=a.id JOIN payments_records p ON p.agreement_id=a.id WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED' AND p.status='RECEIVED' AND d.received_at IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'AGREEMENT_STATE_INVALID'); END;
CREATE TRIGGER slice2_details_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action IN('UPDATE_DETAILS','DEACTIVATE_DETAILS') AND NOT EXISTS(SELECT 1 FROM payments_details d WHERE d.id=NEW.target_id AND d.owner_id=NEW.actor_id AND d.lock_version=json_extract(NEW.data_json,'$.expectedVersion')))
 OR (NEW.action IN('CREATE_DETAILS','UPDATE_DETAILS') AND json_extract(NEW.data_json,'$.qrMediaId') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM media_objects m JOIN payments_media_links l ON l.media_id=m.id WHERE m.id=json_extract(NEW.data_json,'$.qrMediaId') AND m.owner_id=NEW.actor_id AND l.purpose='PAYMENT_QR' AND m.visibility='PRIVATE'
 AND (m.state='STAGED' OR (NEW.action='UPDATE_DETAILS' AND EXISTS(SELECT 1 FROM payments_details d WHERE d.id=NEW.target_id AND d.qr_media_id=m.id)))))
BEGIN SELECT RAISE(ABORT,'DETAILS_VERSION_INVALID'); END;
CREATE TRIGGER slice2_payment_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action IN('REPORT_PAYMENT','CONFIRM_PAYMENT','OBSERVE_PAYMENT') AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN payments_records p ON p.agreement_id=a.id
 WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED' AND ((NEW.action='REPORT_PAYMENT' AND a.buyer_id=NEW.actor_id AND p.status IN('UNREPORTED','OBSERVED') AND (p.status<>'OBSERVED' OR length(trim(coalesce(json_extract(NEW.data_json,'$.clarification'),''))) BETWEEN 1 AND 1000))
 OR (NEW.action IN('CONFIRM_PAYMENT','OBSERVE_PAYMENT') AND a.seller_id=NEW.actor_id AND p.status='REPORTED'))))
 OR (NEW.action='REPORT_PAYMENT' AND NOT EXISTS(SELECT 1 FROM payments_details d JOIN agreements_agreements a ON a.seller_id=d.owner_id WHERE a.id=NEW.agreement_id AND d.id=json_extract(NEW.data_json,'$.paymentDetailsId') AND d.active=1 AND d.lock_version=json_extract(NEW.data_json,'$.expectedDetailsVersion')))
 OR (NEW.action IN('REPORT_PAYMENT','REPORT_REFUND') AND NOT EXISTS(SELECT 1 FROM media_objects m JOIN payments_media_links l ON l.media_id=m.id WHERE m.id=json_extract(NEW.data_json,'$.evidenceId') AND m.owner_id=NEW.actor_id AND m.state='STAGED' AND m.visibility='PRIVATE' AND l.agreement_id=NEW.agreement_id AND l.purpose=CASE NEW.action WHEN 'REPORT_PAYMENT' THEN 'PAYMENT_PROOF' ELSE 'REFUND_PROOF' END))
BEGIN SELECT RAISE(ABORT,'PAYMENT_STATE_INVALID'); END;
CREATE TRIGGER slice2_cancel_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action='CANCEL' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN agreements_deliveries d ON d.agreement_id=a.id JOIN payments_records p ON p.agreement_id=a.id WHERE a.id=NEW.agreement_id AND a.status IN('PENDING_ACCEPTANCE','ACCEPTED')
 AND (json_extract(NEW.data_json,'$.mode')='MUTUAL' OR (p.status<>'RECEIVED' AND d.fulfilled_at IS NULL))))
 OR (NEW.action='DECIDE_CANCELLATION' AND NOT EXISTS(SELECT 1 FROM agreements_cancellations c JOIN agreements_agreements a ON a.id=c.agreement_id JOIN payments_records p ON p.agreement_id=a.id
 WHERE c.id=NEW.target_id AND c.agreement_id=NEW.agreement_id AND c.status='REQUESTED' AND c.mode='MUTUAL' AND c.requested_by<>NEW.actor_id
 AND c.lock_version=json_extract(NEW.data_json,'$.expectedCancellationVersion') AND a.status IN('PENDING_ACCEPTANCE','ACCEPTED')
 AND (json_extract(NEW.data_json,'$.decision')='REJECT' OR (c.agreement_lock_snapshot=a.lock_version AND c.payment_lock_snapshot=p.lock_version AND c.agreement_version=a.current_version)) ))
BEGIN SELECT RAISE(ABORT,'CANCELLATION_BLOCKED'); END;
CREATE TRIGGER slice2_refund_guard BEFORE INSERT ON agreements_operation_guards
WHEN (NEW.action='REPORT_REFUND' AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN payments_records p ON p.agreement_id=a.id JOIN agreements_cancellations c ON c.agreement_id=a.id
 WHERE a.id=NEW.agreement_id AND a.status='CANCELLED' AND a.seller_id=NEW.actor_id AND p.status IN('REPORTED','RECEIVED') AND c.status='ACCEPTED'
 AND c.source_report_version=json_extract(NEW.data_json,'$.sourceReportVersion') AND c.source_amount_cents=json_extract(NEW.data_json,'$.amountCents') AND c.source_amount_cents>0
 AND NOT EXISTS(SELECT 1 FROM payments_refunds f WHERE f.payment_id=p.id)))
 OR (NEW.action='CONFIRM_REFUND' AND NOT EXISTS(SELECT 1 FROM payments_refunds f JOIN payments_records p ON p.id=f.payment_id JOIN agreements_agreements a ON a.id=p.agreement_id
 WHERE f.id=NEW.target_id AND a.id=NEW.agreement_id AND a.status='CANCELLED' AND a.buyer_id=NEW.actor_id AND f.status='REPORTED' AND f.evidence_id IS NOT NULL
 AND f.source_report_version IS NOT NULL AND f.lock_version=json_extract(NEW.data_json,'$.expectedRefundVersion')))
BEGIN SELECT RAISE(ABORT,'REFUND_CONDITIONS_INVALID'); END;
CREATE TRIGGER slice2_upload_guard BEFORE INSERT ON agreements_operation_guards
WHEN NEW.action='UPLOAD_MEDIA' AND json_extract(NEW.data_json,'$.purpose')<>'PAYMENT_QR' AND NOT EXISTS(
 SELECT 1 FROM agreements_agreements a JOIN payments_records p ON p.agreement_id=a.id WHERE a.id=NEW.agreement_id
 AND ((json_extract(NEW.data_json,'$.purpose')='PAYMENT_PROOF' AND a.buyer_id=NEW.actor_id AND a.status='ACCEPTED' AND p.status IN('UNREPORTED','OBSERVED'))
 OR (json_extract(NEW.data_json,'$.purpose')='REFUND_PROOF' AND a.seller_id=NEW.actor_id AND a.status='CANCELLED' AND p.status IN('REPORTED','RECEIVED'))))
BEGIN SELECT RAISE(ABORT,'EVIDENCE_CONTEXT_INVALID'); END;

-- Direct SQL invariants supplement authenticated operation guards.
CREATE TRIGGER slice2_agreement_identity BEFORE UPDATE OF request_id,listing_id,buyer_id,seller_id ON agreements_agreements
WHEN NEW.request_id<>OLD.request_id OR NEW.listing_id<>OLD.listing_id OR NEW.buyer_id<>OLD.buyer_id OR NEW.seller_id<>OLD.seller_id
BEGIN SELECT RAISE(ABORT,'AGREEMENT_IDENTITY_IMMUTABLE'); END;
CREATE TRIGGER slice2_current_version BEFORE UPDATE OF current_version ON agreements_agreements
WHEN NEW.current_version<>OLD.current_version AND (OLD.status<>'PENDING_ACCEPTANCE' OR NEW.current_version<>OLD.current_version+1)
BEGIN SELECT RAISE(ABORT,'VERSION_STATE_INVALID'); END;
CREATE TRIGGER slice2_version_insert BEFORE INSERT ON agreements_versions
WHEN length(trim(NEW.conditions))<10 OR length(NEW.conditions)>5000 OR NEW.amount_cents>100000000 OR NEW.due_at<=0
 OR NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id AND a.status='PENDING_ACCEPTANCE' AND NEW.created_by IN(a.buyer_id,a.seller_id) AND NEW.version IN(a.current_version,a.current_version+1))
BEGIN SELECT RAISE(ABORT,'VERSION_CONTENT_INVALID'); END;
CREATE TRIGGER slice2_terminal BEFORE UPDATE OF status ON agreements_agreements
WHEN (OLD.status IN('CANCELLED','COMPLETED') AND NEW.status<>OLD.status) OR (NEW.status='COMPLETED' AND OLD.status<>'ACCEPTED')
BEGIN SELECT RAISE(ABORT,'AGREEMENT_TERMINAL'); END;
CREATE TRIGGER slice2_delivery_identity BEFORE UPDATE ON agreements_deliveries
WHEN NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED'
 AND (NEW.fulfilled_by IS NULL OR NEW.fulfilled_by=a.seller_id) AND (NEW.received_by IS NULL OR NEW.received_by=a.buyer_id))
 OR (OLD.fulfilled_at IS NOT NULL AND (NEW.fulfilled_at IS NOT OLD.fulfilled_at OR NEW.fulfilled_by IS NOT OLD.fulfilled_by))
 OR (OLD.received_at IS NOT NULL AND (NEW.received_at IS NOT OLD.received_at OR NEW.received_by IS NOT OLD.received_by))
BEGIN SELECT RAISE(ABORT,'DELIVERY_ACTOR_INVALID'); END;
CREATE TRIGGER slice2_payment_identity BEFORE UPDATE ON payments_records
WHEN NEW.agreement_id<>OLD.agreement_id OR NEW.receiver_id<>OLD.receiver_id
 OR (NEW.status='RECEIVED' AND NOT EXISTS(SELECT 1 FROM payments_reports r WHERE r.payment_id=NEW.id AND r.report_version=NEW.confirmed_report_version))
BEGIN SELECT RAISE(ABORT,'PAYMENT_REVISION_INVALID'); END;
CREATE TRIGGER slice2_financial_file BEFORE INSERT ON payments_media_links
WHEN NOT EXISTS(SELECT 1 FROM media_objects m WHERE m.id=NEW.media_id AND m.context='PAYMENT' AND m.visibility='PRIVATE' AND m.size_bytes BETWEEN 1 AND 5000000
 AND m.content_type IN('image/jpeg','image/png','image/webp','application/pdf') AND (NEW.purpose<>'PAYMENT_QR' OR m.content_type<>'application/pdf'))
BEGIN SELECT RAISE(ABORT,'EVIDENCE_CONTEXT_INVALID'); END;
CREATE TRIGGER slice2_media_context_immutable BEFORE UPDATE OF owner_id,object_key,context,content_type,size_bytes,sha256,visibility ON media_objects
WHEN OLD.context='PAYMENT' AND (NEW.owner_id<>OLD.owner_id OR NEW.object_key<>OLD.object_key OR NEW.context<>OLD.context OR NEW.content_type<>OLD.content_type OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.visibility<>OLD.visibility)
BEGIN SELECT RAISE(ABORT,'FINANCIAL_MEDIA_IMMUTABLE'); END;
CREATE TRIGGER slice2_media_link_immutable BEFORE UPDATE OF media_id,purpose,agreement_id ON payments_media_links
WHEN NEW.media_id<>OLD.media_id OR NEW.purpose<>OLD.purpose OR NEW.agreement_id IS NOT OLD.agreement_id
BEGIN SELECT RAISE(ABORT,'EVIDENCE_CONTEXT_IMMUTABLE'); END;
CREATE TRIGGER slice2_refund_identity BEFORE INSERT ON payments_refunds
WHEN NEW.evidence_id IS NULL OR length(trim(NEW.reason)) NOT BETWEEN 1 AND 1000 OR NOT EXISTS(
 SELECT 1 FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id JOIN payments_reports r ON r.payment_id=p.id AND r.report_version=NEW.source_report_version
 JOIN payments_media_links l ON l.media_id=NEW.evidence_id JOIN media_objects m ON m.id=l.media_id
 WHERE p.id=NEW.payment_id AND a.status='CANCELLED' AND p.status IN('REPORTED','RECEIVED') AND a.seller_id=NEW.reported_by AND r.amount_cents=NEW.amount_cents
 AND l.purpose='REFUND_PROOF' AND l.agreement_id=a.id AND m.owner_id=a.seller_id AND m.visibility='PRIVATE')
BEGIN SELECT RAISE(ABORT,'REFUND_CONDITIONS_INVALID'); END;
CREATE TRIGGER slice2_refund_receipt BEFORE UPDATE ON payments_refunds
WHEN NEW.payment_id<>OLD.payment_id OR NEW.amount_cents<>OLD.amount_cents OR NEW.reason<>OLD.reason OR NEW.evidence_id IS NOT OLD.evidence_id OR NEW.reported_by<>OLD.reported_by OR NEW.source_report_version IS NOT OLD.source_report_version
 OR (OLD.status='CONFIRMED' AND (NEW.status<>'CONFIRMED' OR NEW.confirmed_by IS NOT OLD.confirmed_by OR NEW.confirmed_at IS NOT OLD.confirmed_at))
 OR (NEW.status='CONFIRMED' AND NOT EXISTS(SELECT 1 FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id WHERE p.id=NEW.payment_id AND a.buyer_id=NEW.confirmed_by AND NEW.confirmed_at IS NOT NULL AND a.status='CANCELLED'))
BEGIN SELECT RAISE(ABORT,'REFUND_RECEIPT_INVALID'); END;
CREATE TRIGGER slice2_refund_events_update BEFORE UPDATE ON payments_refund_events BEGIN SELECT RAISE(ABORT,'REFUND_EVENT_IMMUTABLE'); END;
CREATE TRIGGER slice2_refund_events_delete BEFORE DELETE ON payments_refund_events BEGIN SELECT RAISE(ABORT,'REFUND_EVENT_IMMUTABLE'); END;
CREATE TRIGGER slice2_cancellation_delete BEFORE DELETE ON agreements_cancellations BEGIN SELECT RAISE(ABORT,'CANCELLATION_IMMUTABLE'); END;
CREATE TRIGGER slice2_refund_delete BEFORE DELETE ON payments_refunds BEGIN SELECT RAISE(ABORT,'REFUND_IMMUTABLE'); END;

CREATE TRIGGER slice2_payment_initial BEFORE INSERT ON payments_records
WHEN NEW.status<>'UNREPORTED' OR NEW.confirmed_report_version IS NOT NULL
BEGIN SELECT RAISE(ABORT,'PAYMENT_INITIAL_INVALID'); END;
CREATE TRIGGER slice2_payment_transition BEFORE UPDATE OF status ON payments_records
WHEN NEW.status<>OLD.status AND (
 NOT EXISTS(SELECT 1 FROM agreements_agreements a WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED')
 OR NOT ((OLD.status IN('UNREPORTED','OBSERVED') AND NEW.status='REPORTED') OR (OLD.status='REPORTED' AND NEW.status IN('OBSERVED','RECEIVED')))
 OR (NEW.status='RECEIVED' AND NEW.confirmed_report_version<>(SELECT max(report_version) FROM payments_reports WHERE payment_id=NEW.id))
 OR (NEW.status='REPORTED' AND NOT EXISTS(SELECT 1 FROM payments_reports WHERE payment_id=NEW.id))
 OR (OLD.status='OBSERVED' AND NEW.status='REPORTED' AND (SELECT max(report_version) FROM payments_reports WHERE payment_id=NEW.id)<=(SELECT max(report_version) FROM payments_events WHERE payment_id=NEW.id AND event_type='OBSERVED')))
BEGIN SELECT RAISE(ABORT,'PAYMENT_TRANSITION_INVALID'); END;
CREATE TRIGGER slice2_report_context BEFORE INSERT ON payments_reports
WHEN NEW.report_version<>(SELECT coalesce(max(report_version),0)+1 FROM payments_reports WHERE payment_id=NEW.payment_id)
 OR NEW.amount_cents>100000000 OR length(coalesce(NEW.reference,''))>160 OR NEW.paid_at<=0
 OR NEW.details_snapshot_encrypted IS NULL OR NEW.snapshot_key_version IS NULL OR NOT EXISTS(
 SELECT 1 FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id JOIN payments_details d ON d.id=NEW.payment_details_id
 JOIN media_objects m ON m.id=NEW.evidence_id JOIN payments_media_links l ON l.media_id=m.id
 WHERE p.id=NEW.payment_id AND p.status IN('UNREPORTED','OBSERVED') AND a.status='ACCEPTED' AND a.buyer_id=NEW.reporter_id
 AND (p.status<>'OBSERVED' OR length(trim(NEW.clarification)) BETWEEN 1 AND 1000)
 AND d.owner_id=a.seller_id AND d.active=1 AND d.lock_version=NEW.details_version AND d.method=NEW.method
 AND m.owner_id=a.buyer_id AND m.visibility='PRIVATE' AND m.state='CLAIMED' AND m.claimed_entity_id=NEW.payment_id||':'||NEW.report_version
 AND l.agreement_id=a.id AND l.purpose='PAYMENT_PROOF')
BEGIN SELECT RAISE(ABORT,'REPORT_CONTEXT_INVALID'); END;
CREATE TRIGGER slice2_payment_event BEFORE INSERT ON payments_events
WHEN NOT EXISTS(SELECT 1 FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id
 WHERE p.id=NEW.payment_id AND a.status='ACCEPTED' AND NEW.report_version=(SELECT max(report_version) FROM payments_reports WHERE payment_id=p.id)
 AND ((NEW.event_type IN('REPORTED','CLARIFIED') AND NEW.actor_id=a.buyer_id AND p.status='REPORTED')
 OR (NEW.event_type='OBSERVED' AND NEW.actor_id=a.seller_id AND p.status='OBSERVED' AND length(trim(NEW.reason)) BETWEEN 1 AND 1000)
 OR (NEW.event_type='RECEIVED' AND NEW.actor_id=a.seller_id AND p.status='RECEIVED' AND p.confirmed_report_version=NEW.report_version)))
BEGIN SELECT RAISE(ABORT,'PAYMENT_EVENT_INVALID'); END;
CREATE TRIGGER slice2_new_cancel BEFORE INSERT ON agreements_cancellations
WHEN NEW.mode IS NULL OR length(trim(NEW.reason)) NOT BETWEEN 1 AND 1000 OR NOT EXISTS(
 SELECT 1 FROM agreements_agreements a JOIN agreements_deliveries d ON d.agreement_id=a.id JOIN payments_records p ON p.agreement_id=a.id
 WHERE a.id=NEW.agreement_id AND a.status IN('PENDING_ACCEPTANCE','ACCEPTED') AND NEW.requested_by IN(a.buyer_id,a.seller_id)
 AND ((NEW.mode='MUTUAL' AND NEW.status='REQUESTED' AND NEW.resolved_by IS NULL AND NEW.resolved_at IS NULL)
 OR (NEW.mode='UNILATERAL' AND NEW.status='ACCEPTED' AND NEW.resolved_by=NEW.requested_by AND NEW.resolved_at IS NOT NULL AND p.status<>'RECEIVED' AND d.fulfilled_at IS NULL)))
BEGIN SELECT RAISE(ABORT,'CANCELLATION_INVALID'); END;
CREATE TRIGGER slice2_cancel_resolve BEFORE UPDATE ON agreements_cancellations
WHEN OLD.status<>'REQUESTED' OR OLD.mode<>'MUTUAL' OR NEW.status NOT IN('ACCEPTED','REJECTED')
 OR NEW.agreement_id<>OLD.agreement_id OR NEW.requested_by<>OLD.requested_by OR NEW.reason<>OLD.reason OR NEW.mode IS NOT OLD.mode OR NEW.created_at<>OLD.created_at
 OR NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN payments_records p ON p.agreement_id=a.id WHERE a.id=NEW.agreement_id AND a.status IN('PENDING_ACCEPTANCE','ACCEPTED')
 AND NEW.resolved_by IN(a.buyer_id,a.seller_id) AND NEW.resolved_by<>NEW.requested_by AND NEW.resolved_at IS NOT NULL
 AND (NEW.status='REJECTED' OR (a.lock_version=OLD.agreement_lock_snapshot AND a.current_version=OLD.agreement_version AND p.lock_version=OLD.payment_lock_snapshot)))
BEGIN SELECT RAISE(ABORT,'CANCELLATION_RESOLUTION_INVALID'); END;
CREATE TRIGGER slice2_cancelled_gate BEFORE UPDATE OF status ON agreements_agreements
WHEN NEW.status='CANCELLED' AND OLD.status<>'CANCELLED' AND NOT EXISTS(
 SELECT 1 FROM agreements_cancellations c JOIN payments_records p ON p.agreement_id=c.agreement_id JOIN agreements_deliveries d ON d.agreement_id=c.agreement_id
 WHERE c.agreement_id=NEW.id AND c.status='ACCEPTED' AND ((c.mode='MUTUAL' AND c.resolved_by<>c.requested_by)
 OR (c.mode='UNILATERAL' AND p.status<>'RECEIVED' AND d.fulfilled_at IS NULL)))
BEGIN SELECT RAISE(ABORT,'CANCELLATION_REQUIRED'); END;
CREATE TRIGGER slice2_refund_initial BEFORE INSERT ON payments_refunds
WHEN NEW.status<>'REPORTED' OR NEW.confirmed_by IS NOT NULL OR NEW.confirmed_at IS NOT NULL
BEGIN SELECT RAISE(ABORT,'REFUND_INITIAL_INVALID'); END;
CREATE TRIGGER slice2_refund_origin_immutable BEFORE UPDATE ON payments_refunds
WHEN NEW.source_payment_status IS NOT OLD.source_payment_status OR NEW.cancelled_agreement_version IS NOT OLD.cancelled_agreement_version OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'REFUND_ORIGIN_IMMUTABLE'); END;
CREATE TRIGGER slice2_qr_context_insert BEFORE INSERT ON payments_details
WHEN NEW.qr_media_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM media_objects m JOIN payments_media_links l ON l.media_id=m.id
 WHERE m.id=NEW.qr_media_id AND m.owner_id=NEW.owner_id AND m.state='STAGED' AND l.purpose='PAYMENT_QR')
BEGIN SELECT RAISE(ABORT,'QR_CONTEXT_INVALID'); END;
CREATE TRIGGER slice2_qr_context_update BEFORE UPDATE ON payments_details
WHEN NEW.owner_id<>OLD.owner_id OR (NEW.qr_media_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM media_objects m JOIN payments_media_links l ON l.media_id=m.id
 WHERE m.id=NEW.qr_media_id AND m.owner_id=NEW.owner_id AND l.purpose='PAYMENT_QR' AND (m.state='STAGED' OR (m.state='CLAIMED' AND l.payment_details_id=NEW.id))))
BEGIN SELECT RAISE(ABORT,'QR_CONTEXT_INVALID'); END;
CREATE TRIGGER slice2_qr_link_once BEFORE UPDATE OF payment_details_id ON payments_media_links
WHEN (OLD.payment_details_id IS NOT NULL AND NEW.payment_details_id IS NOT OLD.payment_details_id)
 OR (NEW.payment_details_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM payments_details d JOIN media_objects m ON m.id=NEW.media_id WHERE d.id=NEW.payment_details_id AND d.owner_id=m.owner_id AND d.qr_media_id=m.id AND NEW.purpose='PAYMENT_QR'))
BEGIN SELECT RAISE(ABORT,'QR_LINK_IMMUTABLE'); END;
