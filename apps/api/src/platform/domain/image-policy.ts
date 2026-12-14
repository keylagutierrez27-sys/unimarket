import { DomainError } from './errors';
export function normalizeImageMime(mime: string) {
  const type = mime.split(';')[0]!.trim().toLowerCase();
  return ['image/jpg', 'image/pjpeg', 'image/jfif'].includes(type) ? 'image/jpeg' : type;
}
export function validateImagePolicy(size: number, mime: string) {
  if (size <= 0) throw new DomainError('EMPTY_IMAGE', 'Imagen vacía');
  if (size > 5000000) throw new DomainError('IMAGE_TOO_LARGE', 'Máximo 5 MB por imagen');
  if (!['image/jpeg', 'image/pjpeg', 'image/png', 'image/webp'].includes(normalizeImageMime(mime)))
    throw new DomainError('UNSUPPORTED_IMAGE', 'Formato no admitido');
}
