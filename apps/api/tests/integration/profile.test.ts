import { describe, it, expect } from 'vitest';
import { fixture, upload, png } from '../support/fixture';
describe('perfil y archivos R2', () => {
  it('edita escuela/foto y proyecta facultad sin datos privados', async () => {
    const f = await fixture(),
      a = await f.student();
    const mediaId = await upload(f, a, 'PROFILE');
    expect((await f.request('/media/' + mediaId)).status).toBe(404);
    expect((await f.request('/me/media/' + mediaId, 'GET', undefined, a)).status).toBe(200);
    const result = await f.request(
      '/me',
      'PATCH',
      {
        expectedVersion: 1,
        displayName: 'Nombre actualizado',
        schoolId: 'esc-ing-sistemas',
        bio: 'Estudiante',
        avatarMediaId: mediaId,
      },
      a,
    );
    expect(result.status).toBe(200);
    const p = (await result.json()) as { version: number; facultyId: string };
    expect(p.version).toBe(2);
    expect(p.facultyId).toBe('fac-minas');
    const image = await f.request('/media/' + mediaId);
    expect(image.status).toBe(200);
    expect(image.headers.get('Cache-Control')).toBe('no-store');
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(png);
    expect(
      (await f.request('/me', 'PATCH', { expectedVersion: 2, avatarMediaId: null }, a)).status,
    ).toBe(200);
    expect((await f.request('/media/' + mediaId)).status).toBe(404);
  });
  it('CAS concurrente no pierde datos y actor ajeno no usa imagen', async () => {
    const f = await fixture(),
      a = await f.student(),
      b = await f.student('b@unsch.edu.pe');
    const results = await Promise.all([
      f.request('/me', 'PATCH', { expectedVersion: 1, displayName: 'Nombre uno' }, a),
      f.request('/me', 'PATCH', { expectedVersion: 1, displayName: 'Nombre dos' }, a),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const id = await upload(f, a, 'PROFILE');
    expect((await f.request('/me/media/' + id, 'GET', undefined, b)).status).toBe(404);
    expect(
      (await f.request('/me', 'PATCH', { expectedVersion: 1, avatarMediaId: id }, b)).status,
    ).toBe(422);
  });
  it('rechaza campos privilegiados y escuela no existente', async () => {
    const f = await fixture(),
      a = await f.student();
    expect((await f.request('/me', 'PATCH', { expectedVersion: 1, role: 'ADMIN' }, a)).status).toBe(
      422,
    );
    expect(
      (await f.request('/me', 'PATCH', { expectedVersion: 1, schoolId: 'inventada' }, a)).status,
    ).toBe(422);
  });
  it('abandona STAGED sin borrar el objeto ni permitir reutilización', async () => {
    const f = await fixture(),
      a = await f.student();
    const id = await upload(f, a);
    expect((await f.request('/me/media/' + id, 'DELETE', undefined, a)).status).toBe(204);
    expect((await f.request('/me/media/' + id, 'GET', undefined, a)).status).toBe(404);
    const row = await f.bindings.DB.prepare('SELECT state,object_key FROM media_objects WHERE id=?')
      .bind(id)
      .first<{ state: string; object_key: string }>();
    expect(row!.state).toBe('ABANDONED');
    expect(await f.bindings.MEDIA.head(row!.object_key)).not.toBeNull();
  });
  it('MIME engañoso, SVG y cuerpo excesivo no se publican', async () => {
    const f = await fixture(),
      a = await f.student();
    for (const [mime, bytes] of [
      ['image/svg+xml', new TextEncoder().encode('<svg/>')],
      ['image/png', new TextEncoder().encode('pretending to be PNG')],
      ['image/png', new Uint8Array(5000001)],
    ] as const) {
      const form = new FormData();
      form.set('purpose', 'PROFILE');
      form.set('file', new File([bytes], 'file', { type: mime }));
      const res = await f.request('/me/media', 'POST', form, a);
      expect([413, 415]).toContain(res.status);
    }
    expect(
      (await f.bindings.DB.prepare('SELECT count(*) n FROM media_objects').first<{ n: number }>())!
        .n,
    ).toBe(0);
  });
});
