export class R2PrivateEvidenceStorage {
  constructor(private bucket: R2Bucket) {}
  async putPrivate(key: string, bytes: Uint8Array, mime: string) {
    await this.bucket.put(key, new Uint8Array(bytes).buffer, {
      customMetadata: { visibility: 'PRIVATE' },
      httpMetadata: { contentType: mime, cacheControl: 'no-store' },
    });
  }
  async getPrivate(key: string) {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      bytes: new Uint8Array(await obj.arrayBuffer()),
      mime: obj.httpMetadata?.contentType ?? 'application/octet-stream',
    };
  }
}
