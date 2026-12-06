export function parseSoles(value: string, optional = false): number | undefined {
  const v = value.trim().replace(',', '.');
  if (!v && optional) return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(v))
    throw new Error('Escribe un precio válido con hasta dos decimales.');
  const [whole, part = ''] = v.split('.');
  const cents = Number(whole) * 100 + Number(part.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > 100000000)
    throw new Error('El precio debe ser mayor que cero y no superar S/ 1 000 000.');
  return cents;
}
export function centsInput(value: number | null | undefined) {
  return value == null ? '' : `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
}
export function priceLabel(value: number | null) {
  return value === null
    ? 'Por cotización'
    : new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(value / 100);
}
export const statusLabels = {
  AVAILABLE: 'Disponible',
  PAUSED: 'Pausada',
  SOLD: 'Vendido',
  UNAVAILABLE: 'No disponible',
};
export const modalityLabels = {
  IN_PERSON: 'Presencial',
  ONLINE: 'Virtual',
  BOTH: 'Presencial y virtual',
};
