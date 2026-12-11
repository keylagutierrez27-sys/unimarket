import { requireThat } from '../../../platform/domain/errors';
export function validateModeration(reason: string, action: string, accountRole?: string) {
  requireThat(reason.trim().length > 0 && reason.length <= 1000, 'Motivo obligatorio');
  requireThat(['RESTRICT', 'REHABILITATE'].includes(action), 'Acción inválida');
  if (accountRole !== undefined)
    requireThat(accountRole === 'STUDENT', 'Solo se moderan cuentas STUDENT');
}
