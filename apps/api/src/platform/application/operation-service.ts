import { canParticipate, type Actor } from '../domain/actor';
import type { Clock } from './ports';
import {
  canonical,
  type OperationAction,
  type OperationCommand,
  type OperationSecurity,
  type OperationUnitOfWork,
} from './operation-ports';
import { AppError } from './errors';
export const iso = (n: number | null) => (n === null ? null : new Date(n * 1000).toISOString());
export function numberInput(b: Record<string, unknown>, k: string) {
  const n = b[k];
  if (typeof n !== 'number' || !Number.isSafeInteger(n))
    throw new AppError(422, 'VALIDATION_ERROR', 'Número inválido: ' + k);
  return n;
}
export function stringInput(b: Record<string, unknown>, k: string) {
  const v = b[k];
  if (typeof v !== 'string') throw new AppError(422, 'VALIDATION_ERROR', 'Campo requerido: ' + k);
  return v;
}
export function assertState(
  ok: unknown,
  message = 'La operación cambió; consulte el estado vigente.',
): asserts ok {
  if (!ok) throw new AppError(409, 'STATE_CONFLICT', message);
}
export function assertActor(ok: unknown): asserts ok {
  if (!ok)
    throw new AppError(403, 'OPERATION_FORBIDDEN', 'Acción no permitida para su participación');
}
export class OperationService {
  constructor(
    protected uow: OperationUnitOfWork,
    protected security: OperationSecurity,
    protected clock: Clock,
  ) {}
  protected async perform(
    action: OperationAction,
    actor: Actor,
    key: string,
    target: string,
    input: Record<string, unknown>,
    build: (seed: { id: string; now: number }) => Promise<Partial<OperationCommand>>,
  ) {
    assertActor(canParticipate(actor));
    const hash = await this.security.hash(canonical({ target, input }));
    const replay = await this.uow.replay(actor, action, key, hash);
    if (replay) return replay;
    const seed = { id: this.security.id(), now: this.clock.now() };
    const op = await build(seed);
    return this.uow.execute({
      action,
      actor,
      key,
      hash,
      id: seed.id,
      now: seed.now,
      resourceType: 'AGREEMENT',
      operationId: this.security.id(),
      data: input,
      ...op,
    });
  }
}
