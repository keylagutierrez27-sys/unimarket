import { sql, type Database } from '../../../platform/d1';
import type { SearchCriteria } from '../domain/search-criteria';
import { terms } from '../domain/search-criteria';
export const PUBLIC_EDGE_POLICY = 'public, max-age=30, s-maxage=120, stale-while-revalidate=300';
export const PUBLIC_MEMORY_TTL_MS = 20000;
export interface PublicCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<unknown>;
}
interface Entry {
  json: string;
  expiresAt: number;
  bytes: number;
}
interface Lease {
  token: object;
  until: number;
}
interface State {
  generation: number;
  revision?: { value: number; expiresAt: number };
  entries: Map<string, Entry>;
  leases: Map<string, Lease>;
  bytes: number;
}
// Completed immutable data and bounded leases only. Never share a Request, Response,
// database session or in-flight I/O promise across Workers invocation contexts.
const states = new WeakMap<object, State>();
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
export class CatalogCache {
  private state: State;
  private now: () => number;
  constructor(
    private db: Database,
    private cache: PublicCache,
    options: { scope?: object; now?: () => number } = {},
  ) {
    const scope = options.scope ?? cache;
    let state = states.get(scope);
    if (!state) {
      state = { generation: 0, entries: new Map(), leases: new Map(), bytes: 0 };
      states.set(scope, state);
    }
    this.state = state;
    this.now = options.now ?? Date.now;
  }
  invalidate() {
    this.state.generation++;
    this.state.revision = undefined;
    this.state.entries.clear();
    this.state.leases.clear();
    this.state.bytes = 0;
  }
  private entry(key: string) {
    const entry = this.state.entries.get(key);
    if (!entry) return;
    if (entry.expiresAt <= this.now()) {
      this.state.entries.delete(key);
      this.state.bytes -= entry.bytes;
      return;
    }
    this.state.entries.delete(key);
    this.state.entries.set(key, entry);
    return entry;
  }
  private store(key: string, json: string, expiresAt: number, generation: number) {
    if (generation !== this.state.generation) return;
    const bytes = json.length * 2;
    if (bytes > 512 * 1024 || expiresAt <= this.now()) return;
    const old = this.state.entries.get(key);
    if (old) {
      this.state.entries.delete(key);
      this.state.bytes -= old.bytes;
    }
    while (this.state.entries.size >= 256 || this.state.bytes + bytes > 8 * 1024 * 1024) {
      const first = this.state.entries.keys().next().value;
      if (first === undefined) break;
      this.state.bytes -= this.state.entries.get(first)!.bytes;
      this.state.entries.delete(first);
    }
    this.state.entries.set(key, { json, bytes, expiresAt });
    this.state.bytes += bytes;
  }
  private lease(key: string) {
    const now = this.now();
    for (const [name, lease] of this.state.leases)
      if (lease.until <= now) this.state.leases.delete(name);
    if (this.state.leases.size >= 256)
      this.state.leases.delete(this.state.leases.keys().next().value!);
    const lease = { token: {}, until: now + 1000 };
    this.state.leases.set(key, lease);
    return lease;
  }
  private release(key: string, lease: Lease) {
    if (this.state.leases.get(key)?.token === lease.token) this.state.leases.delete(key);
  }
  private async revision() {
    const fresh = () =>
      this.state.revision && this.state.revision.expiresAt > this.now()
        ? this.state.revision
        : undefined;
    const initial = fresh();
    if (initial) return initial;
    // Each waiter owns its own timer. A dead owner's lease cannot poison this key forever.
    for (let i = 0; i < 30 && this.state.leases.has('@revision'); i++) {
      await pause(10);
      const ready = fresh();
      if (ready) return ready;
    }
    const lease = this.lease('@revision'),
      generation = this.state.generation;
    try {
      const row = await sql(this.db, 'SELECT revision FROM catalog_cache_state WHERE id=1').first<{
        revision: number;
      }>();
      if (!row) throw new Error('Missing cache revision');
      const revision = { value: row.revision, expiresAt: this.now() + PUBLIC_MEMORY_TTL_MS };
      if (generation === this.state.generation) this.state.revision = revision;
      return revision;
    } finally {
      this.release('@revision', lease);
    }
  }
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
    const url = new URL(path, origin);
    const canonical =
      path === '/api/v1/tutoring/offers' ? { page: 1, pageSize: 20, ...query } : query;
    for (const key of Object.keys(canonical).sort()) {
      const value = canonical[key as keyof typeof canonical];
      if (value !== undefined && value !== null && String(value).trim() !== '')
        url.searchParams.set(key, typeof value === 'string' ? value.trim() : String(value));
    }
    const localKey = url.toString();
    const respond = (json: string, layer: 'MEMORY' | 'EDGE' | 'D1') =>
      new Response(json, {
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'Cache-Control': PUBLIC_EDGE_POLICY,
          'X-Edge-Cache': layer === 'D1' ? 'MISS' : 'HIT',
          'X-Catalog-Cache': layer === 'D1' ? 'MISS' : 'HIT',
          'X-Cache-Layer': layer,
        },
      });
    const hot = this.entry(localKey);
    if (hot) return respond(hot.json, 'MEMORY');
    for (let i = 0; i < 30 && this.state.leases.has(localKey); i++) {
      await pause(10);
      const ready = this.entry(localKey);
      if (ready) return respond(ready.json, 'MEMORY');
    }
    const lease = this.lease(localKey),
      generation = this.state.generation;
    try {
      const revision = await this.revision();
      url.searchParams.set('_revision', String(revision.value));
      const key = new Request(url.toString());
      let hit: Response | undefined;
      try {
        hit = await this.cache.match(key);
      } catch {
        /* Cache API is an optimization. */
      }
      if (hit?.ok && !hit.headers.has('Set-Cookie')) {
        const json = await hit.text();
        this.store(
          localKey,
          json,
          Math.min(this.now() + PUBLIC_MEMORY_TTL_MS, revision.expiresAt),
          generation,
        );
        return respond(json, 'EDGE');
      }
      const json = JSON.stringify(await load());
      if (json === undefined) throw new Error('Invalid public JSON');
      this.store(
        localKey,
        json,
        Math.min(this.now() + PUBLIC_MEMORY_TTL_MS, revision.expiresAt),
        generation,
      );
      // put is performed only by the loader, never by every waiting caller. Store
      // strict TTL: Cache API does not itself implement stale-while-revalidate.
      try {
        await this.cache.put(
          key,
          new Response(json, {
            headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' },
          }),
        );
      } catch {
        /* Completed public JSON remains usable if Cache API is unavailable. */
      }
      return respond(json, 'D1');
    } finally {
      this.release(localKey, lease);
    }
  }
}
