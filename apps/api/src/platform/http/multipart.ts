import type { Context } from 'hono';
import type { HttpEnv } from './types';
import { AppError } from '../application/errors';
export async function boundedMultipart(c: Context<HttpEnv>) {
  const reader = c.req.raw.body?.getReader();
  if (!reader) throw new AppError(422, 'VALIDATION_ERROR', 'Archivo requerido');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 5100000) {
      await reader.cancel();
      throw new AppError(413, 'FILE_TOO_LARGE', 'Máximo 5 MB');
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
    return await new Response(bytes, {
      headers: { 'Content-Type': c.req.header('Content-Type') ?? '' },
    }).formData();
  } catch {
    throw new AppError(422, 'VALIDATION_ERROR', 'Formulario inválido');
  }
}
