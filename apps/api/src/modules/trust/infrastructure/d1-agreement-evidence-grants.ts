import type { AgreementEvidenceGrantReader } from '../application/agreement-evidence-grant-reader';
import { sql, type Database } from '../../../platform/d1';
export class D1AgreementEvidenceGrants implements AgreementEvidenceGrantReader {
  constructor(private db: Database) {}
  async hasCurrentGrant(adminId: string, agreementId: string) {
    return !!(await sql(
      this.db,
      "SELECT x.user_id FROM trust_incident_access x JOIN trust_incidents i ON i.id=x.incident_id JOIN users_accounts a ON a.id=x.user_id WHERE x.user_id=? AND i.target_agreement_id=? AND x.revoked_at IS NULL AND length(trim(x.justification))>0 AND a.role='ADMIN' AND a.enabled=1 AND a.verified_at IS NOT NULL LIMIT 1",
      adminId,
      agreementId,
    ).first());
  }
}
