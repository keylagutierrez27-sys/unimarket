export const trustSlice3Projections: Record<string, string> = {
  incident: 'SELECT * FROM trust_incidents WHERE id=?',
  evidence:
    'SELECT m.*,e.incident_id FROM media_objects m JOIN trust_incident_evidence e ON e.media_id=m.id WHERE m.id=?',
  evidenceCount: 'SELECT count(*) AS count FROM trust_incident_evidence WHERE incident_id=?',
  assignment:
    'SELECT * FROM trust_incident_access WHERE incident_id=substr(?,1,36) AND user_id=substr(?,38)',
};
