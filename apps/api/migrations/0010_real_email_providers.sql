-- Preserve the encrypted outbox, leases, attempts and provider IDs while adding Brevo.
CREATE TABLE notifications_email_tasks_next (
 id TEXT PRIMARY KEY,
 event_id TEXT NOT NULL REFERENCES notifications_events(id),
 user_id TEXT NOT NULL REFERENCES users_accounts(id),
 template TEXT NOT NULL,
 encrypted_payload TEXT NOT NULL,
 key_version TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','SENDING','SENT','FAILED')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at INTEGER NOT NULL,
 lease_until INTEGER,
 provider_message_id TEXT,
 last_error_code TEXT,
 created_at INTEGER NOT NULL,
 sent_at INTEGER,
 delivery_mode TEXT CHECK(delivery_mode IN ('TEST','RESEND','BREVO')),
 simulated_at INTEGER,
 lease_token TEXT,
 last_attempt_at INTEGER,
 first_attempt_at INTEGER,
 UNIQUE(event_id,user_id,template)
);
INSERT INTO notifications_email_tasks_next (id,event_id,user_id,template,encrypted_payload,key_version,status,attempts,next_attempt_at,lease_until,provider_message_id,last_error_code,created_at,sent_at,delivery_mode,simulated_at,lease_token,last_attempt_at,first_attempt_at) SELECT id,event_id,user_id,template,encrypted_payload,key_version,status,attempts,next_attempt_at,lease_until,provider_message_id,last_error_code,created_at,sent_at,delivery_mode,simulated_at,lease_token,last_attempt_at,first_attempt_at FROM notifications_email_tasks;
DROP TABLE notifications_email_tasks;
ALTER TABLE notifications_email_tasks_next RENAME TO notifications_email_tasks;
CREATE INDEX notifications_email_due_idx ON notifications_email_tasks(status,next_attempt_at,lease_until);
CREATE INDEX email_mode_due ON notifications_email_tasks(delivery_mode,status,next_attempt_at);
CREATE INDEX notifications_email_lease_token ON notifications_email_tasks(lease_token) WHERE lease_token IS NOT NULL;
