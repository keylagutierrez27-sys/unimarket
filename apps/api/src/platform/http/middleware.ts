import { isAllowedOrigin } from '../origin-policy';
import { DomainError } from '../domain/errors';
import type { Hono, Context } from 'hono';
import { ZodError } from 'zod';
import { AppError } from '../application/errors';
import type { HttpEnv } from './types';
export function configureHttp(app: Hono<HttpEnv>, origin: string, extraOrigins?: string) {
  app.use('*', async (c, next) => {
    c.set('requestId', crypto.randomUUID());
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Request-Id', c.get('requestId'));
    const requestOrigin = c.req.header('Origin');
    const allowed = isAllowedOrigin(requestOrigin, c.req.url, origin, extraOrigins);
    const applyCors = (final = false) => {
      if (!allowed) return;
      c.header('Access-Control-Allow-Origin', requestOrigin!);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Access-Control-Expose-Headers', 'X-Edge-Cache, X-Catalog-Cache, X-Cache-Layer');
      const vary = final ? c.res.headers.get('Vary') : null;
      if (!vary?.split(',').some((value) => value.trim().toLowerCase() === 'origin'))
        c.header('Vary', vary ? vary + ', Origin' : 'Origin');
    };
    applyCors();
    if (c.req.method === 'OPTIONS') {
      if (!allowed) throw new AppError(403, 'ORIGIN_REJECTED', 'Origen no autorizado');
      c.header('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header(
        'Access-Control-Allow-Headers',
        'Content-Type, X-CSRF-Token, Idempotency-Key, Authorization',
      );
      c.header('Access-Control-Max-Age', '600');
      return c.body(null, 204);
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      if (!allowed) throw new AppError(403, 'ORIGIN_REJECTED', 'Origen no autorizado');
      const type = (c.req.header('Content-Type') ?? '').toLowerCase();
      let emptyDelete = c.req.method === 'DELETE' && !type;
      if (emptyDelete && c.req.raw.body) {
        const reader = c.req.raw.clone().body!.getReader();
        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          if (chunk.value.byteLength) {
            emptyDelete = false;
            break;
          }
        }
        void reader.cancel();
      }
      const rawImageUpload =
        c.req.path === '/api/v1/me/media' &&
        c.req.method === 'POST' &&
        [
          'image/jpeg',
          'image/jpg',
          'image/pjpeg',
          'image/jfif',
          'image/png',
          'image/webp',
        ].includes(type.split(';')[0]!.trim());
      if (
        c.req.raw.body !== null &&
        !emptyDelete &&
        !rawImageUpload &&
        c.req.path !== '/api/v1/auth/logout' &&
        !type.startsWith('application/json') &&
        !type.startsWith('multipart/form-data')
      )
        throw new AppError(415, 'UNSUPPORTED_MEDIA', 'Content-Type no admitido');
    }
    await next();
    // Raw Response objects (Cache API/binary downloads) replace prepared headers in Hono.
    // Reflect only trusted origins on the final response as well.
    applyCors(true);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Request-Id', c.get('requestId'));
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });
  app.onError((error, c) => {
    c.header('Cache-Control', 'no-store');
    if (error instanceof ZodError)
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Revise los campos',
            fields: error.flatten().fieldErrors,
            requestId: c.get('requestId'),
          },
        },
        422,
      );
    const known = error instanceof DomainError ? error : null;
    const statuses: Record<string, number> = {
      VALIDATION_ERROR: 422,
      STATE_CONFLICT: 409,
      OPERATION_FORBIDDEN: 403,
      FILE_TOO_LARGE: 413,
      UNSUPPORTED_FILE: 415,
      EMPTY_IMAGE: 422,
      NOT_FOUND: 404,
      CONFLICT: 409,
      INVALID_TOKEN: 400,
      IMAGE_TOO_LARGE: 413,
      UNSUPPORTED_IMAGE: 415,
    };
    const status =
      error instanceof AppError ? error.status : known ? (statuses[known.code] ?? 422) : 503;
    if (status >= 500) {
      const category = /SQLITE_BUSY|database is locked|overloaded|7429/i.test(String(error))
        ? 'd1_busy'
        : /different request|I\/O context|canceled/i.test(String(error))
          ? 'request_context'
          : 'unclassified';
      console.error(
        JSON.stringify({
          event: 'api_request_failed',
          category,
          requestId: c.get('requestId'),
          path: c.req.path,
          method: c.req.method,
        }),
      );
    }
    if (error instanceof AppError && error.retryAfter)
      c.header('Retry-After', String(error.retryAfter));
    return c.json(
      {
        error: {
          code: known?.code ?? 'SERVICE_UNAVAILABLE',
          message: known?.message ?? 'Servicio temporalmente no disponible',
          requestId: c.get('requestId'),
        },
      },
      status as 400,
    );
  });
  app.notFound((c) =>
    c.json(
      {
        error: { code: 'NOT_FOUND', message: 'Ruta no encontrada', requestId: c.get('requestId') },
      },
      404,
    ),
  );
}
export async function jsonBody(c: Context<HttpEnv>) {
  const reader = c.req.raw.body?.getReader();
  if (!reader) throw new AppError(400, 'INVALID_BODY', 'Cuerpo requerido');
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) {
      await reader.cancel();
      throw new AppError(413, 'BODY_TOO_LARGE', 'Solicitud demasiado grande');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const b of chunks) {
    bytes.set(b, offset);
    offset += b.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new AppError(400, 'INVALID_BODY', 'JSON inválido');
  }
}
