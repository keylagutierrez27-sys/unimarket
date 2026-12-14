import { sql, type Database } from '../../../platform/d1';
import type { SearchCriteria } from '../domain/search-criteria';
import { terms } from '../domain/search-criteria';
export const PUBLIC_EDGE_POLICY = 'public, max-age=15, s-maxage=30, stale-while-revalidate=60';
export interface PublicCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<unknown>;
}
// Share only in-flight public JSON loads in this isolate; never persist user/session data.
const pendingLoads = new Map<string, Promise<string>>();
export class CatalogCache {
  constructor(
    private db: Database,
    private cache: PublicCache,
  ) {}
  async respond(origin: string, query: SearchCriteria, load: () => Promise<unknown>) {
    return this.respondPublic(
      origin,
      '/api/v1/catalog',
      { ...query, q: terms(query.q).join(' ') },
      load,
    );
  }
  async respondPublic(
    origin: string,
    path: '/api/v1/catalog' | '/api/v1/tutoring/offers',
    query: Record<string, unknown>,
    load: () => Promise<unknown>,
  ) {
    const revision = await sql(
      this.db,
      'SELECT revision FROM catalog_cache_state WHERE id=1',
    ).first<{ revision: number }>();
    if (!revision) throw new Error('Missing cache revision');
    const canonical = query;
    const url = new URL(path, origin);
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
      'Cache-Control': PUBLIC_EDGE_POLICY,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Catalog-Cache': hit?.ok && !hit.headers.has('Set-Cookie') ? 'HIT' : 'MISS',
      'X-Edge-Cache': hit?.ok && !hit.headers.has('Set-Cookie') ? 'HIT' : 'MISS',
    };
    if (hit?.ok && !hit.headers.has('Set-Cookie'))
      return new Response(hit.body, { status: 200, headers });
    let pending = pendingLoads.get(key.url);
    if (!pending) {
      pending = Promise.resolve()
        .then(load)
        .then((body) => {
          const json = JSON.stringify(body);
          if (json === undefined) throw new Error('Invalid public JSON');
          return json;
        })
        .finally(() => pendingLoads.delete(key.url));
      pendingLoads.set(key.url, pending);
    }
    const response = new Response(await pending, { headers });
    // Cache API does not implement stale-while-revalidate: store with a strict 30 s TTL.
    // The requested SWR policy is emitted on the public HTTP response only.
    const internal = new Response(response.clone().body, {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=30' },
    });
    try {
      await this.cache.put(key, internal);
    } catch {
      /* Fresh response remains valid. */
    }
    return response;
  }
}
