import type { Bindings } from './bindings';
import { AppError } from './application/errors';
export function validateConfig(env: Bindings) {
  const local = env.APP_ENV === 'development' || env.APP_ENV === 'test';
  if (!['development', 'test', 'staging', 'production'].includes(env.APP_ENV))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  if (!local && (env.DEV_ALLOW_ANY_EMAIL === 'true' || env.MAIL_MODE !== 'resend'))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  if (
    !['test', 'resend'].includes(env.MAIL_MODE) ||
    (env.MAIL_MODE === 'resend' && !env.RESEND_API_KEY)
  )
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  const url = new URL(env.APP_ORIGIN);
  if (url.origin !== env.APP_ORIGIN || (!local && url.protocol !== 'https:'))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  for (const key of ['PASSWORD_PEPPER', 'CSRF_SECRET', 'ABUSE_KEY_SECRET'] as const)
    if (!env[key] || env[key].length < 32)
      throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  for (const key of [
    'JWT_PRIVATE_JWK',
    'JWT_PUBLIC_JWKS',
    'AUTH_DATA_KEY',
    'AUTH_DATA_KEY_VERSION',
    'PASSWORD_PEPPER_VERSION',
    'JWT_ACTIVE_KID',
    'JWT_ISSUER',
    'JWT_AUDIENCE',
  ] as const)
    if (!env[key]) throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  return {
    allowAny: local && env.DEV_ALLOW_ANY_EMAIL === 'true',
    origin: env.APP_ORIGIN,
    keyVersion: env.AUTH_DATA_KEY_VERSION,
    secure: !local,
    exposeTestTokens: local && env.MAIL_MODE === 'test',
  };
}
