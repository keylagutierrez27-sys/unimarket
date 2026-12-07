import type { Actor } from '../domain/actor';
import type { Clock } from '../application/ports';
import type {
  OperationAction,
  OperationCommand,
  OperationUnitOfWork,
  MutationResult,
} from '../application/operation-ports';
import { sql, type Database } from '../d1';
import { AppError } from '../application/errors';
export interface OperationParticipant {
  build(c: OperationCommand): Promise<D1PreparedStatement[]>;
}
export class D1OperationUnitOfWork implements OperationUnitOfWork {
  constructor(
    private db: Database,
    private participants: OperationParticipant[],
    private clock: Clock,
  ) {}
  private async current(actor: Actor, resource: { type: string; id: string }) {
    const queries: Record<string, string> = {
      REQUEST:
        'SELECT lock_version version FROM agreements_requests WHERE id=? AND ? IN(buyer_id,seller_id)',
      AGREEMENT:
        'SELECT lock_version version FROM agreements_agreements WHERE id=? AND ? IN(buyer_id,seller_id)',
      CANCELLATION:
        'SELECT c.lock_version version FROM agreements_cancellations c JOIN agreements_agreements a ON a.id=c.agreement_id WHERE c.id=? AND ? IN(a.buyer_id,a.seller_id)',
      PAYMENT_DETAILS:
        'SELECT lock_version version FROM payments_details WHERE id=? AND owner_id=?',
      PAYMENT:
        'SELECT p.lock_version version FROM payments_records p JOIN agreements_agreements a ON a.id=p.agreement_id WHERE p.id=? AND ? IN(a.buyer_id,a.seller_id)',
      REFUND:
        'SELECT f.lock_version version FROM payments_refunds f JOIN payments_records p ON p.id=f.payment_id JOIN agreements_agreements a ON a.id=p.agreement_id WHERE f.id=? AND ? IN(a.buyer_id,a.seller_id)',
      MEDIA:
        "SELECT 1 version FROM media_objects WHERE id=? AND owner_id=? AND context='PAYMENT' AND visibility='PRIVATE'",
    };
    const query = queries[resource.type];
    if (!query) throw new AppError(503, 'INVALID_OPERATION_RESULT', 'Resultado no disponible');
    const value = await sql(this.db, query, resource.id, actor.id).first<{ version: number }>();
    if (!value) throw new AppError(404, 'NOT_FOUND', 'Recurso no encontrado');
    return value.version;
  }
  async replay(
    actor: Actor,
    operation: OperationAction,
    key: string,
    hash: string,
  ): Promise<MutationResult | null> {
    const row = await sql(
      this.db,
      'SELECT request_hash,response_json FROM administration_idempotency_keys WHERE actor_id=? AND operation=? AND request_key=?',
      actor.id,
      operation,
      key,
    ).first<{ request_hash: string; response_json: string }>();
    if (!row) return null;
    const eligible = await sql(
      this.db,
      'SELECT a.id FROM users_accounts a JOIN users_sessions s ON s.user_id=a.id WHERE a.id=? AND a.enabled=1 AND a.verified_at IS NOT NULL AND a.auth_version=? AND s.id=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.auth_version=a.auth_version',
      actor.id,
      actor.authVersion,
      actor.sessionId,
      this.clock.now(),
    ).first();
    if (!eligible) throw new AppError(401, 'UNAUTHENTICATED', 'Sesión inválida');
    if (row.request_hash !== hash)
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'La clave ya corresponde a otro envío');
    const stored = JSON.parse(row.response_json) as { resource: { type: string; id: string } };
    return {
      ...stored,
      replayed: true,
      currentVersion: await this.current(actor, stored.resource),
    };
  }
  async execute(c: OperationCommand) {
    const replay = await this.replay(c.actor, c.action, c.key, c.hash);
    if (replay) return replay;
    const guard = sql(
      this.db,
      'INSERT INTO agreements_operation_guards(operation_id,agreement_id,request_id,actor_id,actor_session_id,actor_auth_version,action,expected_agreement_version,expected_request_version,expected_payment_version,expected_report_version,target_version,target_id,data_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      c.operationId,
      c.agreementId ?? null,
      c.requestId ?? null,
      c.actor.id,
      c.actor.sessionId,
      c.actor.authVersion,
      c.action,
      c.expectedVersion ?? null,
      c.expectedRequestVersion ?? null,
      c.expectedPaymentVersion ?? null,
      c.expectedReportVersion ?? null,
      c.targetVersion ?? null,
      c.id,
      JSON.stringify(c.data),
      c.now,
    );
    const mutations: D1PreparedStatement[] = [guard];
    for (const p of this.participants) mutations.push(...(await p.build(c)));
    try {
      await this.db.batch(mutations);
    } catch (error) {
      const existing = await this.replay(c.actor, c.action, c.key, c.hash);
      if (existing) return existing;
      const message = String(error);
      if (/OPERATION_ACTOR_INVALID/.test(message))
        throw new AppError(403, 'OPERATION_FORBIDDEN', 'Cuenta no habilitada');
      if (/CONFLICT|INVALID|BLOCKED|REQUIRED|IMMUTABLE|UNIQUE|constraint|TERMINAL/i.test(message))
        throw new AppError(
          409,
          'STATE_CONFLICT',
          'La operación cambió o incumple sus condiciones; recargue.',
        );
      throw error;
    }
    const resource = { type: c.resourceType, id: c.id };
    return { resource, replayed: false, currentVersion: await this.current(c.actor, resource) };
  }
}
