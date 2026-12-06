-- Public read contract owned by users; catalog never reads account credentials.
CREATE VIEW users_public_catalog_profiles AS
SELECT p.user_id,p.school_id,s.faculty_id FROM users_profiles p
JOIN users_accounts a ON a.id=p.user_id
LEFT JOIN users_schools s ON s.id=p.school_id
WHERE a.enabled=1 AND a.verified_at IS NOT NULL;
