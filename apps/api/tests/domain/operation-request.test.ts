import { it, expect } from 'vitest';
import { canRequest, canDecideRequest } from '../../src/modules/agreements/domain/request';
it('solo terceros solicitan ofertas disponibles; solo propietario resuelve pendientes', () => {
  expect(canRequest('buyer', 'seller', true)).toBe(true);
  expect(canRequest('seller', 'seller', true)).toBe(false);
  expect(canRequest('buyer', 'seller', false)).toBe(false);
  expect(canDecideRequest('PENDING', 'seller', 'seller')).toBe(true);
  expect(canDecideRequest('PENDING', 'buyer', 'seller')).toBe(false);
  for (const status of ['CONTINUE', 'REJECTED'])
    expect(canDecideRequest(status, 'seller', 'seller')).toBe(false);
});
