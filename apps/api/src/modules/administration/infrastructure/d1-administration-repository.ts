import type { Input, Row } from '../../../platform/application/slice3-operation-ports';
import type { Actor } from '../../../platform/domain/actor';
import { sql, type Database } from '../../../platform/d1';
import { iso, page } from '../../../platform/infrastructure/d1-slice3-repository';
export class D1AdministrationRepository {
  constructor(private db: Database) {}
  async list(view: string, a: Actor | null, p: Record<string, string>, q: Input): Promise<unknown> {
    const all = async (query: string, ...v: (string | number | null)[]) =>
      (await sql(this.db, query, ...v).all<Row>()).results;
    if (view === 'listModerationListings') {
      const rows = await all(
        "SELECT * FROM catalog_listings WHERE (? IS NULL OR search_text LIKE '%'||?||'%') AND (? IS NULL OR restricted=?) ORDER BY created_at DESC",
        (q.q as string) ?? null,
        (q.q as string) ?? null,
        q.restricted === undefined ? null : q.restricted ? 1 : 0,
        q.restricted ? 1 : 0,
      );
      return page(
        rows.map((r) => ({
          id: r.id,
          title: r.title,
          ownerId: r.owner_id,
          categoryId: r.category_id,
          status: r.status,
          restricted: !!r.restricted,
          version: r.version,
        })),
        q,
      );
    }
    if (view === 'listModerationUsers') {
      const rows = await all(
        "SELECT a.id,a.role,a.enabled,a.verified_at,a.auth_version,p.display_name FROM users_accounts a JOIN users_profiles p ON p.user_id=a.id WHERE (? IS NULL OR p.display_name LIKE '%'||?||'%') AND (? IS NULL OR a.enabled=?) ORDER BY a.created_at DESC",
        (q.q as string) ?? null,
        (q.q as string) ?? null,
        q.enabled === undefined ? null : q.enabled ? 1 : 0,
        q.enabled ? 1 : 0,
      );
      return page(
        rows.map((r) => ({
          id: r.id,
          displayName: r.display_name,
          role: r.role,
          enabled: !!r.enabled,
          emailVerified: r.verified_at !== null,
          authVersion: r.auth_version,
          version: r.auth_version,
        })),
        q,
      );
    }
    if (view === 'listAdminCategories') {
      const rows = await all('SELECT * FROM catalog_categories ORDER BY name');
      return {
        items: rows.map((r) => ({
          id: r.id,
          name: r.name,
          listingType: r.listing_type,
          active: !!r.active,
          version: r.lock_version,
          slug: r.slug,
        })),
      };
    }
    if (view === 'listAuditEntries') {
      const rows = await all(
        "SELECT id,actor_id,action,entity_type,entity_id,created_at,json_extract(metadata_json,'$.reason') AS reason,json_extract(metadata_json,'$.result') AS result FROM administration_audit_entries WHERE (? IS NULL OR actor_id=?) AND (? IS NULL OR action=?) AND created_at>=? AND created_at<? ORDER BY created_at DESC,rowid DESC",
        (q.actorId as string) ?? null,
        (q.actorId as string) ?? null,
        (q.action as string) ?? null,
        (q.action as string) ?? null,
        Math.floor(Date.parse(String(q.from)) / 1000),
        Math.floor(Date.parse(String(q.to)) / 1000),
      );
      return page(
        rows.map((r) => ({
          id: r.id,
          actorId: r.actor_id,
          action: r.action,
          entityType: r.entity_type,
          entityId: r.entity_id,
          createdAt: iso(r.created_at),
          reason: r.reason,
          result: r.result,
        })),
        q,
      );
    }
    if (view === 'listEmailTaskMetadata') {
      const rows = await all(
        "SELECT t.id,e.event_type,t.template,t.status,t.delivery_mode,t.attempts,t.next_attempt_at,t.simulated_at,t.last_error_code FROM notifications_email_tasks t JOIN notifications_events e ON e.id=t.event_id WHERE (? IS NULL OR t.status=?) AND (? IS NULL OR COALESCE(t.delivery_mode,'LEGACY_UNKNOWN')=?) ORDER BY t.created_at DESC",
        (q.status as string) ?? null,
        (q.status as string) ?? null,
        (q.mode as string) ?? null,
        (q.mode as string) ?? null,
      );
      return page(
        rows.map((r) => ({
          id: r.id,
          eventType: r.event_type,
          template: r.template,
          status: r.status,
          deliveryMode: r.delivery_mode ?? 'LEGACY_UNKNOWN',
          attempts: r.attempts,
          nextAttemptAt: iso(r.next_attempt_at),
          simulatedAt: iso(r.simulated_at),
          lastErrorCode: r.last_error_code,
        })),
        q,
      );
    }
  }
}
