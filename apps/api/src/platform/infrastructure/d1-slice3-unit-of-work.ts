import type {
  S3Command,
  S3Result,
  Slice3UnitOfWork,
  Row,
} from '../application/slice3-operation-ports';
import type { Actor } from '../domain/actor';
import { sql, type Database } from '../d1';
import { AppError } from '../application/errors';
export interface Slice3Participant {
  build(c: S3Command): Promise<D1PreparedStatement[]>;
}
export class D1Slice3UnitOfWork implements Slice3UnitOfWork {
  constructor(
    private db: Database,
    private participants: Slice3Participant[],
    private now: () => number,
  ) {}
  async eligible(actor: Actor, admin: boolean) {
    const r = await sql(
      this.db,
      `SELECT a.id FROM users_accounts a JOIN users_sessions s ON s.user_id=a.id WHERE a.id=? AND a.enabled=1 AND a.verified_at IS NOT NULL AND a.auth_version=? AND s.id=? AND s.auth_version=a.auth_version AND s.revoked_at IS NULL AND s.expires_at>? AND (?=0 OR (a.role='ADMIN' AND s.mfa_verified_at IS NOT NULL))`,
      actor.id,
      actor.authVersion,
      actor.sessionId,
      this.now(),
      admin ? 1 : 0,
    ).first();
    if (!r) throw new AppError(403, 'SESSION_REVOKED', 'Sesión revocada o permiso insuficiente');
  }
  async current(actor: Actor, r: S3Result['resource']) {
    const mappings: Record<string, string> = {
      TUTORING_OFFER: 'SELECT lock_version AS version FROM tutoring_offers WHERE listing_id=?',
      AVAILABILITY: 'SELECT lock_version AS version FROM tutoring_availability WHERE id=?',
      RESERVATION: 'SELECT version FROM tutoring_reservations WHERE id=?',
      RESCHEDULE: 'SELECT lock_version AS version FROM tutoring_reschedules WHERE id=?',
      SESSION_ACCESS:
        'SELECT lock_version AS version FROM tutoring_session_access WHERE reservation_id=?',
      INCIDENT: 'SELECT lock_version AS version FROM trust_incidents WHERE id=?',
      ASSIGNMENT: 'SELECT lock_version AS version FROM trust_incidents WHERE id=?',
      CATEGORY: 'SELECT lock_version AS version FROM catalog_categories WHERE id=?',
      MODERATION:
        'SELECT version FROM catalog_listings WHERE id=? UNION ALL SELECT auth_version AS version FROM users_accounts WHERE id=?',
    };
    if (r.type === 'INCIDENT') {
      const auth = await sql(
        this.db,
        `SELECT i.id FROM trust_incidents i LEFT JOIN agreements_agreements a ON a.id=i.target_agreement_id WHERE i.id=? AND (i.reporter_id=? OR (i.access_scope='AGREEMENT_PARTIES' AND ? IN(a.buyer_id,a.seller_id)) OR EXISTS(SELECT 1 FROM trust_incident_access x WHERE x.incident_id=i.id AND x.user_id=? AND x.revoked_at IS NULL))`,
        r.id,
        actor.id,
        actor.id,
        actor.role === 'ADMIN' && actor.mfa ? actor.id : '',
      ).first();
      if (!auth) throw new AppError(403, 'FORBIDDEN', 'Acceso revocado');
    }
    const query = mappings[r.type];
    if (!query) return 1;
    const row = await sql(
      this.db,
      query,
      ...(r.type === 'MODERATION' ? [r.id, r.id] : [r.id]),
    ).first<{ version: number }>();
    return row?.version ?? 1;
  }
  async replay(
    actor: Actor,
    operation: string,
    key: string,
    hash: string,
  ): Promise<S3Result | null> {
    const row = await sql(
      this.db,
      'SELECT request_hash,response_json,guard_json FROM administration_idempotency_keys WHERE actor_id=? AND operation=? AND request_key=?',
      actor.id,
      'S3.' + operation,
      key,
    ).first<Row>();
    if (!row) return null;
    const guard = JSON.parse(String(row.guard_json)) as { admin: boolean };
    await this.eligible(actor, guard.admin);
    if (row.request_hash !== hash)
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'La clave ya corresponde a otro envío');
    const result = JSON.parse(String(row.response_json)) as S3Result;
    return {
      ...result,
      replayed: true,
      currentVersion: await this.current(actor, result.resource),
    };
  }
  async execute(c: S3Command): Promise<S3Result> {
    const replay = await this.replay(c.actor, c.operation, c.key, c.hash);
    if (replay) return replay;
    const result: S3Result = {
      resource: { type: c.resourceType, id: c.id },
      replayed: false,
      currentVersion: 1,
    };
    const guard = sql(
      this.db,
      'INSERT INTO administration_idempotency_keys(actor_id,operation,request_key,request_hash,status_code,response_json,created_at,actor_session_id,actor_auth_version,guard_json) VALUES(?,?,?,?,?,?,?,?,?,?)',
      c.actor.id,
      'S3.' + c.operation,
      c.key,
      c.hash,
      200,
      JSON.stringify(result),
      c.now,
      c.actor.sessionId,
      c.actor.authVersion,
      JSON.stringify({
        admin: c.admin,
        locks: c.locks,
        resourceType: c.resourceType,
        resourceId: c.id,
      }),
    );
    const statements = [guard];
    for (const p of this.participants) statements.push(...(await p.build(c)));
    try {
      const r = await this.db.batch(statements);
      if (c.operation === 'readAllOwnNotifications')
        result.currentVersion = Number(r[1]?.meta.changes ?? 0);
      else result.currentVersion = await this.current(c.actor, result.resource);
      return result;
    } catch (e) {
      const text = String(e);
      if (text.includes('S3_ACTOR_INVALID'))
        throw new AppError(403, 'SESSION_REVOKED', 'Sesión revocada');
      if (/constraint|CONFLICT|OVERLAP|INVALID|IMMUTABLE|REQUIRED|UNIQUE/i.test(text))
        throw new AppError(409, 'CONFLICT', 'Conflicto de estado; recargue e intente de nuevo');
      throw e;
    }
  }
}
