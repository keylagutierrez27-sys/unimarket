import { DomainError } from '../domain/errors';
// Transport adapters can attach a status without introducing HTTP into domain rules.
export class AppError extends DomainError {
  constructor(
    public readonly status: number,
    code: string,
    message: string,
    public readonly retryAfter?: number,
  ) {
    super(code, message);
  }
}
