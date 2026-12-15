import { it, expect } from 'vitest';
import { fixture } from '../support/fixture';
import worker from '../../src/index';
import { runtimeBindings, isAllowedOrigin } from '../../src/platform/origin-policy';
it('auto admite origen de Worker/Pages propio y localhost sin abrir proyectos ajenos', async () => {
  const f = await fixture();
  const env = {
    ...f.bindings,
    MEDIA: undefined,
    APP_ENV: 'production',
    APP_ORIGIN: 'auto',
    APP_ALLOWED_ORIGINS: 'http://localhost:5173',
    MAIL_MODE: 'brevo',
  };
  const waits: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(p: Promise<unknown>) {
      waits.push(p);
    },
  } as unknown as ExecutionContext;
  for (const host of ['unimarket.example.workers.dev', 'unimarket.pages.dev']) {
    const origin = 'https://' + host;
    const response = await worker.fetch(
      new Request(origin + '/api/v1/auth/register', {
        method: 'POST',
        headers: { Origin: origin, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: host.startsWith('unimarket.pages') ? 'pages@unsch.edu.pe' : 'workers@unsch.edu.pe',
          displayName: 'Alumno producción',
          password: 'strong password 123',
        }),
      }),
      env,
      ctx,
    );
    expect(response.status).toBe(202);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    const bad = await worker.fetch(
      new Request(origin + '/api/v1/auth/register', {
        method: 'POST',
        headers: { Origin: 'https://unrelated.pages.dev', 'Content-Type': 'application/json' },
        body: '{}',
      }),
      env,
      ctx,
    );
    expect(bad.status).toBe(403);
    const preflight = await worker.fetch(
      new Request(origin + '/api/v1/auth/login', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST' },
      }),
      env,
      ctx,
    );
    const catalog = await worker.fetch(
      new Request(origin + '/api/v1/catalog', { headers: { Origin: 'http://localhost:5173' } }),
      env,
      ctx,
    );
    expect(catalog.status).toBe(200);
    expect(catalog.headers.get('Cache-Control')).toBe(
      'public, max-age=30, s-maxage=120, stale-while-revalidate=300',
    );
    expect(catalog.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  }
  await Promise.all(waits);
  expect(
    runtimeBindings(env, 'https://unimarket.example.workers.dev/api/v1/auth/login').APP_ORIGIN,
  ).toBe('https://unimarket.example.workers.dev');
  expect(
    isAllowedOrigin(
      'https://my-project.pages.dev',
      'https://unimarket.example.workers.dev/api',
      'https://unimarket.example.workers.dev',
      'https://my-project.pages.dev',
    ),
  ).toBe(true);
  expect(
    isAllowedOrigin(
      'https://evil.test/?pages.dev',
      'https://unimarket.pages.dev/api',
      'https://unimarket.pages.dev',
    ),
  ).toBe(false);
});
