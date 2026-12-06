export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export function requireThat(condition: unknown, message: string): asserts condition {
  if (!condition) throw new DomainError('VALIDATION_ERROR', message);
}
export function notFound(): never {
  throw new DomainError('NOT_FOUND', 'Recurso no encontrado');
}
export function conflict(message = 'El recurso cambió. Recargue e intente de nuevo.'): never {
  throw new DomainError('CONFLICT', message);
}
