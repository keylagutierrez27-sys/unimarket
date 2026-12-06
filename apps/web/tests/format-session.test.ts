import { describe, it, expect } from 'vitest';
import { parseSoles, priceLabel } from '../src/features/catalog/format';
import { safeReturnTo } from '../src/app/session';
describe('precios y navegación segura', () => {
  it('convierte decimales exactamente y no trata cotización como cero', () => {
    expect(parseSoles('0.29')).toBe(29);
    expect(parseSoles('12,50')).toBe(1250);
    expect(parseSoles('', true)).toBeUndefined();
    expect(() => parseSoles('1.999')).toThrow();
    expect(() => parseSoles('0')).toThrow();
    expect(priceLabel(null)).toBe('Por cotización');
  });
  it('solo permite destinos locales conocidos', () => {
    expect(safeReturnTo('/perfil')).toBe('/perfil');
    for (const value of [
      '//attacker.test',
      'https://attacker.test',
      '/\\attacker.test',
      '/api/v1/me',
    ])
      expect(safeReturnTo(value)).toBe('/mis-publicaciones');
  });
});
