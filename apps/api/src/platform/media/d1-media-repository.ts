import type { MediaRepository, MediaRecord } from '../application/media-ports';
import { sql, type Database } from '../d1';
import { AppError } from '../application/errors';
import { conflict } from '../domain/errors';
interface Row {
  id: string;
  owner_id: string;
  object_key: string;
  context: 'PROFILE' | 'LISTING';
  content_type: string;
  size_bytes: number;
  state: MediaRecord['state'];
}
const record = (r: Row | null): MediaRecord | null =>
  r && {
    id: r.id,
    ownerId: r.owner_id,
    objectKey: r.object_key,
    purpose: r.context,
    mime: r.content_type,
    size: r.size_bytes,
    state: r.state,
  };
export class D1MediaRepository implements MediaRepository {
  constructor(private db: Database) {}
  async stage(r: MediaRecord, hash: string, now: number) {
    const result = await sql(
      this.db,
      'INSERT INTO media_objects(id,owner_id,object_key,context,content_type,size_bytes,sha256,created_at) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM users_accounts WHERE id=? AND enabled=1 AND verified_at IS NOT NULL)',
      r.id,
      r.ownerId,
      r.objectKey,
      r.purpose,
      r.mime,
      r.size,
      hash,
      now,
      r.ownerId,
    ).run();
    if (!result.meta.changes) throw new AppError(403, 'FORBIDDEN', 'Cuenta no habilitada');
  }
  async owned(id: string, owner: string) {
    return record(
      await sql(
        this.db,
        "SELECT * FROM media_objects WHERE id=? AND owner_id=? AND context IN ('PROFILE','LISTING')",
        id,
        owner,
      ).first<Row>(),
    );
  }
  async publicRecord(id: string) {
    return record(
      await sql(
        this.db,
        `SELECT m.* FROM media_objects m WHERE m.id=? AND m.state='CLAIMED' AND (
 (m.context='PROFILE' AND EXISTS(SELECT 1 FROM users_profiles p JOIN users_public_catalog_profiles u ON u.user_id=p.user_id WHERE p.photo_id=m.id)) OR
 (m.context='LISTING' AND EXISTS(SELECT 1 FROM catalog_listing_images i JOIN catalog_listings l ON l.id=i.listing_id JOIN users_public_catalog_profiles u ON u.user_id=l.owner_id JOIN catalog_categories c ON c.id=l.category_id WHERE i.media_id=m.id AND l.status='AVAILABLE' AND l.restricted=0 AND c.active=1)))`,
        id,
      ).first<Row>(),
    );
  }
  async abandon(id: string, owner: string, now: number) {
    const result = await sql(
      this.db,
      "UPDATE media_objects SET state='ABANDONED',abandoned_at=? WHERE id=? AND owner_id=? AND state='STAGED'",
      now,
      id,
      owner,
    ).run();
    if (!result.meta.changes) conflict('El archivo cambió');
  }
}
