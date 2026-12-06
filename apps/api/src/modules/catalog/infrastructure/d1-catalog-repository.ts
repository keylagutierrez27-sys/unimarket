import type {
  CatalogRepository,
  Category,
  StoredListing,
  ListingDto,
  PrivateListing,
  OwnQuery,
} from '../application/ports';
import type { ListingContent, ListingStatus } from '../domain/listing';
import { normalize, terms, type SearchCriteria } from '../domain/search-criteria';
import type { Actor } from '../../../platform/domain/actor';
import type { PublicUser } from '../../users/application/ports';
import {
  sql,
  batch,
  type AuditStatement,
  type Database,
  type SqlValue,
} from '../../../platform/d1';
import { AppError } from '../../../platform/application/errors';
import { notFound } from '../../../platform/domain/errors';
export interface PublicProfiles {
  publicProfiles(ids: string[]): Promise<Map<string, PublicUser>>;
}
interface Row {
  id: string;
  owner_id: string;
  type: 'PRODUCT' | 'SERVICE';
  category_id: string;
  title: string;
  description: string;
  price_kind: 'FIXED' | 'QUOTE';
  price_cents: number | null;
  condition: ListingContent['condition'] | null;
  service_kind: ListingContent['serviceKind'] | null;
  modality: ListingContent['modality'] | null;
  status: ListingStatus;
  restricted: number;
  version: number;
  created_at: number;
  updated_at: number;
  category_name: string;
}
const select =
  'SELECT l.*,c.name category_name FROM catalog_listings l JOIN catalog_categories c ON c.id=l.category_id';
const publicJoin =
  ' JOIN users_public_catalog_profiles u ON u.user_id=l.owner_id LEFT JOIN trust_reputation_summary r ON r.user_id=l.owner_id';
const visibility = "l.status='AVAILABLE' AND l.restricted=0 AND c.active=1";
export class D1CatalogRepository implements CatalogRepository {
  constructor(
    private db: Database,
    private profiles: PublicProfiles,
    private audit: AuditStatement,
  ) {}
  async categories(type?: 'PRODUCT' | 'SERVICE') {
    return (
      await sql(
        this.db,
        'SELECT id,name,listing_type listingType,slug FROM catalog_categories WHERE active=1' +
          (type ? ' AND listing_type=?' : '') +
          ' ORDER BY name',
        ...(type ? [type] : []),
      ).all<Category>()
    ).results;
  }
  async category(id: string) {
    return await sql(
      this.db,
      'SELECT id,name,listing_type listingType,slug FROM catalog_categories WHERE id=? AND active=1',
      id,
    ).first<Category>();
  }
  private async images(id: string) {
    return (
      await sql(
        this.db,
        'SELECT media_id id,position FROM catalog_listing_images WHERE listing_id=? ORDER BY position',
        id,
      ).all<{ id: string; position: number }>()
    ).results;
  }
  private content(r: Row, ids: string[]): ListingContent {
    return {
      type: r.type,
      title: r.title,
      description: r.description,
      categoryId: r.category_id,
      pricingMode: r.price_kind,
      priceCents: r.price_cents,
      imageIds: ids,
      ...(r.type === 'PRODUCT'
        ? { condition: r.condition! }
        : { serviceKind: r.service_kind!, modality: r.modality! }),
    };
  }
  private makeDto(
    r: Row,
    owner: PublicUser,
    images: { id: string; position: number }[],
  ): ListingDto {
    return {
      id: r.id,
      owner,
      type: r.type,
      title: r.title,
      description: r.description,
      category: { id: r.category_id, name: r.category_name, listingType: r.type },
      currency: 'PEN',
      status: r.status,
      images: images.map((i) => ({
        mediaId: i.id,
        position: i.position - 1,
        url: `/api/v1/media/${i.id}`,
      })),
      createdAt: new Date(r.created_at * 1000).toISOString(),
      updatedAt: new Date(r.updated_at * 1000).toISOString(),
      version: r.version,
      pricingMode: r.price_kind,
      priceCents: r.price_cents,
      ...(r.type === 'PRODUCT'
        ? { condition: r.condition! }
        : { serviceKind: r.service_kind!, modality: r.modality! }),
    };
  }
  private async dto(r: Row, owner: PublicUser) {
    return this.makeDto(r, owner, await this.images(r.id));
  }
  private async hydrate(rows: Row[], owners: Map<string, PublicUser>) {
    const result = new Map<string, ListingDto>();
    if (!rows.length) return result;
    const all = (
      await sql(
        this.db,
        `SELECT listing_id,media_id id,position FROM catalog_listing_images WHERE listing_id IN (${rows.map(() => '?').join(',')}) ORDER BY listing_id,position`,
        ...rows.map((r) => r.id),
      ).all<{ listing_id: string; id: string; position: number }>()
    ).results;
    const grouped = new Map<string, { id: string; position: number }[]>();
    for (const image of all) {
      const group = grouped.get(image.listing_id) ?? [];
      group.push(image);
      grouped.set(image.listing_id, group);
    }
    for (const row of rows) {
      const owner = owners.get(row.owner_id);
      if (owner) result.set(row.id, this.makeDto(row, owner, grouped.get(row.id) ?? []));
    }
    return result;
  }
  async search(q: SearchCriteria) {
    const where = [visibility],
      values: SqlValue[] = [];
    for (const term of terms(q.q)) {
      where.push('instr(l.search_text,?)>0');
      values.push(term);
    }
    for (const [field, value] of [
      ['l.type', q.type],
      ['l.category_id', q.categoryId],
      ['u.faculty_id', q.facultyId],
    ] as const)
      if (value !== undefined) {
        where.push(field + '=?');
        values.push(value);
      }
    if (q.minPriceCents !== undefined) {
      where.push('l.price_cents>=?');
      values.push(q.minPriceCents);
    }
    if (q.maxPriceCents !== undefined) {
      where.push('l.price_cents<=?');
      values.push(q.maxPriceCents);
    }
    if (q.modality) {
      where.push(q.modality === 'BOTH' ? "l.modality='BOTH'" : "l.modality IN (?,'BOTH')");
      if (q.modality !== 'BOTH') values.push(q.modality);
    }
    if (q.minRating !== undefined) {
      where.push('r.average_rating>=?');
      values.push(q.minRating);
    }
    const filter = ' WHERE ' + where.join(' AND ');
    const results = await this.db.batch([
      sql(
        this.db,
        'SELECT count(*) total FROM catalog_listings l JOIN catalog_categories c ON c.id=l.category_id' +
          publicJoin +
          filter,
        ...values,
      ),
      sql(
        this.db,
        select + publicJoin + filter + ' ORDER BY l.created_at DESC,l.id DESC LIMIT ? OFFSET ?',
        ...values,
        q.pageSize,
        (q.page - 1) * q.pageSize,
      ),
    ]);
    const rows = results[1].results as unknown as Row[];
    const owners = await this.profiles.publicProfiles([...new Set(rows.map((r) => r.owner_id))]);
    const items = [...(await this.hydrate(rows, owners)).values()];
    return {
      items,
      pagination: {
        page: q.page,
        pageSize: q.pageSize,
        total: Number((results[0].results[0] as { total: number }).total),
        totalPages: Math.ceil(
          Number((results[0].results[0] as { total: number }).total) / q.pageSize,
        ),
      },
    };
  }
  async publicListing(id: string) {
    const row = await sql(
      this.db,
      select + publicJoin + ' WHERE l.id=? AND ' + visibility,
      id,
    ).first<Row>();
    if (!row) return null;
    const owner = (await this.profiles.publicProfiles([row.owner_id])).get(row.owner_id);
    return owner ? this.dto(row, owner) : null;
  }
  async own(id: string, actor: Actor) {
    const r = await sql(
      this.db,
      select + ' WHERE l.id=? AND l.owner_id=?',
      id,
      actor.id,
    ).first<Row>();
    if (!r) return null;
    return {
      id: r.id,
      ownerId: r.owner_id,
      content: this.content(
        r,
        (await this.images(id)).map((i) => i.id),
      ),
      status: r.status,
      restricted: !!r.restricted,
      version: r.version,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }
  async ownDto(id: string, actor: Actor) {
    const r = await sql(
      this.db,
      select + ' WHERE l.id=? AND l.owner_id=?',
      id,
      actor.id,
    ).first<Row>();
    if (!r) return null;
    const owner = (await this.profiles.publicProfiles([actor.id])).get(actor.id);
    if (!owner) notFound();
    const listing = await this.dto(r, owner);
    return {
      listing,
      restricted: !!r.restricted,
      restrictionReason: null,
      imageIds: listing.images.map((i) => i.mediaId),
    };
  }
  async ownPage(actor: Actor, q: OwnQuery) {
    const where = ['l.owner_id=?'],
      values: SqlValue[] = [actor.id];
    if (q.status) {
      where.push('l.status=?');
      values.push(q.status);
    }
    if (q.type) {
      where.push('l.type=?');
      values.push(q.type);
    }
    const filter = ' WHERE ' + where.join(' AND ');
    const [count, rows] = await this.db.batch([
      sql(this.db, 'SELECT count(*) total FROM catalog_listings l' + filter, ...values),
      sql(
        this.db,
        select + filter + ' ORDER BY l.created_at DESC,l.id DESC LIMIT ? OFFSET ?',
        ...values,
        q.pageSize,
        (q.page - 1) * q.pageSize,
      ),
    ]);
    const ownRows = rows.results as unknown as Row[];
    const hydrated = await this.hydrate(ownRows, await this.profiles.publicProfiles([actor.id]));
    const items: PrivateListing[] = ownRows.flatMap((r) => {
      const listing = hydrated.get(r.id);
      return listing
        ? [
            {
              listing,
              restricted: !!r.restricted,
              restrictionReason: null,
              imageIds: listing.images.map((i) => i.mediaId),
            },
          ]
        : [];
    });
    return {
      items,
      pagination: {
        page: q.page,
        pageSize: q.pageSize,
        total: Number((count.results[0] as { total: number }).total),
        totalPages: Math.ceil(Number((count.results[0] as { total: number }).total) / q.pageSize),
      },
    };
  }
  private guard(actor: Actor, l: StoredListing, op: string, now: number) {
    return sql(
      this.db,
      "INSERT INTO administration_mutation_guards(operation_id,entity_type,entity_id,actor_id,expected_version,created_at) VALUES(?,'LISTING',?,?,?,?)",
      op,
      l.id,
      actor.id,
      l.version,
      now,
    );
  }
  private async imageStatements(actor: Actor, id: string, content: ListingContent, now: number) {
    const stmts: D1PreparedStatement[] = [];
    for (const [index, mediaId] of content.imageIds.entries()) {
      const m = await sql(
        this.db,
        "SELECT id FROM media_objects WHERE id=? AND owner_id=? AND context='LISTING' AND (state='STAGED' OR (state='CLAIMED' AND claimed_entity_id=?))",
        mediaId,
        actor.id,
        id,
      ).first();
      if (!m) throw new AppError(422, 'VALIDATION_ERROR', 'Imagen inválida o ajena');
      stmts.push(
        sql(
          this.db,
          "UPDATE media_objects SET state='CLAIMED',claimed_entity_id=?,claimed_at=? WHERE id=? AND state='STAGED'",
          id,
          now,
          mediaId,
        ),
        sql(
          this.db,
          'INSERT INTO catalog_listing_images(listing_id,media_id,position) VALUES(?,?,?)',
          id,
          mediaId,
          index + 1,
        ),
      );
    }
    return stmts;
  }
  private history(
    actor: Actor,
    id: string,
    version: number,
    content: ListingContent,
    status: ListingStatus,
    now: number,
  ) {
    return sql(
      this.db,
      'INSERT INTO catalog_listing_history(listing_id,version,actor_id,snapshot_json,created_at) VALUES(?,?,?,?,?)',
      id,
      version,
      actor.id,
      JSON.stringify({ content, status }),
      now,
    );
  }
  async create(actor: Actor, id: string, v: ListingContent, now: number, op: string) {
    const stmts = [
      sql(
        this.db,
        "INSERT INTO catalog_listings(id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,condition,service_kind,modality,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'PAUSED',?,?)",
        id,
        actor.id,
        v.type,
        v.categoryId,
        v.title,
        v.description,
        normalize(v.title + ' ' + v.description),
        v.pricingMode,
        v.priceCents,
        v.condition ?? null,
        v.serviceKind ?? null,
        v.modality ?? null,
        now,
        now,
      ),
      ...(await this.imageStatements(actor, id, v, now)),
      sql(this.db, "UPDATE catalog_listings SET status='AVAILABLE' WHERE id=?", id),
      this.history(actor, id, 1, v, 'AVAILABLE', now),
      this.audit(op, actor.id, 'PUBLISH', 'LISTING', id, now),
    ];
    await batch(this.db, stmts);
    return (await this.ownDto(id, actor))!;
  }
  async update(actor: Actor, l: StoredListing, v: ListingContent, now: number, op: string) {
    const stmts = [
      this.guard(actor, l, op, now),
      sql(this.db, "UPDATE catalog_listings SET status='PAUSED' WHERE id=?", l.id),
      sql(this.db, 'DELETE FROM catalog_listing_images WHERE listing_id=?', l.id),
      ...(await this.imageStatements(actor, l.id, v, now)),
      sql(
        this.db,
        'UPDATE catalog_listings SET category_id=?,title=?,description=?,search_text=?,price_kind=?,price_cents=?,condition=?,service_kind=?,modality=?,status=?,version=version+1,updated_at=? WHERE id=? AND version=?',
        v.categoryId,
        v.title,
        v.description,
        normalize(v.title + ' ' + v.description),
        v.pricingMode,
        v.priceCents,
        v.condition ?? null,
        v.serviceKind ?? null,
        v.modality ?? null,
        l.status,
        now,
        l.id,
        l.version,
      ),
      this.history(actor, l.id, l.version + 1, v, l.status, now),
      this.audit(op, actor.id, 'UPDATE_LISTING', 'LISTING', l.id, now),
    ];
    await batch(this.db, stmts);
    return (await this.ownDto(l.id, actor))!;
  }
  async status(actor: Actor, l: StoredListing, status: ListingStatus, now: number, op: string) {
    await batch(this.db, [
      this.guard(actor, l, op, now),
      sql(
        this.db,
        'UPDATE catalog_listings SET status=?,version=version+1,updated_at=? WHERE id=? AND version=?',
        status,
        now,
        l.id,
        l.version,
      ),
      this.history(actor, l.id, l.version + 1, l.content, status, now),
      this.audit(op, actor.id, 'CHANGE_STATUS', 'LISTING', l.id, now),
    ]);
    return (await this.ownDto(l.id, actor))!;
  }
}
