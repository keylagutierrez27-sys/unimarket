-- Activate legacy institutional STUDENT accounts without unsuspending disabled accounts.
-- verified_at is the existing activation timestamp (no duplicate email_verified_at column).
UPDATE users_accounts SET verified_at=unixepoch(),updated_at=unixepoch()
WHERE verified_at IS NULL AND enabled=1 AND role='STUDENT'
 AND lower(email) LIKE '%@unsch.edu.pe' AND length(email)-length(replace(email,'@',''))=1;
-- Invalidate superseded activation tokens and stop unnecessary legacy verification emails.
UPDATE users_auth_tokens SET invalidated_at=unixepoch()
WHERE purpose='VERIFY_EMAIL' AND consumed_at IS NULL AND invalidated_at IS NULL
 AND user_id IN (SELECT id FROM users_accounts WHERE verified_at IS NOT NULL);
UPDATE notifications_email_tasks SET status='FAILED',last_error_code='VERIFICATION_NOT_REQUIRED',next_attempt_at=253402300799,lease_until=NULL,lease_token=NULL
WHERE template='VERIFY_EMAIL' AND status IN ('PENDING','FAILED')
 AND user_id IN (SELECT id FROM users_accounts WHERE verified_at IS NOT NULL);
CREATE TRIGGER tutoring_offer_cache_delete AFTER DELETE ON tutoring_offers BEGIN UPDATE catalog_cache_state SET revision=revision+1 WHERE id=1; END;
