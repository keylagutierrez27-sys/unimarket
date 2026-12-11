import type { S3Command } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1UserModeration {
  constructor(private db: Database) {}
  async build(c: S3Command) {
    const d = c.data,
      q = (s: string, ...v: (string | number | null)[]) => sql(this.db, s, ...v),
      s = (k: string) => String(d[k] ?? '');
    const rows: D1PreparedStatement[] = [];
    switch (c.operation) {
      case 'moderateStudentAccount':
        rows.push(
          q(
            'UPDATE users_accounts SET enabled=?,auth_version=auth_version+1,updated_at=? WHERE id=?',
            d.action === 'RESTRICT' ? 0 : 1,
            c.now,
            c.id,
          ),
          q(
            'UPDATE users_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',
            c.now,
            c.id,
          ),
        );
        break;
    }
    return rows;
  }
}
