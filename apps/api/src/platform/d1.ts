import { AppError } from './application/errors';
import type { UnitOfWork } from './application/ports';
export type SqlValue = string | number | null;
export type Database = Pick<D1Database, 'prepare' | 'batch'>;
export class D1UnitOfWork implements UnitOfWork<D1PreparedStatement, D1Result[]> {
  constructor(private db: Database) {}
  execute(statements: readonly D1PreparedStatement[]) {
    return this.db.batch([...statements]);
  }
}
export function sql(db: Database, query: string, ...values: SqlValue[]) {
  return db.prepare(query).bind(...values);
}
export async function batch(db: Database, statements: D1PreparedStatement[]) {
  try {
    return await new D1UnitOfWork(db).execute(statements);
  } catch (e) {
    const text = String(e);
    if (/AUTH_TOKEN_INVALID|users_auth_consumptions.token_id/.test(text))
      throw new AppError(400, 'INVALID_TOKEN', 'Enlace inválido o vencido');
    if (/MFA_/i.test(text)) throw new AppError(401, 'INVALID_OTP', 'Desafío inválido o usado');
    if (/MUTATION_CONFLICT|UNIQUE|constraint|INVALID|REQUIRED|IMMUTABLE/i.test(text))
      throw new AppError(409, 'CONFLICT', 'Conflicto de estado o datos');
    throw e;
  }
}

export type AuditStatement = (
  id: string,
  actor: string | null,
  action: string,
  entity: string,
  entityId: string,
  now: number,
) => D1PreparedStatement;
