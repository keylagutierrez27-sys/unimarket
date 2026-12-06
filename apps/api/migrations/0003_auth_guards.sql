CREATE TABLE users_mfa_consumptions (
 challenge_id TEXT PRIMARY KEY REFERENCES users_mfa_challenges(id),
 user_id TEXT NOT NULL REFERENCES users_accounts(id),
 step INTEGER NOT NULL, consumed_at INTEGER NOT NULL
);
CREATE TRIGGER users_mfa_claim BEFORE INSERT ON users_mfa_consumptions
WHEN NOT EXISTS (
 SELECT 1 FROM users_mfa_challenges c JOIN users_mfa_credentials m ON m.user_id=c.user_id
 JOIN users_accounts a ON a.id=c.user_id
 WHERE c.id=NEW.challenge_id AND c.user_id=NEW.user_id AND c.consumed_at IS NULL
 AND c.expires_at>NEW.consumed_at AND c.attempts<=5 AND c.attempts>=1
 AND a.role='ADMIN' AND a.enabled=1 AND a.verified_at IS NOT NULL
 AND (m.last_accepted_step IS NULL OR m.last_accepted_step<NEW.step)
) BEGIN SELECT RAISE(ABORT,'MFA_CLAIM_INVALID'); END;
CREATE TRIGGER users_mfa_mark AFTER INSERT ON users_mfa_consumptions BEGIN
 UPDATE users_mfa_challenges SET consumed_at=NEW.consumed_at WHERE id=NEW.challenge_id;
 UPDATE users_mfa_credentials SET last_accepted_step=NEW.step WHERE user_id=NEW.user_id;
END;
CREATE TRIGGER users_session_eligible BEFORE INSERT ON users_sessions
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a WHERE a.id=NEW.user_id AND a.enabled=1
 AND a.verified_at IS NOT NULL AND a.auth_version=NEW.auth_version
 AND (a.role='STUDENT' OR NEW.mfa_verified_at IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'SESSION_ACCOUNT_INVALID'); END;
