import { requireThat } from '../../../platform/domain/errors';
export interface SearchCriteria {
  q: string;
  type?: 'PRODUCT' | 'SERVICE';
  categoryId?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  modality?: 'IN_PERSON' | 'ONLINE' | 'BOTH';
  facultyId?: string;
  minRating?: number;
  page: number;
  pageSize: number;
}
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
export function terms(q: string): string[] {
  const v = normalize(q).trim().split(/\s+/).filter(Boolean);
  requireThat(v.length <= 10, 'Máximo diez términos');
  return v;
}
export function priceMatches(price: number | null, min?: number, max?: number): boolean {
  return (
    (min === undefined && max === undefined) ||
    (price !== null && (min === undefined || price >= min) && (max === undefined || price <= max))
  );
}
export function validateSearch(q: SearchCriteria): void {
  terms(q.q);
  requireThat(
    q.q.length <= 200 &&
      Number.isInteger(q.page) &&
      q.page >= 1 &&
      Number.isInteger(q.pageSize) &&
      q.pageSize >= 1 &&
      q.pageSize <= 50,
    'Paginación inválida',
  );
  for (const v of [q.minPriceCents, q.maxPriceCents])
    requireThat(
      v === undefined || (Number.isInteger(v) && v >= 1 && v <= 100000000),
      'Rango de precio inválido',
    );
  requireThat(
    q.minPriceCents === undefined ||
      q.maxPriceCents === undefined ||
      q.minPriceCents <= q.maxPriceCents,
    'Rango invertido',
  );
}
