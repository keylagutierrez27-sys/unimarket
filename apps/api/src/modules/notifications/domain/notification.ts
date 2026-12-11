import { requireThat } from '../../../platform/domain/errors';
export function readCutoff(value: number, now: number) {
  requireThat(Number.isInteger(value) && value <= now, 'Corte de lectura inválido');
  return value;
}
export function isSafeNotificationPath(path: string) {
  return (
    /^\/(solicitudes|acuerdos|tutorias|incidentes|administracion|mis-publicaciones|perfil|notificaciones|usuarios|oferentes)(\/|$)/.test(
      path,
    ) &&
    !path.includes('\\') &&
    !path.includes('//') &&
    !/(?:%2e|%2f|%5c|\.\.)/i.test(path)
  );
}
