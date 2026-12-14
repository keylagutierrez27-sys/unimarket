import type { Hono, Context } from 'hono';
import { z } from 'zod';
import type { HttpEnv } from './types';
import type { MediaService } from '../application/media-use-cases';
import type { UsersService } from '../../modules/users/application/users-service';
import { AppError } from '../application/errors';
async function boundedBytes(c: Context<HttpEnv>) {
  const reader = c.req.raw.body?.getReader();
  if (!reader) throw new AppError(400, 'INVALID_BODY', 'Archivo requerido');
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > 5100000) {
      await reader.cancel();
      throw new AppError(413, 'BODY_TOO_LARGE', 'Carga demasiado grande');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(n);
  let offset = 0;
  for (const b of chunks) {
    bytes.set(b, offset);
    offset += b.length;
  }
  return bytes;
}
async function form(c: Context<HttpEnv>) {
  const bytes = await boundedBytes(c);
  try {
    return await new Response(bytes, {
      headers: { 'Content-Type': c.req.header('Content-Type') ?? '' },
    }).formData();
  } catch {
    throw new AppError(400, 'INVALID_BODY', 'Formulario inválido');
  }
}
function binary(c: Context<HttpEnv>, data: { bytes: Uint8Array; mime: string }) {
  return new Response(new Uint8Array(data.bytes).buffer, {
    headers: {
      'Content-Type': data.mime,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
export function mountMedia(app: Hono<HttpEnv>, media: MediaService, users: UsersService) {
  app.post('/api/v1/me/media', async (c) => {
    await users.limit('upload', c.get('actor').id, 3600, 30);
    if (c.req.header('Content-Type')?.toLowerCase().startsWith('image/')) {
      const purpose = z.enum(['PROFILE', 'LISTING']).parse(c.req.query('purpose') ?? 'PROFILE');
      return c.json(
        await media.upload(
          c.get('actor'),
          purpose,
          await boundedBytes(c),
          c.req.header('Content-Type')!,
        ),
        201,
      );
    }
    const data = await form(c);
    if (
      [...data.keys()].some((k) => !['file', 'purpose'].includes(k)) ||
      data.getAll('file').length !== 1 ||
      data.getAll('purpose').length !== 1
    )
      throw new AppError(422, 'VALIDATION_ERROR', 'Campos de carga inválidos');
    const file = data.get('file'),
      purpose = z.enum(['PROFILE', 'LISTING']).parse(data.get('purpose'));
    if (!file || typeof file === 'string')
      throw new AppError(422, 'VALIDATION_ERROR', 'Archivo requerido');
    return c.json(
      await media.upload(
        c.get('actor'),
        purpose,
        new Uint8Array(await file.arrayBuffer()),
        file.type,
      ),
      201,
    );
  });
  app.get('/api/v1/me/media/:mediaId', async (c) =>
    binary(c, await media.preview(c.get('actor'), z.string().uuid().parse(c.req.param('mediaId')))),
  );
  app.delete('/api/v1/me/media/:mediaId', async (c) => {
    await media.abandon(c.get('actor'), z.string().uuid().parse(c.req.param('mediaId')));
    return c.body(null, 204);
  });
  app.get('/api/v1/media/:mediaId', async (c) =>
    binary(c, await media.publicImage(z.string().uuid().parse(c.req.param('mediaId')))),
  );
}
