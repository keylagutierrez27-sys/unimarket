import { describe, it, expect } from 'vitest';
import { fixture } from '../support/fixture';
describe('migraciones D1 operativas', () => {
  it('incluye ocho módulos, semillas e integridad referencial', async () => {
    const f = await fixture();
    const tables = (
      await f.bindings.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{
        name: string;
      }>()
    ).results.map((r) => r.name);
    for (const prefix of [
      'users_',
      'catalog_',
      'tutoring_',
      'agreements_',
      'payments_',
      'trust_',
      'notifications_',
      'administration_',
    ])
      expect(tables.some((t) => t.startsWith(prefix))).toBe(true);
    for (const [table, n] of [
      ['catalog_categories', 7],
      ['users_faculties', 9],
      ['users_schools', 28],
      ['users_accounts', 0],
    ] as const)
      expect(
        (await f.bindings.DB.prepare(`SELECT count(*) n FROM ${table}`).first<{ n: number }>())!.n,
      ).toBe(n);
    expect((await f.bindings.DB.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    expect(Object.values((await f.bindings.DB.prepare('PRAGMA quick_check').first())!)).toEqual([
      'ok',
    ]);
  });
  it('CAS inválido revierte todas las escrituras del batch', async () => {
    const f = await fixture(),
      a = await f.student();
    const before = (await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state').first<{
      revision: number;
    }>())!.revision;
    await expect(
      f.bindings.DB.batch([
        f.bindings.DB.prepare(
          "INSERT INTO administration_mutation_guards(operation_id,entity_type,entity_id,actor_id,expected_version,created_at) VALUES('op','PROFILE',?,?,999,?)",
        ).bind(a.id, a.id, f.now()),
        f.bindings.DB.prepare(
          "UPDATE users_profiles SET display_name='No debe ocurrir' WHERE user_id=?",
        ).bind(a.id),
      ]),
    ).rejects.toThrow();
    expect(
      (await f.bindings.DB.prepare('SELECT revision FROM catalog_cache_state').first<{
        revision: number;
      }>())!.revision,
    ).toBe(before);
    expect(
      (await f.bindings.DB.prepare('SELECT display_name FROM users_profiles WHERE user_id=?')
        .bind(a.id)
        .first<{ display_name: string }>())!.display_name,
    ).toBe('Estudiante de prueba');
  });
  it('restricciones de precios y sesión se sostienen fuera de HTTP', async () => {
    const f = await fixture(),
      a = await f.student();
    await expect(
      f.bindings.DB.prepare(
        "INSERT INTO catalog_listings(id,owner_id,type,category_id,title,description,search_text,price_kind,price_cents,condition,status,created_at,updated_at) VALUES('x',?,'PRODUCT','cat-libros','Libro útil','Descripción del libro','libro','FIXED',0,'GOOD','PAUSED',?,?)",
      )
        .bind(a.id, f.now(), f.now())
        .run(),
    ).rejects.toThrow();
    await f.bindings.DB.prepare("UPDATE users_accounts SET role='ADMIN' WHERE id=?")
      .bind(a.id)
      .run();
    await expect(
      f.bindings.DB.prepare(
        "INSERT INTO users_sessions(id,user_id,auth_version,created_at,expires_at) VALUES('invalid',?,1,?,?)",
      )
        .bind(a.id, f.now(), f.now() + 86400)
        .run(),
    ).rejects.toThrow();
  });
});
