import { it, expect, describe } from 'vitest';
import { validateProfile } from '../../src/modules/users/domain/profile';
import { sessionIsActive } from '../../src/modules/users/domain/session';
import { validateToken, type AuthToken } from '../../src/modules/users/domain/auth-token';
import { validateImagePolicy } from '../../src/platform/domain/image-policy';
describe('perfil, sesión y tokens puros', () => {
  it('nombre y descripción tienen límites independientes', () => {
    expect(() => validateProfile('Nombre', '')).not.toThrow();
    expect(() => validateProfile('a', '')).toThrow();
    expect(() => validateProfile('Nombre', 'a'.repeat(1001))).toThrow();
  });
  it('sesión revocada, vencida o de authVersion anterior no autoriza', () => {
    const s = {
      id: 'id',
      userId: 'user',
      authVersion: 1,
      createdAt: 100,
      expiresAt: 200,
      revokedAt: null,
      mfaVerifiedAt: null,
    };
    expect(sessionIsActive(s, 199, 1)).toBe(true);
    expect(sessionIsActive(s, 200, 1)).toBe(false);
    expect(sessionIsActive(s, 150, 2)).toBe(false);
    expect(sessionIsActive({ ...s, revokedAt: 149 }, 150, 1)).toBe(false);
  });
  it('propósito y vencimiento de tokens no son intercambiables', () => {
    const t: AuthToken = {
      id: 'i',
      userId: 'u',
      purpose: 'VERIFY_EMAIL',
      createdAt: 1,
      expiresAt: 86401,
      consumedAt: null,
      invalidatedAt: null,
    };
    expect(() => validateToken(t, 'VERIFY_EMAIL', 86400)).not.toThrow();
    expect(() => validateToken(t, 'VERIFY_EMAIL', 86401)).toThrow();
    expect(() => validateToken(t, 'RESET_PASSWORD', 10)).toThrow();
    expect(() => validateToken({ ...t, invalidatedAt: 2 }, 'VERIFY_EMAIL', 3)).toThrow();
  });
  it('límite 5MB es decimal y tipos de imagen son explícitos', () => {
    for (const mime of [
      'image/jpeg',
      'image/jpg',
      'image/pjpeg',
      'image/jfif',
      'image/png',
      'image/webp',
    ])
      expect(() => validateImagePolicy(5000000, mime)).not.toThrow();
    expect(() => validateImagePolicy(5000001, 'image/png')).toThrow();
    expect(() => validateImagePolicy(0, 'image/png')).toThrow();
    expect(() => validateImagePolicy(100, 'image/gif')).toThrow();
  });
});
