-- Slice 3 additive migration. Unix seconds; no destructive legacy rewriting.
ALTER TABLE tutoring_offers ADD COLUMN school_id TEXT REFERENCES users_schools(id);
ALTER TABLE tutoring_offers ADD COLUMN allowed_modalities_json TEXT CHECK(allowed_modalities_json IS NULL OR json_valid(allowed_modalities_json));
ALTER TABLE tutoring_offers ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE tutoring_offers ADD COLUMN updated_at INTEGER;
ALTER TABLE tutoring_availability ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE tutoring_availability ADD COLUMN updated_at INTEGER;
ALTER TABLE agreements_requests ADD COLUMN tutoring_availability_id TEXT REFERENCES tutoring_availability(id);
ALTER TABLE agreements_requests ADD COLUMN tutoring_starts_at INTEGER;
ALTER TABLE agreements_requests ADD COLUMN tutoring_ends_at INTEGER;
ALTER TABLE agreements_requests ADD COLUMN tutoring_modality TEXT CHECK(tutoring_modality IS NULL OR tutoring_modality IN ('ONLINE','IN_PERSON'));
ALTER TABLE agreements_versions ADD COLUMN tutoring_availability_id TEXT REFERENCES tutoring_availability(id);
ALTER TABLE agreements_versions ADD COLUMN tutoring_starts_at INTEGER;
ALTER TABLE agreements_versions ADD COLUMN tutoring_ends_at INTEGER;
ALTER TABLE agreements_versions ADD COLUMN tutoring_modality TEXT CHECK(tutoring_modality IS NULL OR tutoring_modality IN ('ONLINE','IN_PERSON'));
ALTER TABLE agreements_versions ADD COLUMN tutoring_duration_minutes INTEGER CHECK(tutoring_duration_minutes>0);
ALTER TABLE agreements_versions ADD COLUMN tutoring_access_not_before INTEGER;
ALTER TABLE tutoring_reservations ADD COLUMN availability_id TEXT REFERENCES tutoring_availability(id);
ALTER TABLE tutoring_reservations ADD COLUMN agreement_version INTEGER CHECK(agreement_version>=1);
ALTER TABLE tutoring_reservations ADD COLUMN duration_minutes INTEGER CHECK(duration_minutes>0);
ALTER TABLE tutoring_reservations ADD COLUMN reschedule_count INTEGER CHECK(reschedule_count BETWEEN 0 AND 2);
ALTER TABLE tutoring_reservations ADD COLUMN updated_at INTEGER;
ALTER TABLE tutoring_reservations ADD COLUMN last_confirmation_code TEXT CHECK(last_confirmation_code IN ('CONFIRMED','SCHEDULE_CONFLICT','AVAILABILITY_CHANGED','RESERVATION_TERMINAL','AGREEMENT_NOT_ACCEPTED'));
ALTER TABLE tutoring_reservations ADD COLUMN last_confirmation_attempt_at INTEGER;
ALTER TABLE tutoring_reschedules ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE tutoring_reschedules ADD COLUMN reservation_version INTEGER;
ALTER TABLE tutoring_reschedules ADD COLUMN previous_starts_at INTEGER;
ALTER TABLE tutoring_reschedules ADD COLUMN previous_ends_at INTEGER;
ALTER TABLE tutoring_reschedules ADD COLUMN availability_id TEXT REFERENCES tutoring_availability(id);
ALTER TABLE tutoring_session_access ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE tutoring_session_access ADD COLUMN not_before INTEGER;
ALTER TABLE trust_incidents ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE trust_incidents ADD COLUMN updated_at INTEGER;
ALTER TABLE trust_incidents ADD COLUMN resolved_at INTEGER;
ALTER TABLE trust_incidents ADD COLUMN access_scope TEXT NOT NULL DEFAULT 'REPORTER_ONLY' CHECK(access_scope IN ('REPORTER_ONLY','AGREEMENT_PARTIES'));
ALTER TABLE trust_incidents ADD COLUMN target_agreement_status_snapshot TEXT CHECK(target_agreement_status_snapshot IN ('ACCEPTED','CANCELLED','COMPLETED'));
ALTER TABLE trust_incident_access ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE trust_incident_resolutions ADD COLUMN operation_id TEXT;
ALTER TABLE trust_incident_resolutions ADD COLUMN incident_version INTEGER;
ALTER TABLE notifications_email_tasks ADD COLUMN delivery_mode TEXT CHECK(delivery_mode IN ('TEST','RESEND'));
ALTER TABLE notifications_email_tasks ADD COLUMN simulated_at INTEGER;
ALTER TABLE notifications_email_tasks ADD COLUMN lease_token TEXT;
ALTER TABLE notifications_email_tasks ADD COLUMN last_attempt_at INTEGER;
ALTER TABLE notifications_email_tasks ADD COLUMN first_attempt_at INTEGER;
ALTER TABLE catalog_categories ADD COLUMN lock_version INTEGER NOT NULL DEFAULT 1 CHECK(lock_version>=1);
ALTER TABLE catalog_categories ADD COLUMN created_at INTEGER;
ALTER TABLE catalog_categories ADD COLUMN updated_at INTEGER;
ALTER TABLE catalog_categories ADD COLUMN deactivated_at INTEGER;
ALTER TABLE administration_idempotency_keys ADD COLUMN actor_session_id TEXT REFERENCES users_sessions(id);
ALTER TABLE administration_idempotency_keys ADD COLUMN actor_auth_version INTEGER;
ALTER TABLE administration_idempotency_keys ADD COLUMN guard_json TEXT CHECK(guard_json IS NULL OR json_valid(guard_json));
ALTER TABLE administration_moderation_actions ADD COLUMN operation_id TEXT;

-- Fail ambiguous legacy data atomically. A deliberately impossible guard insert aborts the batch.
CREATE TRIGGER slice3_preflight BEFORE INSERT ON administration_idempotency_keys
WHEN NEW.operation='S3.PREFLIGHT' BEGIN SELECT RAISE(ABORT,'S3_LEGACY_AMBIGUOUS'); END;
INSERT INTO administration_idempotency_keys(actor_id,operation,request_key,request_hash,status_code,response_json,created_at)
SELECT id,'S3.PREFLIGHT','preflight','preflight',200,'{}',0 FROM users_accounts WHERE
 EXISTS(SELECT 1 FROM tutoring_availability a JOIN tutoring_availability b ON a.id<b.id AND a.tutor_id=b.tutor_id AND a.active=1 AND b.active=1 AND a.starts_at<b.ends_at AND b.starts_at<a.ends_at)
 OR EXISTS(SELECT 1 FROM tutoring_reschedules WHERE status='ACCEPTED' GROUP BY reservation_id HAVING count(*)>2)
 OR EXISTS(SELECT 1 FROM trust_incident_evidence GROUP BY incident_id HAVING count(*)>5)
 OR EXISTS(SELECT 1 FROM trust_incident_evidence GROUP BY media_id HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM trust_incident_evidence e JOIN media_objects m ON m.id=e.media_id WHERE m.context<>'INCIDENT' OR m.visibility<>'PRIVATE' OR m.state<>'CLAIMED' OR m.claimed_entity_id<>e.incident_id OR m.owner_id<>e.added_by OR m.size_bytes NOT BETWEEN 1 AND 5000000 OR m.content_type NOT IN ('image/jpeg','image/png','image/webp','application/pdf'))
 OR EXISTS(SELECT 1 FROM trust_incidents i WHERE i.status='RESOLVED' AND NOT EXISTS(SELECT 1 FROM trust_incident_resolutions r WHERE r.incident_id=i.id)) LIMIT 1;
DROP TRIGGER slice3_preflight;
UPDATE tutoring_reservations SET reschedule_count=(SELECT count(*) FROM tutoring_reschedules s WHERE s.reservation_id=tutoring_reservations.id AND s.status='ACCEPTED');
CREATE UNIQUE INDEX trust_evidence_media_once ON trust_incident_evidence(media_id);
CREATE UNIQUE INDEX trust_resolution_operation ON trust_incident_resolutions(operation_id) WHERE operation_id IS NOT NULL;
CREATE UNIQUE INDEX administration_moderation_operation ON administration_moderation_actions(operation_id) WHERE operation_id IS NOT NULL;
CREATE INDEX tutoring_availability_active ON tutoring_availability(tutor_id,active,starts_at,ends_at);
CREATE INDEX trust_incident_agreement_status ON trust_incidents(target_agreement_id,status,created_at);
CREATE INDEX trust_access_admin ON trust_incident_access(user_id,revoked_at,incident_id);
CREATE INDEX email_mode_due ON notifications_email_tasks(delivery_mode,status,next_attempt_at);
CREATE TRIGGER tutoring_availability_insert BEFORE INSERT ON tutoring_availability
WHEN NEW.active=1 AND EXISTS(SELECT 1 FROM tutoring_availability a WHERE a.tutor_id=NEW.tutor_id AND a.active=1 AND a.starts_at<NEW.ends_at AND NEW.starts_at<a.ends_at)
BEGIN SELECT RAISE(ABORT,'AVAILABILITY_OVERLAP'); END;
CREATE TRIGGER tutoring_availability_update BEFORE UPDATE ON tutoring_availability
WHEN (NEW.active=1 AND EXISTS(SELECT 1 FROM tutoring_availability a WHERE a.id<>NEW.id AND a.tutor_id=NEW.tutor_id AND a.active=1 AND a.starts_at<NEW.ends_at AND NEW.starts_at<a.ends_at))
 OR EXISTS(SELECT 1 FROM tutoring_reservations r WHERE r.availability_id=NEW.id AND r.status='CONFIRMED' AND (NEW.active=0 OR r.starts_at<NEW.starts_at OR r.ends_at>NEW.ends_at))
BEGIN SELECT RAISE(ABORT,'AVAILABILITY_CONFLICT'); END;
CREATE TRIGGER trust_evidence_private BEFORE INSERT ON trust_incident_evidence
WHEN (SELECT count(*) FROM trust_incident_evidence WHERE incident_id=NEW.incident_id)>=5
 OR NOT EXISTS(SELECT 1 FROM trust_incidents i JOIN media_objects m ON m.id=NEW.media_id WHERE i.id=NEW.incident_id AND i.status IN ('OPEN','IN_REVIEW') AND i.reporter_id=NEW.added_by AND m.owner_id=NEW.added_by AND m.context='INCIDENT' AND m.visibility='PRIVATE' AND m.state='CLAIMED' AND m.claimed_entity_id=i.id AND m.size_bytes BETWEEN 1 AND 5000000 AND m.content_type IN ('image/jpeg','image/png','image/webp','application/pdf'))
BEGIN SELECT RAISE(ABORT,'INCIDENT_EVIDENCE_INVALID'); END;
CREATE TRIGGER trust_resolution_no_update BEFORE UPDATE ON trust_incident_resolutions BEGIN SELECT RAISE(ABORT,'RESOLUTION_IMMUTABLE'); END;
CREATE TRIGGER trust_resolution_no_delete BEFORE DELETE ON trust_incident_resolutions BEGIN SELECT RAISE(ABORT,'RESOLUTION_IMMUTABLE'); END;
CREATE TRIGGER trust_review_no_update BEFORE UPDATE ON trust_reviews BEGIN SELECT RAISE(ABORT,'REVIEW_IMMUTABLE'); END;
CREATE TRIGGER trust_review_no_delete BEFORE DELETE ON trust_reviews BEGIN SELECT RAISE(ABORT,'REVIEW_IMMUTABLE'); END;
CREATE TRIGGER slice3_actor_guard BEFORE INSERT ON administration_idempotency_keys
WHEN NEW.operation LIKE 'S3.%' AND (
 NEW.actor_session_id IS NULL OR NEW.actor_auth_version IS NULL OR NEW.guard_json IS NULL OR
 NOT EXISTS(SELECT 1 FROM users_accounts a JOIN users_sessions s ON s.user_id=a.id WHERE a.id=NEW.actor_id AND a.enabled=1 AND a.verified_at IS NOT NULL AND a.auth_version=NEW.actor_auth_version AND s.id=NEW.actor_session_id AND s.auth_version=a.auth_version AND s.revoked_at IS NULL AND s.expires_at>NEW.created_at AND (json_extract(NEW.guard_json,'$.admin')=0 OR (a.role='ADMIN' AND s.mfa_verified_at IS NOT NULL)))
) BEGIN SELECT RAISE(ABORT,'S3_ACTOR_INVALID'); END;
CREATE TRIGGER slice3_cas_guard BEFORE INSERT ON administration_idempotency_keys WHEN NEW.operation LIKE 'S3.%' AND EXISTS(SELECT 1 FROM json_each(NEW.guard_json,'$.locks') j WHERE NOT ((json_extract(j.value,'$.kind')='offer' AND COALESCE((SELECT lock_version FROM tutoring_offers WHERE listing_id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='availability' AND COALESCE((SELECT lock_version FROM tutoring_availability WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='reservation' AND COALESCE((SELECT version FROM tutoring_reservations WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='reschedule' AND COALESCE((SELECT lock_version FROM tutoring_reschedules WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='incident' AND COALESCE((SELECT lock_version FROM trust_incidents WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='category' AND COALESCE((SELECT lock_version FROM catalog_categories WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='listing' AND COALESCE((SELECT version FROM catalog_listings WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='account' AND COALESCE((SELECT auth_version FROM users_accounts WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='agreement' AND COALESCE((SELECT lock_version FROM agreements_agreements WHERE id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')) OR (json_extract(j.value,'$.kind')='sessionAccess' AND COALESCE((SELECT lock_version FROM tutoring_session_access WHERE reservation_id=json_extract(j.value,'$.id')),0)=json_extract(j.value,'$.version')))) BEGIN SELECT RAISE(ABORT,'S3_VERSION_CONFLICT'); END;

CREATE TRIGGER slice3_incident_resolution_guard BEFORE INSERT ON trust_incident_resolutions
WHEN NEW.operation_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM trust_incidents i JOIN trust_incident_access x ON x.incident_id=i.id JOIN users_accounts u ON u.id=x.user_id WHERE i.id=NEW.incident_id AND i.status='IN_REVIEW' AND i.lock_version=NEW.incident_version AND x.user_id=NEW.admin_id AND x.revoked_at IS NULL AND length(trim(x.justification))>0 AND u.role='ADMIN' AND u.enabled=1)
BEGIN SELECT RAISE(ABORT,'INCIDENT_RESOLUTION_INVALID'); END;
CREATE TRIGGER slice3_reservation_slot_insert BEFORE INSERT ON tutoring_reservations
WHEN NEW.agreement_version IS NOT NULL AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN agreements_versions v ON v.agreement_id=a.id AND v.version=a.current_version JOIN tutoring_availability av ON av.id=NEW.availability_id WHERE a.id=NEW.agreement_id AND a.status='ACCEPTED' AND a.current_version=NEW.agreement_version AND a.buyer_id=NEW.student_id AND a.seller_id=NEW.tutor_id AND v.tutoring_starts_at=NEW.starts_at AND v.tutoring_ends_at=NEW.ends_at AND v.tutoring_modality=NEW.modality AND av.tutor_id=NEW.tutor_id AND av.active=1 AND av.starts_at<=NEW.starts_at AND av.ends_at>=NEW.ends_at)
BEGIN SELECT RAISE(ABORT,'RESERVATION_SLOT_INVALID'); END;
CREATE TRIGGER slice3_reschedule_guard BEFORE UPDATE OF status ON tutoring_reschedules
WHEN NEW.status='ACCEPTED' AND (OLD.status<>'PROPOSED' OR NEW.resolved_by=NEW.proposed_by OR NOT EXISTS(SELECT 1 FROM tutoring_reservations r WHERE r.id=NEW.reservation_id AND r.status='CONFIRMED' AND NEW.created_at<=NEW.previous_starts_at-43200 AND r.reschedule_count<=2 AND NEW.ends_at-NEW.starts_at=NEW.previous_ends_at-NEW.previous_starts_at AND NEW.resolved_by IN(r.tutor_id,r.student_id)))
BEGIN SELECT RAISE(ABORT,'RESCHEDULE_CONSENT_INVALID'); END;
CREATE TRIGGER slice3_reservation_slot_update BEFORE UPDATE OF starts_at,ends_at,availability_id ON tutoring_reservations
WHEN NEW.agreement_version IS NOT NULL AND (NEW.ends_at-NEW.starts_at<>OLD.ends_at-OLD.starts_at OR NEW.reschedule_count<>OLD.reschedule_count+1 OR NOT EXISTS(SELECT 1 FROM tutoring_availability av WHERE av.id=NEW.availability_id AND av.active=1 AND av.tutor_id=NEW.tutor_id AND av.starts_at<=NEW.starts_at AND av.ends_at>=NEW.ends_at))
BEGIN SELECT RAISE(ABORT,'RESCHEDULE_SLOT_INVALID'); END;
CREATE TRIGGER slice3_lock_owner_guard BEFORE INSERT ON administration_idempotency_keys
WHEN NEW.operation LIKE 'S3.%' AND (
 (NEW.operation IN ('S3.updateAvailability','S3.deactivateAvailability') AND EXISTS(SELECT 1 FROM json_each(NEW.guard_json,'$.locks') j JOIN tutoring_availability av ON av.id=json_extract(j.value,'$.id') WHERE json_extract(j.value,'$.kind')='availability' AND av.tutor_id<>NEW.actor_id))
 OR (NEW.operation='S3.upsertTutoringOffer' AND NOT EXISTS(SELECT 1 FROM catalog_listings l WHERE l.id=json_extract(NEW.guard_json,'$.resourceId') AND l.owner_id=NEW.actor_id AND l.restricted=0 AND l.status='AVAILABLE' AND l.service_kind='TUTORING'))
 OR (NEW.operation='S3.resolveIncident' AND NOT EXISTS(SELECT 1 FROM trust_incident_access x WHERE x.incident_id=json_extract(NEW.guard_json,'$.resourceId') AND x.user_id=NEW.actor_id AND x.revoked_at IS NULL AND length(trim(x.justification))>0))
) BEGIN SELECT RAISE(ABORT,'S3_AUTHORIZATION_CONFLICT'); END;

CREATE TRIGGER slice3_operation_allowlist BEFORE INSERT ON administration_idempotency_keys WHEN NEW.operation LIKE 'S3.%' AND NEW.operation NOT IN ('S3.upsertTutoringOffer','S3.createAvailability','S3.updateAvailability','S3.deactivateAvailability','S3.createAcceptedAgreementReservation','S3.confirmPaidReservation','S3.setSessionAccess','S3.proposeReschedule','S3.decideReschedule','S3.submitCompletedAgreementReview','S3.createIncident','S3.attachPrivateIncidentEvidence','S3.assignIncidentReviewer','S3.revokeIncidentReviewer','S3.startIncidentReview','S3.resolveIncident','S3.readOwnNotification','S3.readAllOwnNotifications','S3.moderateListing','S3.moderateStudentAccount','S3.createCategory','S3.updateCategory','S3.deactivateCategory','S3.retryFailedEmailTask','S3.exportOperationalXlsx') BEGIN SELECT RAISE(ABORT,'S3_OPERATION_INVALID'); END;

CREATE TRIGGER slice3_request_selection BEFORE INSERT ON agreements_requests
WHEN (NEW.tutoring_availability_id IS NOT NULL)+(NEW.tutoring_starts_at IS NOT NULL)+(NEW.tutoring_ends_at IS NOT NULL)+(NEW.tutoring_modality IS NOT NULL) NOT IN (0,4)
 OR (NEW.tutoring_availability_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM tutoring_availability av JOIN tutoring_offers o ON o.tutor_id=av.tutor_id WHERE av.id=NEW.tutoring_availability_id AND o.listing_id=NEW.listing_id AND av.active=1 AND av.starts_at<=NEW.tutoring_starts_at AND av.ends_at>=NEW.tutoring_ends_at AND NEW.tutoring_ends_at-NEW.tutoring_starts_at=o.duration_minutes*60 AND o.school_id IS NOT NULL AND EXISTS(SELECT 1 FROM json_each(o.allowed_modalities_json) j WHERE j.value=NEW.tutoring_modality)))
BEGIN SELECT RAISE(ABORT,'TUTORING_SELECTION_INVALID'); END;
CREATE TRIGGER slice3_version_terms BEFORE INSERT ON agreements_versions
WHEN (NEW.tutoring_availability_id IS NOT NULL)+(NEW.tutoring_starts_at IS NOT NULL)+(NEW.tutoring_ends_at IS NOT NULL)+(NEW.tutoring_modality IS NOT NULL)+(NEW.tutoring_duration_minutes IS NOT NULL) NOT IN (0,5)
 OR (NEW.tutoring_availability_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM agreements_agreements a JOIN tutoring_offers o ON o.listing_id=a.listing_id JOIN tutoring_availability av ON av.tutor_id=o.tutor_id WHERE a.id=NEW.agreement_id AND av.id=NEW.tutoring_availability_id AND av.active=1 AND av.starts_at<=NEW.tutoring_starts_at AND av.ends_at>=NEW.tutoring_ends_at AND NEW.tutoring_duration_minutes=o.duration_minutes AND NEW.tutoring_ends_at-NEW.tutoring_starts_at=o.duration_minutes*60 AND EXISTS(SELECT 1 FROM json_each(o.allowed_modalities_json) j WHERE j.value=NEW.tutoring_modality)))
BEGIN SELECT RAISE(ABORT,'TUTORING_TERMS_INVALID'); END;
CREATE TRIGGER slice3_export_revision BEFORE INSERT ON administration_idempotency_keys
WHEN NEW.operation='S3.exportOperationalXlsx' AND json_extract(NEW.guard_json,'$.revision') IS NOT NULL AND json_extract(NEW.guard_json,'$.revision')<>(SELECT COALESCE(max(rowid),0) FROM administration_audit_entries WHERE action NOT IN ('REPORT_EXPORTED','INCIDENT_EVIDENCE_READ','SESSION_ACCESS_READ'))
BEGIN SELECT RAISE(ABORT,'REPORT_CHANGED'); END;

-- Query and concurrency indexes, with no duplicate cache invalidations from 0002.
CREATE INDEX tutoring_offer_school_course ON tutoring_offers(school_id,course,listing_id);
CREATE INDEX tutoring_reservation_availability ON tutoring_reservations(availability_id,status);
CREATE UNIQUE INDEX tutoring_one_proposed_reschedule ON tutoring_reschedules(reservation_id) WHERE status='PROPOSED';
CREATE INDEX tutoring_reschedule_history ON tutoring_reschedules(reservation_id,created_at,id);
CREATE INDEX trust_evidence_history ON trust_incident_evidence(incident_id,created_at,media_id);
CREATE INDEX trust_incident_queue ON trust_incidents(status,created_at,id);
CREATE INDEX notifications_recipient_created ON notifications_notifications(user_id,created_at DESC,id DESC);
CREATE INDEX notifications_unread_created ON notifications_notifications(user_id,created_at,id) WHERE read_at IS NULL;
CREATE INDEX notifications_email_lease_token ON notifications_email_tasks(lease_token) WHERE lease_token IS NOT NULL;
CREATE INDEX administration_operation_created ON administration_idempotency_keys(operation,created_at);
CREATE INDEX administration_audit_action_created ON administration_audit_entries(action,created_at,id);
UPDATE tutoring_reservations SET updated_at=created_at WHERE updated_at IS NULL;
UPDATE trust_incidents SET updated_at=created_at WHERE updated_at IS NULL;
CREATE TRIGGER tutoring_offer_cache_insert AFTER INSERT ON tutoring_offers BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER tutoring_offer_cache_update AFTER UPDATE ON tutoring_offers BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;
CREATE TRIGGER trust_evidence_no_update BEFORE UPDATE ON trust_incident_evidence BEGIN SELECT RAISE(ABORT,'EVIDENCE_IMMUTABLE'); END;
CREATE TRIGGER trust_evidence_no_delete BEFORE DELETE ON trust_incident_evidence BEGIN SELECT RAISE(ABORT,'EVIDENCE_IMMUTABLE'); END;
CREATE TRIGGER notifications_read_monotonic BEFORE UPDATE OF read_at ON notifications_notifications WHEN OLD.read_at IS NOT NULL AND (NEW.read_at IS NULL OR NEW.read_at<OLD.read_at) BEGIN SELECT RAISE(ABORT,'NOTIFICATION_READ_IMMUTABLE'); END;
CREATE TRIGGER slice3_tutoring_acceptance_guard BEFORE INSERT ON agreements_acceptances
WHEN EXISTS(SELECT 1 FROM agreements_versions v WHERE v.agreement_id=NEW.agreement_id AND v.version=NEW.version AND v.tutoring_availability_id IS NOT NULL AND (v.tutoring_starts_at<=NEW.accepted_at OR NOT EXISTS(SELECT 1 FROM tutoring_availability av WHERE av.id=v.tutoring_availability_id AND av.active=1 AND av.starts_at<=v.tutoring_starts_at AND av.ends_at>=v.tutoring_ends_at)))
BEGIN SELECT RAISE(ABORT,'TUTORING_TERMS_INVALID'); END;
