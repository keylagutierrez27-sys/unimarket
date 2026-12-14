import type { Actor } from '../domain/actor';
import type { Clock, IdGenerator } from './ports';
import type { MediaRepository, ObjectStorage, ImageInspector } from './media-ports';
import { validateImagePolicy, normalizeImageMime } from '../domain/image-policy';
import { conflict, notFound } from '../domain/errors';
export class MediaService {
  constructor(
    private repo: MediaRepository,
    private store: ObjectStorage,
    private inspector: ImageInspector,
    private ids: IdGenerator,
    private clock: Clock,
  ) {}
  async upload(actor: Actor, purpose: 'PROFILE' | 'LISTING', bytes: Uint8Array, mime: string) {
    validateImagePolicy(bytes.length, mime);
    // JFIF/pjpeg contains JPEG bytes; persist the canonical MIME accepted by D1.
    mime = normalizeImageMime(mime);
    const inspected = await this.inspector.inspect(bytes, mime);
    const id = this.ids.id(),
      objectKey = `${purpose.toLowerCase()}/${this.ids.id()}`;
    await this.store.put(objectKey, bytes, mime);
    await this.repo.stage(
      { id, ownerId: actor.id, objectKey, purpose, mime, size: bytes.length, state: 'STAGED' },
      inspected.hash,
      this.clock.now(),
    );
    return {
      mediaId: id,
      purpose,
      mime,
      sizeBytes: bytes.length,
      previewUrl: `/api/v1/me/media/${id}`,
      state: 'STAGED' as const,
    };
  }
  async deleteDetachedAvatar(actor: Actor, id: string) {
    const row = await this.repo.owned(id, actor.id);
    if (row?.purpose === 'PROFILE' && row.state === 'ABANDONED')
      await this.store.delete(row.objectKey);
  }
  async preview(actor: Actor, id: string) {
    const row = await this.repo.owned(id, actor.id);
    if (!row || row.state === 'ABANDONED') notFound();
    return (await this.store.get(row.objectKey)) ?? notFound();
  }
  async publicImage(id: string) {
    const row = await this.repo.publicRecord(id);
    if (!row) notFound();
    return (await this.store.get(row.objectKey)) ?? notFound();
  }
  async abandon(actor: Actor, id: string) {
    const row = await this.repo.owned(id, actor.id);
    if (!row) notFound();
    if (row.state === 'CLAIMED') conflict('Imagen ya vinculada');
    if (row.state === 'ABANDONED') return;
    await this.repo.abandon(id, actor.id, this.clock.now());
  }
}
