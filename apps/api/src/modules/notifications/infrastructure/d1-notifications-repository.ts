import type { Input, Row } from '../../../platform/application/slice3-operation-ports';
import type { Actor } from '../../../platform/domain/actor';
import { sql, type Database } from '../../../platform/d1';
import { iso, page } from '../../../platform/infrastructure/d1-slice3-repository';
export class D1NotificationsRepository {
  constructor(private db: Database) {}
  async list(view: string, a: Actor | null, p: Record<string, string>, q: Input): Promise<unknown> {
    if (view === 'getUnreadCount')
      return await sql(
        this.db,
        'SELECT count(*) AS count FROM notifications_notifications WHERE user_id=? AND read_at IS NULL',
        a!.id,
      ).first();
    if (view !== 'listOwnNotifications') return;
    const rows = (
      await sql(
        this.db,
        "SELECT * FROM notifications_notifications WHERE user_id=? AND (?='all' OR (?='unread' AND read_at IS NULL) OR (?='read' AND read_at IS NOT NULL)) ORDER BY created_at DESC,id",
        a!.id,
        String(q.read ?? 'all'),
        String(q.read ?? 'all'),
        String(q.read ?? 'all'),
      ).all<Row>()
    ).results;
    return page(
      rows.map((r) => ({
        id: r.id,
        eventType: r.type,
        title: 'UniMarket: ' + String(r.type).replaceAll('_', ' '),
        targetPath: r.target_path,
        createdAt: iso(r.created_at),
        readAt: iso(r.read_at),
      })),
      q,
    );
  }
}
