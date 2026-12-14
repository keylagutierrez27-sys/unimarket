export interface Bindings {
  DB: D1Database;
  MEDIA?: R2Bucket;
  ASSETS?: Fetcher;
  APP_ENV: string;
  APP_ORIGIN: string;
  APP_ALLOWED_ORIGINS?: string;
  APP_BASE_URL?: string;
  DEV_ALLOW_ANY_EMAIL?: string;
  JWT_ISSUER: string;
  JWT_AUDIENCE: string;
  JWT_ACTIVE_KID: string;
  JWT_PRIVATE_JWK: string;
  JWT_PUBLIC_JWKS: string;
  PASSWORD_PEPPER: string;
  PASSWORD_PEPPER_VERSION: string;
  PASSWORD_PEPPERS?: string;
  AUTH_DATA_KEY: string;
  AUTH_DATA_KEY_VERSION: string;
  AUTH_DATA_KEYS?: string;
  CSRF_SECRET: string;
  ABUSE_KEY_SECRET: string;
  MAIL_MODE: string;
  MAIL_FROM: string;
  RESEND_API_KEY?: string;
  BREVO_API_KEY?: string;
}
