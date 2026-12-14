import { env } from 'cloudflare:workers';
import { generateKeyPair, exportJWK } from 'jose';
import { createApplication } from '../../src/composition';
import type { Bindings } from '../../src/platform/bindings';
import type { AuthEmail } from '../../src/modules/notifications/infrastructure/auth-email-outbox';
import type { PublicCache } from '../../src/modules/catalog/infrastructure/cloudflare-catalog-cache';
export class MemoryCache implements PublicCache {
  entries = new Map<string, Response>();
  async match(req: Request) {
    return this.entries.get(req.url)?.clone();
  }
  async put(req: Request, res: Response) {
    this.entries.set(req.url, res.clone());
  }
}
export async function fixture() {
  const pair = await generateKeyPair('ES256', { extractable: true }),
    priv = await exportJWK(pair.privateKey),
    pub = await exportJWK(pair.publicKey);
  pub.kid = 'test';
  const bindings: Bindings & { MEDIA: R2Bucket } = {
    DB: env.DB,
    MEDIA: env.MEDIA,
    APP_ENV: 'test',
    APP_ORIGIN: 'https://unimarket.test',
    DEV_ALLOW_ANY_EMAIL: 'false',
    JWT_ISSUER: 'unimarket-test',
    JWT_AUDIENCE: 'web-test',
    JWT_ACTIVE_KID: 'test',
    JWT_PRIVATE_JWK: JSON.stringify(priv),
    JWT_PUBLIC_JWKS: JSON.stringify({ keys: [pub] }),
    PASSWORD_PEPPER: 'test-pepper-value-at-least-32-characters',
    PASSWORD_PEPPER_VERSION: 'v1',
    CSRF_SECRET: 'test-csrf-secret-at-least-32-characters',
    ABUSE_KEY_SECRET: 'test-abuse-secret-at-least-32-characters',
    AUTH_DATA_KEY: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    AUTH_DATA_KEY_VERSION: 'v1',
    MAIL_MODE: 'test',
    MAIL_FROM: 'test@example.invalid',
  };
  let now = Math.floor(Date.now() / 1000);
  const mails: AuthEmail[] = [],
    cache = new MemoryCache();
  const services = createApplication(bindings, {
    now: () => now,
    cache,
    emailSink: async (mail) => {
      mails.push(mail);
    },
  });
  const request = (
    path: string,
    method = 'GET',
    body?: unknown,
    auth?: { cookie: string; csrf: string },
  ) => {
    const headers = new Headers({ Origin: bindings.APP_ORIGIN });
    if (auth) {
      headers.set('Cookie', auth.cookie);
      headers.set('X-CSRF-Token', auth.csrf);
    }
    let data: BodyInit | undefined;
    if (body instanceof FormData) data = body;
    else if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      data = JSON.stringify(body);
    }
    return services.app.fetch(
      new Request(bindings.APP_ORIGIN + '/api/v1' + path, { method, headers, body: data }),
      bindings,
    );
  };
  async function register(email = 'a@unsch.edu.pe') {
    const response = await request('/auth/register', 'POST', {
      email,
      displayName: 'Estudiante de prueba',
      password: 'strong password 123',
    });
    if (response.status !== 202) throw new Error('Register failed: ' + (await response.text()));
    return { email };
  }
  // Explicit legacy fixture for retained token lifecycle tests, never the normal signup path.
  async function legacyPending(email = 'a@unsch.edu.pe') {
    await register(email);
    await bindings.DB.prepare('UPDATE users_accounts SET verified_at=NULL WHERE email=?')
      .bind(email)
      .run();
    await request('/auth/resend-verification', 'POST', { email });
    await services.mail.flush();
    const mail = [...mails].reverse().find((m) => m.to === email)!;
    return { email, token: mail.url.split('#token=')[1] };
  }
  async function student(email = 'a@unsch.edu.pe') {
    await register(email);
    const login = await request('/auth/login', 'POST', { email, password: 'strong password 123' });
    const body = (await login.json()) as {
      csrfToken: string;
      user: { id: string; version: number };
    };
    return {
      cookie: login.headers.get('Set-Cookie')!.split(';')[0],
      csrf: body.csrfToken,
      id: body.user.id,
      version: body.user.version,
    };
  }
  return {
    ...services,
    bindings,
    request,
    register,
    student,
    legacyPending,
    mails,
    cache,
    now: () => now,
    advance: (seconds: number) => {
      now += seconds;
    },
  };
}
export const png = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
  ),
  (c) => c.charCodeAt(0),
);
export async function upload(
  f: Awaited<ReturnType<typeof fixture>>,
  auth: { cookie: string; csrf: string },
  purpose: 'PROFILE' | 'LISTING' = 'LISTING',
) {
  const form = new FormData();
  form.set('purpose', purpose);
  form.set('file', new File([png], 'pixel.png', { type: 'image/png' }));
  const res = await f.request('/me/media', 'POST', form, auth);
  if (res.status !== 201) throw new Error('Upload failed ' + (await res.text()));
  return ((await res.json()) as { mediaId: string }).mediaId;
}
