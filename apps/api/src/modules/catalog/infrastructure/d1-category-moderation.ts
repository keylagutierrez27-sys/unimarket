import type { S3Command } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1CategoryModeration {
  constructor(private db: Database) {}
  async build(c: S3Command) {
    const d = c.data,
      q = (s: string, ...v: (string | number | null)[]) => sql(this.db, s, ...v),
      s = (k: string) => String(d[k] ?? '');
    const rows: D1PreparedStatement[] = [];
    switch (c.operation) {
      case 'createCategory':
        rows.push(
          q(
            'INSERT INTO catalog_categories(id,slug,name,listing_type,created_at,updated_at) VALUES(?,?,?,?,?,?)',
            c.id,
            c.id,
            s('name'),
            s('listingType'),
            c.now,
            c.now,
          ),
        );
        break;
      case 'updateCategory':
        rows.push(
          q(
            'UPDATE catalog_categories SET name=?,active=?,updated_at=?,deactivated_at=?,lock_version=lock_version+1 WHERE id=?',
            s('name'),
            d.active ? 1 : 0,
            c.now,
            d.active ? null : c.now,
            c.id,
          ),
        );
        break;
      case 'deactivateCategory':
        rows.push(
          q(
            'UPDATE catalog_categories SET active=0,deactivated_at=?,updated_at=?,lock_version=lock_version+1 WHERE id=?',
            c.now,
            c.now,
            c.id,
          ),
        );
        break;
      case 'moderateListing':
        rows.push(
          q(
            'UPDATE catalog_listings SET restricted=?,version=version+1,updated_at=? WHERE id=?',
            d.action === 'RESTRICT' ? 1 : 0,
            c.now,
            c.id,
          ),
        );
        break;
    }
    return rows;
  }
}
