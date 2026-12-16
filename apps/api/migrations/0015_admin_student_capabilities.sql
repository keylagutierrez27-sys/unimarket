-- ADMIN with MFA retains personal student operations; ownership guards remain unchanged.
DROP TRIGGER slice2_actor_guard;
CREATE TRIGGER slice2_actor_guard BEFORE INSERT ON agreements_operation_guards
WHEN NOT EXISTS(SELECT 1 FROM users_accounts a JOIN users_sessions s ON s.user_id=a.id WHERE a.id=NEW.actor_id
 AND a.enabled=1 AND a.verified_at IS NOT NULL AND (a.role='STUDENT' OR (a.role='ADMIN' AND s.mfa_verified_at IS NOT NULL)) AND a.auth_version=NEW.actor_auth_version
 AND s.id=NEW.actor_session_id AND s.auth_version=a.auth_version AND s.revoked_at IS NULL AND s.expires_at>NEW.created_at)
BEGIN SELECT RAISE(ABORT,'OPERATION_ACTOR_INVALID'); END;
