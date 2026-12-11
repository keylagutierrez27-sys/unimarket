import { slice3MutationOperations, type Slice3MutationOperation } from './slice3-operation-ports';
import { AppError } from './errors';
import { canonical } from './operation-ports';
import type { Actor } from '../domain/actor';
import type {
  Call,
  Input,
  Lock,
  Row,
  S3Command,
  S3Security,
  Slice3Repository,
  Slice3UnitOfWork,
} from './slice3-operation-ports';
export abstract class Slice3Service {
  constructor(
    protected repo: Slice3Repository,
    protected uow: Slice3UnitOfWork,
    protected security: S3Security,
    protected clock: { now(): number },
  ) {}
  protected actor(c: Call, admin = false): Actor {
    if (!c.actor) throw new AppError(401, 'UNAUTHENTICATED', 'Inicie sesión');
    if (admin && (c.actor.role !== 'ADMIN' || !c.actor.mfa))
      throw new AppError(403, 'ADMIN_MFA_REQUIRED', 'Se requiere ADMIN y MFA');
    return c.actor;
  }
  protected async row(kind: string, id: string): Promise<Row> {
    const r = await this.repo.get(kind, id);
    if (!r) throw new AppError(404, 'NOT_FOUND', 'Recurso no encontrado');
    return r;
  }
  protected allow(ok: unknown): asserts ok {
    if (!ok) throw new AppError(403, 'FORBIDDEN', 'Acceso no autorizado');
  }
  protected state(ok: unknown, code = 'CONFLICT'): asserts ok {
    if (!ok) throw new AppError(409, code, 'Estado incompatible; recargue e intente de nuevo');
  }
  protected version(row: Row, value: unknown, column = 'lock_version') {
    this.state(Number(row[column]) === Number(value), 'VERSION_CONFLICT');
  }
  protected async mutation(
    c: Call,
    type: string,
    id: string,
    locks: Lock[],
    data: Input = {},
    recipients: string[] = [],
    targetPath = '/notificaciones',
  ) {
    const actor = this.actor(c, c.operation.includes('Admin') || c.params.admin === 'true');
    if ('reason' in c.body && (typeof c.body.reason !== 'string' || !c.body.reason.trim()))
      throw new AppError(422, 'REASON_REQUIRED', 'Motivo obligatorio');
    const hash = await this.security.hash(
      canonical({ operation: c.operation, params: c.params, body: c.body }),
    );
    const replay = await this.uow.replay(actor, c.operation, c.key, hash);
    if (replay) return replay;
    if (!(slice3MutationOperations as readonly string[]).includes(c.operation))
      throw new AppError(422, 'INVALID_OPERATION', 'Operación inválida');
    const command: S3Command = {
      operation: c.operation as Slice3MutationOperation,
      operationId: this.security.id(),
      actor,
      key: c.key,
      hash,
      id,
      resourceType: type,
      now: this.clock.now(),
      admin: actor.role === 'ADMIN',
      locks,
      data: { ...c.body, ...data },
      recipients: [...new Set(recipients)].filter(
        (x) =>
          x !== actor.id ||
          [
            'createIncident',
            'createAcceptedAgreementReservation',
            'confirmPaidReservation',
            'startIncidentReview',
            'resolveIncident',
            'assignIncidentReviewer',
          ].includes(c.operation),
      ),
      targetPath,
    };
    return this.uow.execute(command);
  }
}
