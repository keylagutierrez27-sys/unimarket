export interface MediaRecord {
  id: string;
  ownerId: string;
  objectKey: string;
  purpose: 'PROFILE' | 'LISTING';
  mime: string;
  size: number;
  state: 'STAGED' | 'CLAIMED' | 'ABANDONED';
}
export interface MediaRepository {
  stage(record: MediaRecord, hash: string, now: number): Promise<void>;
  owned(id: string, owner: string): Promise<MediaRecord | null>;
  publicRecord(id: string): Promise<MediaRecord | null>;
  abandon(id: string, owner: string, now: number): Promise<void>;
}
export interface ObjectStorage {
  delete(key: string): Promise<void>;
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(key: string): Promise<{ bytes: Uint8Array; mime: string } | null>;
}
export interface ImageInspector {
  inspect(bytes: Uint8Array, mime: string): Promise<{ hash: string }>;
}
