import { SignJWT, jwtVerify, importJWK, decodeProtectedHeader, type JWK } from 'jose';
import type { Security, Credential, JwtClaims } from '../application/ports';
import type { Bindings } from '../../../platform/bindings';
const encoder = new TextEncoder();
export const b64 = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
export const unb64 = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const buffer = (bytes: Uint8Array): ArrayBuffer => new Uint8Array(bytes).buffer;
async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    buffer(encoder.encode(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, buffer(encoder.encode(value))));
}
function same(a: Uint8Array, b: Uint8Array) {
  let n = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) n |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return n === 0;
}
export class WebCryptoSecurity implements Security {
  constructor(private env: Bindings) {}
  id() {
    return crypto.randomUUID();
  }
  opaque() {
    return b64(crypto.getRandomValues(new Uint8Array(32)));
  }
  async hash(value: string) {
    return b64(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
  }
  private pepper(version: string) {
    const peppers: Record<string, string> = {
      ...JSON.parse(this.env.PASSWORD_PEPPERS ?? '{}'),
      [this.env.PASSWORD_PEPPER_VERSION]: this.env.PASSWORD_PEPPER,
    };
    const v = peppers[version];
    if (!v) throw new Error('Unknown pepper version');
    return v;
  }
  private async derive(password: string, salt: string, iterations: number, version: string) {
    const prehash = await hmac(this.pepper(version), password);
    const key = await crypto.subtle.importKey('raw', buffer(prehash), 'PBKDF2', false, [
      'deriveBits',
    ]);
    return new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: buffer(unb64(salt)), iterations },
        key,
        256,
      ),
    );
  }
  async credential(password: string): Promise<Credential> {
    const salt = b64(crypto.getRandomValues(new Uint8Array(16))),
      iterations = 100000,
      pepperVersion = this.env.PASSWORD_PEPPER_VERSION;
    return {
      hash: b64(await this.derive(password, salt, iterations, pepperVersion)),
      salt,
      iterations,
      pepperVersion,
      algorithm: 'PBKDF2-SHA256',
    };
  }
  async verifyPassword(password: string, cred: Credential) {
    return same(
      await this.derive(password, cred.salt, cred.iterations, cred.pepperVersion),
      unb64(cred.hash),
    );
  }
  needsRehash(c: Credential) {
    return c.iterations !== 100000 || c.pepperVersion !== this.env.PASSWORD_PEPPER_VERSION;
  }
  dummyCredential(): Credential {
    return {
      hash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      salt: 'AAAAAAAAAAAAAAAAAAAAAA',
      algorithm: 'PBKDF2-SHA256',
      iterations: 100000,
      pepperVersion: this.env.PASSWORD_PEPPER_VERSION,
    };
  }
  private async aes(version: string) {
    const keys: Record<string, string> = {
      ...JSON.parse(this.env.AUTH_DATA_KEYS ?? '{}'),
      [this.env.AUTH_DATA_KEY_VERSION]: this.env.AUTH_DATA_KEY,
    };
    if (!keys[version]) throw new Error('Unknown encryption key');
    return crypto.subtle.importKey('raw', buffer(unb64(keys[version])), 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ]);
  }
  async encrypt(value: string) {
    const iv = crypto.getRandomValues(new Uint8Array(12)),
      version = this.env.AUTH_DATA_KEY_VERSION;
    const cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(version) },
      await this.aes(version),
      encoder.encode(value),
    );
    return `${version}.${b64(iv)}.${b64(new Uint8Array(cipher))}`;
  }
  async decrypt(value: string) {
    const [version, iv, cipher] = value.split('.');
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: buffer(unb64(iv)), additionalData: encoder.encode(version) },
        await this.aes(version),
        buffer(unb64(cipher)),
      ),
    );
  }
  async sign(claims: JwtClaims) {
    return new SignJWT({ sid: claims.sid, authVersion: claims.authVersion, amr: claims.amr })
      .setProtectedHeader({ alg: 'ES256', kid: this.env.JWT_ACTIVE_KID, typ: 'JWT' })
      .setSubject(claims.sub)
      .setIssuedAt(claims.iat)
      .setExpirationTime(claims.exp)
      .setIssuer(this.env.JWT_ISSUER)
      .setAudience(this.env.JWT_AUDIENCE)
      .sign(await importJWK(JSON.parse(this.env.JWT_PRIVATE_JWK), 'ES256'));
  }
  async verify(jwt: string, now: number): Promise<JwtClaims> {
    const header = decodeProtectedHeader(jwt);
    const jwks = JSON.parse(this.env.JWT_PUBLIC_JWKS) as { keys: JWK[] };
    const key = jwks.keys.find((k) => k.kid === header.kid);
    if (!key) throw new Error('Unknown signing key');
    const { payload: p } = await jwtVerify(jwt, await importJWK(key, 'ES256'), {
      algorithms: ['ES256'],
      issuer: this.env.JWT_ISSUER,
      audience: this.env.JWT_AUDIENCE,
      currentDate: new Date(now * 1000),
      requiredClaims: ['sub', 'sid', 'iat', 'exp', 'authVersion', 'amr'],
    });
    if (
      typeof p.sub !== 'string' ||
      typeof p.sid !== 'string' ||
      typeof p.authVersion !== 'number' ||
      typeof p.iat !== 'number' ||
      typeof p.exp !== 'number' ||
      !Array.isArray(p.amr) ||
      !p.amr.every((v) => typeof v === 'string') ||
      p.iat > now ||
      p.exp - p.iat > 86400
    )
      throw new Error('Invalid claims');
    return {
      sub: p.sub,
      sid: p.sid,
      authVersion: p.authVersion,
      iat: p.iat,
      exp: p.exp,
      amr: p.amr as string[],
    };
  }
  async csrf(sid: string) {
    return b64(await hmac(this.env.CSRF_SECRET, sid));
  }
  async abuseKey(value: string) {
    return b64(await hmac(this.env.ABUSE_KEY_SECRET, value));
  }
  async totpStep(secret: string, code: string, now: number) {
    for (const delta of [-1, 0, 1]) {
      const step = Math.floor(now / 30) + delta;
      if ((await totp(secret, step)) === code) return step;
    }
    return null;
  }
}
export async function totp(secret: string, step: number) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=|\s/g, '').toUpperCase()) {
    const n = alphabet.indexOf(c);
    if (n < 0) throw new Error('Invalid TOTP secret');
    bits += n.toString(2).padStart(5, '0');
  }
  const raw = Uint8Array.from(bits.match(/.{8}/g) ?? [], (b) => parseInt(b, 2));
  const key = await crypto.subtle.importKey(
    'raw',
    buffer(raw),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, counter));
  const offset = digest[digest.length - 1] & 15;
  const n =
    ((digest[offset] & 127) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return (n % 1000000).toString().padStart(6, '0');
}
