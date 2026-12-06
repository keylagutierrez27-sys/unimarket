import { describe, it, expect } from 'vitest';
import { institutionalEmail } from '../../src/modules/users/domain/email';
import {
  validateListing,
  nextStatus,
  type ListingContent,
} from '../../src/modules/catalog/domain/listing';
import {
  normalize,
  terms,
  priceMatches,
  validateSearch,
} from '../../src/modules/catalog/domain/search-criteria';
describe('correo institucional', () => {
  it('normaliza y no admite sufijos engañosos', () => {
    expect(institutionalEmail(' A@UNSCH.EDU.PE ')).toBe('a@unsch.edu.pe');
    expect(() => institutionalEmail('a@unsch.edu.pe.attacker.com')).toThrow();
    expect(() => institutionalEmail('a@alumno.unsch.edu.pe')).toThrow();
  });
  it('la excepción no omite formato', () => {
    expect(institutionalEmail('a@example.com', true)).toBe('a@example.com');
    expect(() => institutionalEmail('bad', true)).toThrow();
  });
});
const product: ListingContent = {
  type: 'PRODUCT',
  title: 'Libro usado',
  description: 'Descripción del producto',
  categoryId: 'cat-libros',
  pricingMode: 'FIXED',
  priceCents: 1500,
  condition: 'GOOD',
  imageIds: ['one'],
};
describe('invariantes de publicación', () => {
  it('exige precio real e imágenes', () => {
    expect(() => validateListing(product)).not.toThrow();
    for (const priceCents of [0, -1, 1.1, null])
      expect(() => validateListing({ ...product, priceCents })).toThrow();
    expect(() => validateListing({ ...product, imageIds: [] })).toThrow();
    expect(() => validateListing({ ...product, imageIds: ['1', '2', '3', '4', '5'] })).toThrow();
  });
  it('no mezcla producto, servicio o tarifa por cotización', () => {
    expect(() => validateListing({ ...product, pricingMode: 'QUOTE' })).toThrow();
    expect(() => validateListing({ ...product, modality: 'ONLINE' })).toThrow();
    const service: ListingContent = {
      type: 'SERVICE',
      title: 'Tutoría útil',
      description: 'Tutoría de matemáticas',
      categoryId: 'cat-tutorias',
      pricingMode: 'QUOTE',
      priceCents: null,
      imageIds: [],
      modality: 'ONLINE',
      serviceKind: 'TUTORING',
    };
    expect(() => validateListing(service)).not.toThrow();
    expect(() => validateListing({ ...service, priceCents: 100 })).toThrow();
  });
  it('preserva terminales y no vende servicios', () => {
    expect(nextStatus('PRODUCT', 'PAUSED', 'AVAILABLE')).toBe('AVAILABLE');
    expect(() => nextStatus('PRODUCT', 'SOLD', 'AVAILABLE')).toThrow();
    expect(() => nextStatus('SERVICE', 'AVAILABLE', 'SOLD')).toThrow();
  });
});
describe('búsqueda y filtros', () => {
  it('normaliza tildes conservando términos literales', () => {
    expect(normalize('Álgebra ÚTIL')).toBe('algebra util');
    expect(terms(' Álgebra  útil ')).toEqual(['algebra', 'util']);
  });
  it('cotización no es precio cero', () => {
    expect(priceMatches(null)).toBe(true);
    expect(priceMatches(null, 1)).toBe(false);
    expect(priceMatches(null, undefined, 10000)).toBe(false);
    expect(priceMatches(1500, 1500, 1500)).toBe(true);
  });
  it('rechaza filtros invertidos y exceso de términos', () => {
    expect(() =>
      validateSearch({ q: '', page: 1, pageSize: 20, minPriceCents: 100, maxPriceCents: 10 }),
    ).toThrow();
    expect(() => terms(Array(11).fill('a').join(' '))).toThrow();
  });
});
