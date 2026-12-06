import { requireThat } from '../../../platform/domain/errors';
export function validatePassword(password: string) {
  requireThat(password.length >= 12 && password.length <= 128, 'Contraseña de 12 a 128 caracteres');
}
