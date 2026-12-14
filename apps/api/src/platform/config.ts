import { canonicalOrigin, configuredOrigins, isLoopbackOrigin } from './origin-policy';
import type { Bindings } from './bindings';
import { AppError } from './application/errors';
export class MissingBindingsError extends AppError {
  constructor(readonly fields: readonly string[]) {
    super(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  }
}
export function validateConfig(env: Bindings) {
  const local = env.APP_ENV === 'development' || env.APP_ENV === 'test';
  if (!['development', 'test', 'staging', 'production'].includes(env.APP_ENV))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  if (
    !local &&
    (env.DEV_ALLOW_ANY_EMAIL === 'true' || !['resend', 'brevo'].includes(env.MAIL_MODE))
  )
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  if (!['test', 'resend', 'brevo'].includes(env.MAIL_MODE))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  const url = new URL(env.APP_ORIGIN);
  if (url.origin !== env.APP_ORIGIN || (!local && !canonicalOrigin(env.APP_ORIGIN)))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  const base = new URL(env.APP_BASE_URL || env.APP_ORIGIN);
  if (
    base.origin !== (env.APP_BASE_URL || env.APP_ORIGIN) ||
    !['http:', 'https:'].includes(base.protocol) ||
    (!local && base.protocol !== 'https:' && !isLoopbackOrigin(base.origin))
  )
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  if (configuredOrigins(env.APP_ALLOWED_ORIGINS).some((value) => !canonicalOrigin(value)))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Origen permitido inválido');
  if (env.MAIL_FROM && /[\r\n]/.test(env.MAIL_FROM))
    throw new AppError(503, 'CONFIGURATION_ERROR', 'Configuración no disponible');
  const shortSecrets = ['PASSWORD_PEPPER', 'CSRF_SECRET', 'ABUSE_KEY_SECRET'] as const;
  const required = [
    'JWT_PRIVATE_JWK',
    'JWT_PUBLIC_JWKS',
    'AUTH_DATA_KEY',
    'AUTH_DATA_KEY_VERSION',
    'PASSWORD_PEPPER_VERSION',
    'JWT_ACTIVE_KID',
    'JWT_ISSUER',
    'JWT_AUDIENCE',
  ] as const;
  const missing = [
    ...shortSecrets.filter((key) => !env[key] || env[key].length < 32),
    ...required.filter((key) => !env[key]),
  ];
  if (missing.length) throw new MissingBindingsError(missing);
  return {
    allowAny: local && env.DEV_ALLOW_ANY_EMAIL === 'true',
    origin: env.APP_ORIGIN,
    mailBaseUrl: env.APP_BASE_URL || (env.MAIL_MODE === 'test' ? undefined : env.APP_ORIGIN),
    deliveryMode: (env.MAIL_MODE === 'test'
      ? 'TEST'
      : env.MAIL_MODE === 'brevo'
        ? 'BREVO'
        : 'RESEND') as 'TEST' | 'RESEND' | 'BREVO',
    keyVersion: env.AUTH_DATA_KEY_VERSION,
    secure: !local,
    exposeTestTokens: local && env.MAIL_MODE === 'test',
  };
}
