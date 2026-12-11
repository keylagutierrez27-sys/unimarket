export const agreementsSlice3Projections: Record<string, string> = {
  agreement: 'SELECT * FROM agreements_agreements WHERE id=?',
  terms:
    'SELECT v.* FROM agreements_versions v JOIN agreements_agreements a ON a.id=v.agreement_id AND a.current_version=v.version WHERE a.id=?',
};
