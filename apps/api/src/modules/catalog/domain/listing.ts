import { requireThat, conflict } from '../../../platform/domain/errors';
export type ListingType = 'PRODUCT' | 'SERVICE';
export type ListingStatus = 'AVAILABLE' | 'PAUSED' | 'SOLD' | 'UNAVAILABLE';
export interface ListingContent {
  type: ListingType;
  title: string;
  description: string;
  categoryId: string;
  pricingMode: 'FIXED' | 'QUOTE';
  priceCents: number | null;
  imageIds: string[];
  condition?: 'LIKE_NEW' | 'GOOD' | 'FAIR';
  serviceKind?: 'TUTORING' | 'PROGRAMMING' | 'DESIGN' | 'PRINTING';
  modality?: 'IN_PERSON' | 'ONLINE' | 'BOTH';
}
export function validateListing(v: ListingContent): void {
  requireThat(v.title.trim().length >= 5 && v.title.trim().length <= 120, 'Título inválido');
  requireThat(
    v.description.trim().length >= 10 && v.description.trim().length <= 5000,
    'Descripción inválida',
  );
  requireThat(v.categoryId.length > 0, 'Categoría requerida');
  requireThat(
    v.imageIds.length <= 4 && new Set(v.imageIds).size === v.imageIds.length,
    'Imágenes inválidas',
  );
  requireThat(
    v.pricingMode === 'QUOTE'
      ? v.priceCents === null
      : Number.isInteger(v.priceCents) && v.priceCents! > 0 && v.priceCents! <= 100000000,
    'Precio inválido',
  );
  if (v.type === 'PRODUCT') {
    requireThat(
      v.pricingMode === 'FIXED' &&
        ['LIKE_NEW', 'GOOD', 'FAIR'].includes(v.condition ?? '') &&
        v.imageIds.length >= 1,
      'Producto incompleto',
    );
    requireThat(
      v.modality === undefined && v.serviceKind === undefined,
      'Producto no admite modalidad de servicio',
    );
  } else {
    requireThat(
      v.type === 'SERVICE' &&
        v.condition === undefined &&
        ['IN_PERSON', 'ONLINE', 'BOTH'].includes(v.modality ?? '') &&
        ['TUTORING', 'PROGRAMMING', 'DESIGN', 'PRINTING'].includes(v.serviceKind ?? ''),
      'Servicio incompleto',
    );
  }
}
export function nextStatus(
  type: ListingType,
  current: ListingStatus,
  next: ListingStatus,
): ListingStatus {
  if (current === next) return current;
  if (current === 'SOLD' || current === 'UNAVAILABLE' || (next === 'SOLD' && type !== 'PRODUCT'))
    conflict('Transición de disponibilidad no permitida');
  return next;
}
