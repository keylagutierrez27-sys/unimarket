import type { Bindings } from './bindings';
export function isLoopbackOrigin(value: string) {
  try {
    const url = new URL(value);
    return (
      url.origin === value &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      ['http:', 'https:'].includes(url.protocol)
    );
  } catch {
    return false;
  }
}
export function configuredOrigins(value?: string) {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
export function canonicalOrigin(value: string) {
  try {
    const url = new URL(value);
    return url.origin === value && (url.protocol === 'https:' || isLoopbackOrigin(value));
  } catch {
    return false;
  }
}
export function isAllowedOrigin(
  origin: string | undefined,
  requestUrl: string,
  primary: string,
  extra?: string,
) {
  if (!origin || !canonicalOrigin(origin)) return false;
  if ([primary, ...configuredOrigins(extra)].includes(origin)) return true;
  const request = new URL(requestUrl);
  return (
    origin === request.origin &&
    request.protocol === 'https:' &&
    (request.hostname.endsWith('.workers.dev') || request.hostname.endsWith('.pages.dev'))
  );
}
/** Resolve "auto" against the actual routed request, never against Origin/forwarded headers. */
export function runtimeBindings(env: Bindings, requestUrl?: string): Bindings {
  if (env.APP_ORIGIN !== 'auto') return env;
  const origin = requestUrl
    ? new URL(requestUrl).origin
    : env.APP_BASE_URL || 'http://localhost:5173';
  return { ...env, APP_ORIGIN: origin };
}
