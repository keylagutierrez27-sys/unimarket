import type { EvidenceReadAudit } from '../application/evidence-read-audit';
import { sql, type Database } from '../../../platform/d1';
export class D1EvidenceReadAudit implements EvidenceReadAudit {
  constructor(
    private db: Database,
    private id: () => string,
  ) {}
  async read(actorId: string, agreementId: string, mediaId: string, now: number) {
    await sql(
      this.db,
      "INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,metadata_json,created_at) VALUES(?,?,'READ_EVIDENCE','AGREEMENT',?,?,?)",
      this.id(),
      actorId,
      agreementId,
      JSON.stringify({ mediaId }),
      now,
    ).run();
  }
}
