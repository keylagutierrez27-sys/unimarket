import { it, expect } from 'vitest';
import { fixture, png } from '../support/fixture';
import { createApplication } from '../../src/composition';
import {
  D1LightweightStorage,
  createMediaStorage,
} from '../../src/platform/media/d1-lightweight-storage';
import { slice2Fixture } from '../support/slice2-fixture';
it('sube y recupera foto sin MEDIA tras reconstruir la aplicación', async () => {
  const f = await fixture(),
    a = await f.student();
  const env = { ...f.bindings, MEDIA: undefined };
  const form = new FormData();
  form.set('purpose', 'PROFILE');
  form.set('file', new File([png], 'foto.png', { type: 'image/png' }));
  const request = (path: string, method: string, body?: FormData | string, auth = a) =>
    createApplication(env, { now: f.now, cache: f.cache }).app.fetch(
      new Request(env.APP_ORIGIN + '/api/v1' + path, {
        method,
        headers: {
          Origin: env.APP_ORIGIN,
          Cookie: auth.cookie,
          'X-CSRF-Token': auth.csrf,
          ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        },
        body,
      }),
      env,
    );
  const response = await request('/me/media', 'POST', form);
  expect(response.status).toBe(201);
  const media = (await response.json()) as { mediaId: string };
  const preview = await request('/me/media/' + media.mediaId, 'GET');
  expect(preview.status).toBe(200);
  expect(new Uint8Array(await preview.arrayBuffer())).toEqual(png);
  expect((await f.bindings.MEDIA.list()).objects).toHaveLength(0);
  const stranger = await f.student('stranger@unsch.edu.pe');
  expect((await request('/me/media/' + media.mediaId, 'GET', undefined, stranger)).status).toBe(
    404,
  );
  expect(
    (
      await request(
        '/me',
        'PATCH',
        JSON.stringify({ expectedVersion: 1, avatarMediaId: media.mediaId }),
      )
    ).status,
  ).toBe(200);
  const stored = await env.DB.prepare('SELECT object_key FROM media_objects WHERE id=?')
    .bind(media.mediaId)
    .first<{ object_key: string }>();
  await expect(
    env.DB.prepare(
      "UPDATE media_objects SET state='ABANDONED',claimed_entity_id=NULL,claimed_at=NULL,abandoned_at=? WHERE id=?",
    )
      .bind(f.now(), media.mediaId)
      .run(),
  ).rejects.toThrow();
  expect(
    (await request('/me', 'PATCH', JSON.stringify({ expectedVersion: 2, avatarMediaId: null })))
      .status,
  ).toBe(200);
  expect((await request('/me/media/' + media.mediaId, 'GET')).status).toBe(404);
  expect(
    await env.DB.prepare('SELECT object_key FROM media_fallback_objects WHERE object_key=?')
      .bind(stored!.object_key)
      .first(),
  ).toBeNull();
  expect(
    await env.DB.prepare('SELECT object_key FROM media_fallback_chunks WHERE object_key=?')
      .bind(stored!.object_key)
      .first(),
  ).toBeNull();
});
it('comprobante sin R2 conserva privacidad y autorización de propietario', async () => {
  const f = await slice2Fixture();
  await f.accept();
  const env = { ...f.bindings, MEDIA: undefined };
  const form = new FormData();
  form.set('purpose', 'PAYMENT_PROOF');
  form.set('agreementId', f.agreementId);
  form.set('file', new File([png], 'comprobante.png', { type: 'image/png' }));
  const app = createApplication(env, { now: f.now, cache: f.cache });
  const request = (path: string, auth = f.buyer, body?: FormData) =>
    app.app.fetch(
      new Request(env.APP_ORIGIN + '/api/v1' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Origin: env.APP_ORIGIN,
          Cookie: auth.cookie,
          'X-CSRF-Token': auth.csrf,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body,
      }),
      env,
    );
  const uploaded = await request('/payments/media', f.buyer, form);
  expect(uploaded.status).toBe(201);
  const { mediaId } = (await uploaded.json()) as { mediaId: string };
  const own = await request('/me/payment-media/' + mediaId);
  expect(own.status).toBe(200);
  expect(own.headers.get('Cache-Control')).toBe('no-store');
  expect(new Uint8Array(await own.arrayBuffer())).toEqual(png);
  expect((await request('/me/payment-media/' + mediaId, f.seller)).status).toBe(404);
  expect((await request('/media/' + mediaId)).status).toBe(404);
  const stored = await env.DB.prepare(
    "SELECT visibility FROM media_fallback_objects WHERE visibility='PRIVATE'",
  ).first();
  expect(stored!.visibility).toBe('PRIVATE');
});
it('fallback durable soporta 5 MB, separa público/privado y puede leerse al reactivar R2', async () => {
  const f = await fixture();
  const storage = new D1LightweightStorage(f.bindings.DB);
  const bytes = new Uint8Array(5000000).fill(23);
  bytes[bytes.length - 1] = 255;
  await storage.putPrivate('private/test', bytes, 'application/pdf');
  const read = await new D1LightweightStorage(f.bindings.DB).getPrivate('private/test');
  expect(read!.bytes.length).toBe(5000000);
  expect(read!.bytes[0]).toBe(23);
  expect(read!.bytes.at(-1)).toBe(255);
  expect(await storage.get('private/test')).toBeNull();
  expect(
    (await f.bindings.DB.prepare(
      'SELECT max(length(bytes)) AS n FROM media_fallback_chunks',
    ).first())!.n,
  ).toBeLessThanOrEqual(262144);
  await expect(storage.put('too-big', new Uint8Array(5000001), 'image/jpeg')).rejects.toThrow();
  await storage.put('public/test', png, 'image/png');
  expect(
    (await createMediaStorage(f.bindings.DB, f.bindings.MEDIA).images.get('public/test'))!.bytes,
  ).toEqual(png);
});
