import { DomainError } from '../../../platform/domain/errors';
export type TokenPurpose = 'VERIFY_EMAIL' | 'RESET_PASSWORD';
export interface AuthToken {
  id: string;
  userId: string;
  purpose: TokenPurpose;
  createdAt: number;
  expiresAt: number;
  consumedAt: number | null;
  invalidatedAt: number | null;
}
export function validateToken(
  t: AuthToken | null,
  purpose: TokenPurpose,
  now: number,
): asserts t is AuthToken {
  if (
    !t ||
    t.purpose !== purpose ||
    t.consumedAt !== null ||
    t.invalidatedAt !== null ||
    now < t.createdAt ||
    now >= t.expiresAt
  )
    throw new DomainError('INVALID_TOKEN', 'Enlace inválido o vencido');
}
