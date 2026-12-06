import { requireThat } from '../../../platform/domain/errors';
export function institutionalEmail(email: string, allowAny = false): string {
  const normalized = email.trim().toLowerCase();
  requireThat(
    normalized.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized),
    'Correo inválido',
  );
  requireThat(
    allowAny || normalized.split('@')[1] === 'unsch.edu.pe',
    'Use su correo @unsch.edu.pe',
  );
  return normalized;
}
