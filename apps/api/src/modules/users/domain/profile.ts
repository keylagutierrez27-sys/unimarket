import { requireThat } from '../../../platform/domain/errors';
export function validateProfile(name: string, bio: string): void {
  requireThat(name.trim().length >= 2 && name.trim().length <= 80, 'Nombre inválido');
  requireThat(bio.length <= 1000, 'Descripción demasiado larga');
}
