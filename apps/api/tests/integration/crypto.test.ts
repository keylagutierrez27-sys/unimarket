import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import { totp } from '../../src/modules/users/infrastructure/web-crypto-security';
it('coincide con vector independiente PBKDF2-SHA256 de 100000 iteraciones y prehash HMAC', async () => {
  const f = await fixture();
  const credential = {
    hash: '-QBljgMndA8rqVHHYAhLDg8YeZjiSkX0mKOgXA3f1Lw',
    salt: 'AAAAAAAAAAAAAAAAAAAAAA',
    algorithm: 'PBKDF2-SHA256' as const,
    iterations: 100000,
    pepperVersion: 'v1',
  };
  expect(await f.security.verifyPassword('correct horse battery staple', credential)).toBe(true);
  expect(await f.security.verifyPassword('wrong password', credential)).toBe(false);
});
it('TOTP SHA1 coincide con el vector RFC6238 truncado a seis dígitos', async () => {
  expect(await totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1)).toBe('287082');
});
