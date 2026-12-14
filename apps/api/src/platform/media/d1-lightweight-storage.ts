import type { Database } from '../d1';
import { AppError } from '../application/errors';
import type { ObjectStorage } from '../application/media-ports';
import { R2ImageStorage } from './r2-image-storage';
import { R2PrivateEvidenceStorage } from './r2-private-evidence-storage';

/** Durable optional-R2 fallback. Private bytes are never exposed as public Data URLs. */
export class D1LightweightStorage implements ObjectStorage {
  constructor(private db: Database) {}
  private async write(
    key: string,
    bytes: Uint8Array,
    mime: string,
    visibility: 'PUBLIC' | 'PRIVATE',
  ) {
    if (bytes.byteLength < 1 || bytes.byteLength > 5000000)
      throw new AppError(413, 'FILE_TOO_LARGE', 'Archivo de hasta 5 MB requerido');
    const statements = [
      this.db.prepare('DELETE FROM media_fallback_objects WHERE object_key=?').bind(key),
      this.db
        .prepare(
          'INSERT INTO media_fallback_objects(object_key,content_type,size_bytes,visibility,created_at) VALUES(?,?,?,?,?)',
        )
        .bind(key, mime, bytes.byteLength, visibility, Math.floor(Date.now() / 1000)),
    ];
    const chunkSize = 256 * 1024;
    for (let offset = 0, sequence = 0; offset < bytes.byteLength; offset += chunkSize, sequence++) {
      statements.push(
        this.db
          .prepare('INSERT INTO media_fallback_chunks(object_key,sequence,bytes) VALUES(?,?,?)')
          .bind(key, sequence, bytes.slice(offset, offset + chunkSize).buffer),
      );
    }
    await this.db.batch(statements);
  }
  private async read(key: string, visibility: 'PUBLIC' | 'PRIVATE') {
    const [metadata, chunks] = await this.db.batch([
      this.db
        .prepare(
          'SELECT content_type,size_bytes FROM media_fallback_objects WHERE object_key=? AND visibility=?',
        )
        .bind(key, visibility),
      this.db
        .prepare(
          'SELECT c.sequence,c.bytes FROM media_fallback_chunks c JOIN media_fallback_objects o ON o.object_key=c.object_key WHERE o.object_key=? AND o.visibility=? ORDER BY c.sequence',
        )
        .bind(key, visibility),
    ]);
    const row = metadata!.results[0] as { content_type: string; size_bytes: number } | undefined;
    if (!row) return null;
    const result = new Uint8Array(row.size_bytes);
    let offset = 0;
    for (const [sequence, raw] of chunks!.results.entries()) {
      const chunk = raw as { sequence: number; bytes: number[] | ArrayBuffer };
      const data = Array.isArray(chunk.bytes)
        ? Uint8Array.from(chunk.bytes)
        : new Uint8Array(chunk.bytes);
      if (chunk.sequence !== sequence || offset + data.length > result.length)
        throw new Error('Invalid fallback object');
      result.set(data, offset);
      offset += data.length;
    }
    if (offset !== result.length) throw new Error('Incomplete fallback object');
    return { bytes: result, mime: row.content_type };
  }
  async delete(key: string) {
    await this.db.prepare('DELETE FROM media_fallback_objects WHERE object_key=?').bind(key).run();
  }
  put(key: string, bytes: Uint8Array, mime: string) {
    return this.write(key, bytes, mime, 'PUBLIC');
  }
  get(key: string) {
    return this.read(key, 'PUBLIC');
  }
  putPrivate(key: string, bytes: Uint8Array, mime: string) {
    return this.write(key, bytes, mime, 'PRIVATE');
  }
  getPrivate(key: string) {
    return this.read(key, 'PRIVATE');
  }
}
export function createMediaStorage(db: Database, bucket?: R2Bucket) {
  const fallback = new D1LightweightStorage(db);
  const images = bucket ? new R2ImageStorage(bucket) : undefined;
  const privateFiles = bucket ? new R2PrivateEvidenceStorage(bucket) : undefined;
  return {
    images: {
      delete: async (key: string) => {
        if (images) await images.delete(key);
        await fallback.delete(key);
      },
      put: (key: string, bytes: Uint8Array, mime: string) =>
        images ? images.put(key, bytes, mime) : fallback.put(key, bytes, mime),
      get: async (key: string) =>
        (images ? await images.get(key) : null) ?? (await fallback.get(key)),
    },
    privateFiles: {
      putPrivate: (key: string, bytes: Uint8Array, mime: string) =>
        privateFiles
          ? privateFiles.putPrivate(key, bytes, mime)
          : fallback.putPrivate(key, bytes, mime),
      getPrivate: async (key: string) =>
        (privateFiles ? await privateFiles.getPrivate(key) : null) ??
        (await fallback.getPrivate(key)),
    },
  };
}
