export const usersSlice3Projections: Record<string, string> = {
  school: 'SELECT * FROM users_schools WHERE id=?',
  account: 'SELECT id,role,enabled,verified_at,auth_version FROM users_accounts WHERE id=?',
};
