import { DomainError } from '../domain/errors';
import type { Hono, Context } from 'hono';
import { ZodError } from 'zod';
import { AppError } from '../application/errors';
import type { HttpEnv } from './types';
export function configureHttp(app: Hono<HttpEnv>, origin: string) {
  app.use('*', async (c, next) => {
    c.set('requestId', crypto.randomUUID());
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('X-Request-Id', c.get('requestId'));
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      if (c.req.header('Origin') !== origin)
        throw new AppError(403, 'ORIGIN_REJECTED', 'Origen no autorizado');
      const type = c.req.header('Content-Type') ?? '';
      if (
        c.req.raw.body !== null &&
        c.req.path !== '/api/v1/auth/logout' &&
        !type.startsWith('application/json') &&
        !type.startsWith('multipart/form-data')
      )
        throw new AppError(415, 'UNSUPPORTED_MEDIA', 'Content-Type no admitido');
    }
    await next();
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
