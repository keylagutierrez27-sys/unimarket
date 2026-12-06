import { it, expect } from 'vitest';
import { fixture, png } from '../support/fixture';
import { createApplication } from '../../src/composition';
function form() {
  const data = new FormData();
  data.set('purpose', 'PROFILE');
  data.set('file', new File([png], 'photo.png', { type: 'image/png' }));
  return data;
}
it('un fallo R2 no crea metadatos ni sustituye la foto del perfil', async () => {
  const f = await fixture(),
    a = await f.student();
  const bucket = new Proxy(f.bindings.MEDIA, {
    get(target, key) {
      if (key === 'put')
        return async () => {
          throw new Error('Synthetic storage failure');
        };
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const env = { ...f.bindings, MEDIA: bucket };
  const app = createApplication(env, { now: f.now, cache: f.cache });
  const response = await app.app.fetch(
    new Request(env.APP_ORIGIN + '/api/v1/me/media', {
      method: 'POST',
      headers: { Origin: env.APP_ORIGIN, Cookie: a.cookie, 'X-CSRF-Token': a.csrf },
      body: form(),
    }),
    env,
  );
  expect(response.status).toBe(503);
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) n FROM media_objects').first<{ n: number }>())!.n,
  ).toBe(0);
  expect((await f.profiles.privateProfile(a.id))!.avatarMediaId).toBeNull();
});
it('R2 put seguido de fallo D1 deja objeto privado sin vínculo público', async () => {
  const f = await fixture(),
    a = await f.student();
  await f.bindings.DB.prepare(
    "CREATE TRIGGER reject_test_stage BEFORE INSERT ON media_objects BEGIN SELECT RAISE(ABORT,'SYNTHETIC_STAGE_FAILURE'); END",
  ).run();
  const response = await f.request('/me/media', 'POST', form(), a);
  expect(response.status).toBe(503);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(
    (await f.bindings.DB.prepare('SELECT count(*) n FROM media_objects').first<{ n: number }>())!.n,
  ).toBe(0);
  const objects = await f.bindings.MEDIA.list();
  expect(objects.objects.length).toBeGreaterThan(0);
  const body = await response.text();
  expect(body).not.toContain(objects.objects[0].key);
  expect((await f.profiles.privateProfile(a.id))!.avatarMediaId).toBeNull();
});
