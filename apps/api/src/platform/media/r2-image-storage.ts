import type { ObjectStorage, ImageInspector } from '../application/media-ports';
import { validateImagePolicy, normalizeImageMime } from '../domain/image-policy';
import { AppError } from '../application/errors';
function invalid(): never {
  throw new AppError(415, 'INVALID_IMAGE', 'El contenido no es una imagen admitida');
}
const text = (b: Uint8Array, a: number, n: number) => String.fromCharCode(...b.subarray(a, a + n));
const crc32 = (b: Uint8Array) => {
  let c = 0xffffffff;
  for (const byte of b) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
};
export class StructuralImageInspector implements ImageInspector {
  async inspect(b: Uint8Array, mime: string) {
    validateImagePolicy(b.length, mime);
    mime = normalizeImageMime(mime);
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (mime === 'image/png') {
      if (b.length < 45 || text(b, 0, 8) !== '\x89PNG\r\n\x1a\n') invalid();
      let offset = 8,
        ihdr = false,
        idat = false,
        end = false;
      while (offset + 12 <= b.length) {
        const len = view.getUint32(offset),
          kind = text(b, offset + 4, 4);
        if (offset + 12 + len > b.length) invalid();
        if (crc32(b.subarray(offset + 4, offset + 8 + len)) !== view.getUint32(offset + 8 + len))
          invalid();
        if (!ihdr && kind !== 'IHDR') invalid();
        if (kind === 'IHDR') {
          if (ihdr || len !== 13 || !view.getUint32(offset + 8) || !view.getUint32(offset + 12))
            invalid();
          ihdr = true;
        }
        if (kind === 'IDAT') {
          if (!len) invalid();
          idat = true;
        }
        offset += len + 12;
        if (kind === 'IEND') {
          if (len !== 0 || offset !== b.length) invalid();
          end = true;
          break;
        }
      }
      if (!ihdr || !idat || !end) invalid();
    } else if (mime === 'image/jpeg' || mime === 'image/pjpeg') {
      if (
        b.length < 12 ||
        b[0] !== 255 ||
        b[1] !== 216 ||
        b[b.length - 2] !== 255 ||
        b[b.length - 1] !== 217
      )
        invalid();
      let o = 2,
        sof = false,
        sos = false;
      while (o + 4 < b.length) {
        if (b[o++] !== 255) invalid();
        while (b[o] === 255) o++;
        const marker = b[o++];
        if (marker === 217) break;
        if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
        const len = view.getUint16(o);
        if (len < 2 || o + len > b.length) invalid();
        if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
          if (len < 8 || !view.getUint16(o + 3) || !view.getUint16(o + 5)) invalid();
          sof = true;
        }
        if (marker === 218) {
          sos = true;
          break;
        }
        o += len;
      }
      if (!sof || !sos) invalid();
    } else {
      if (
        b.length < 20 ||
        text(b, 0, 4) !== 'RIFF' ||
        text(b, 8, 4) !== 'WEBP' ||
        view.getUint32(4, true) + 8 !== b.length
      )
        invalid();
      let o = 12,
        image = false;
      while (o + 8 <= b.length) {
        const kind = text(b, o, 4),
          len = view.getUint32(o + 4, true);
        if (o + 8 + len > b.length) invalid();
        if (kind === 'VP8 ') {
          if (len < 10 || text(b, o + 11, 3) !== '\x9d\x01\x2a') invalid();
          image = true;
        }
        if (kind === 'VP8L') {
          if (len < 5 || b[o + 8] !== 47) invalid();
          image = true;
        }
        o += 8 + len + (len % 2);
      }
      if (!image || o !== b.length) invalid();
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(b).buffer));
    return { hash: Array.from(digest, (v) => v.toString(16).padStart(2, '0')).join('') };
  }
}
export class R2ImageStorage implements ObjectStorage {
  constructor(private bucket: R2Bucket) {}
  async put(key: string, bytes: Uint8Array, mime: string) {
    await this.bucket.put(key, new Uint8Array(bytes).buffer, {
      httpMetadata: { contentType: mime },
    });
  }
  async delete(key: string) {
    await this.bucket.delete(key);
  }
  async get(key: string) {
    const obj = await this.bucket.get(key);
    return obj
      ? {
          bytes: new Uint8Array(await obj.arrayBuffer()),
          mime: obj.httpMetadata?.contentType ?? 'application/octet-stream',
        }
      : null;
  }
}
