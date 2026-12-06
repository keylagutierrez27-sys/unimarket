import type { AuditWriter, AuditEntry } from '../application/audit-writer';
import { sql, type Database } from '../../../platform/d1';
export class D1AuditWriter implements AuditWriter {
  constructor(private db: Database) {}
  statement(entry: AuditEntry) {
    return sql(
      this.db,
      'INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?,?)',
      entry.id,
      entry.actorId,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.createdAt,
    );
  }
  async append(entry: AuditEntry) {
    await this.statement(entry).run();
  }
}
