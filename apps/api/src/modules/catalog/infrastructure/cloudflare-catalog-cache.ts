import { sql, type Database } from '../../../platform/d1';
import type { SearchCriteria } from '../domain/search-criteria';
import { terms } from '../domain/search-criteria';
export interface PublicCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<unknown>;
}
export class CatalogCache {
  constructor(
    private db: Database,
    private cache: PublicCache,
  ) {}
  async respond(origin: string, query: SearchCriteria, load: () => Promise<unknown>) {
    const revision = await sql(
      this.db,
      'SELECT revision FROM catalog_cache_state WHERE id=1',
    ).first<{ revision: number }>();
    if (!revision) throw new Error('Missing cache revision');
    const canonical = { ...query, q: terms(query.q).join(' ') };
    const url = new URL('/api/v1/catalog', origin);
    for (const k of Object.keys(canonical).sort()) {
      const value = canonical[k as keyof typeof canonical];
      if (value !== undefined) url.searchParams.set(k, String(value));
    }
    url.searchParams.set('_revision', String(revision.revision));
    const key = new Request(url.toString());
    let hit: Response | undefined;
    try {
      hit = await this.cache.match(key);
    } catch {
      /* Cache failure must not prevent fresh D1 reads. */
    }
    const headers = {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Catalog-Cache': hit && !hit.headers.has('Set-Cookie') ? 'HIT' : 'MISS',
    };
    if (hit?.ok && !hit.headers.has('Set-Cookie'))
      return new Response(hit.body, { status: 200, headers });
    const response = new Response(JSON.stringify(await load()), { headers });
    const internal = new Response(response.clone().body, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' },
    });
    try {
      await this.cache.put(key, internal);
    } catch {
      /* Fresh response remains valid. */
    }
    return response;
  }
}
