import type { Row, Input, Slice3Repository } from '../application/slice3-operation-ports';
import type { Actor } from '../domain/actor';
import { sql, type Database } from '../d1';
import { AppError } from '../application/errors';
export type ViewReader = (
  view: string,
  actor: Actor | null,
  params: Record<string, string>,
  query: Input,
) => Promise<unknown>;
export class D1Slice3Repository implements Slice3Repository {
  constructor(
    private db: Database,
    private readers: ViewReader[],
    private queries: Record<string, string>,
  ) {}
  async get(kind: string, id: string): Promise<Row | null> {
    const query = this.queries[kind];
    if (!query) throw new Error('Unknown projection ' + kind);
    return sql(this.db, query, ...(kind === 'assignment' ? [id, id] : [id])).first<Row>();
  }
  async list(view: string, actor: Actor | null, params: Record<string, string>, query: Input) {
    for (const reader of this.readers) {
      const result = await reader(view, actor, params, query);
      if (result !== undefined) return result;
    }
    throw new AppError(404, 'NOT_FOUND', 'Vista desconocida');
  }
}
export const iso = (n: unknown) =>
  n === null || n === undefined ? null : new Date(Number(n) * 1000).toISOString();
export function page<T>(rows: T[], query: Input) {
  const p = Number(query.page ?? 1),
    size = Number(query.pageSize ?? 20);
  return {
    items: rows.slice((p - 1) * size, p * size),
    pagination: {
      page: p,
      pageSize: size,
      total: rows.length,
      totalPages: Math.ceil(rows.length / size),
    },
  };
}
