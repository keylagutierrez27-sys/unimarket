import { describe, it, expect } from 'vitest';
import images from '../fixtures/valid-images.json';
import { StructuralImageInspector } from '../../src/platform/media/r2-image-storage';
import { fixture } from '../support/fixture';
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
describe('contenido real de JPG, PNG y WebP', () => {
  it.each(Object.entries(images))('acepta %s válido', async (mime, base64) => {
    expect((await new StructuralImageInspector().inspect(decode(base64), mime)).hash).toMatch(
      /^[0-9a-f]{64}$/,
    );
  });
  it('rechaza truncamiento, CRC alterado y RIFF falso', async () => {
    const inspector = new StructuralImageInspector();
    const jpg = decode(images['image/jpeg']);
    await expect(inspector.inspect(jpg.slice(0, -1), 'image/jpeg')).rejects.toThrow();
    const png = decode(images['image/png']);
    png[20] ^= 1;
    await expect(inspector.inspect(png, 'image/png')).rejects.toThrow();
    const webp = decode(images['image/webp']);
    webp[4] ^= 1;
    await expect(inspector.inspect(webp, 'image/webp')).rejects.toThrow();
  });
  it('admite carga JPEG válida de exactamente 5000000 bytes', async () => {
    const f = await fixture(),
      a = await f.student(),
      jpeg = decode(images['image/jpeg']);
    const large = new Uint8Array(5000000);
    large.set(jpeg.subarray(0, 2));
    let position = 2,
      remaining = large.length - jpeg.length;
    while (remaining) {
      let size = Math.min(65537, remaining);
      if (remaining - size > 0 && remaining - size < 4) size -= 4;
      if (size < 4) throw new Error('Invalid fixture');
      large[position] = 255;
      large[position + 1] = 254;
      new DataView(large.buffer).setUint16(position + 2, size - 2);
      position += size;
      remaining -= size;
    }
    large.set(jpeg.subarray(2), position);
    const form = new FormData();
    form.set('purpose', 'PROFILE');
    form.set('file', new File([large], 'maximum.jpg', { type: 'image/jpeg' }));
    const r = await f.request('/me/media', 'POST', form, a);
    expect(r.status).toBe(201);
    expect(((await r.json()) as { sizeBytes: number }).sizeBytes).toBe(5000000);
  });
});
