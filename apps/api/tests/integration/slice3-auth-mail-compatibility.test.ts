import { it, expect, vi } from 'vitest';
import { fixture } from '../support/fixture';
import { AuthEmailOutbox } from '../../src/modules/notifications/infrastructure/auth-email-outbox';
it('dispatches legacy auth and typed business independently, TEST never fetches; concurrent leases send once', async () => {
  const f = await fixture(),
    a = await f.student(),
    db = f.bindings.DB;
  await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
  await f.mail.flush();
  const old = await db
    .prepare('SELECT id FROM notifications_email_tasks WHERE user_id=? LIMIT 1')
    .bind(a.id)
    .first<{ id: string }>();
  await db
    .prepare('UPDATE notifications_email_tasks SET delivery_mode=NULL WHERE id=?')
    .bind(old!.id)
    .run();
  const event = crypto.randomUUID(),
    task = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        "INSERT INTO notifications_events(id,event_type,aggregate_type,aggregate_id,payload_json,created_at) VALUES(?,'TEST_EVENT','AGREEMENT',?,'{}',?)",
      )
      .bind(event, crypto.randomUUID(), f.now()),
    db
      .prepare(
        "INSERT INTO notifications_email_tasks(id,event_id,user_id,template,encrypted_payload,key_version,next_attempt_at,created_at,delivery_mode) VALUES(?,?,?,'BUSINESS_NOTIFICATION',?,'v1',?,?,'TEST')",
      )
      .bind(
        task,
        event,
        a.id,
        await f.security.encrypt(
          JSON.stringify({
            kind: 'BUSINESS_NOTIFICATION',
            to: 'synthetic@unsch.edu.pe',
            eventType: 'TEST_EVENT',
            targetPath: '/notificaciones',
          }),
        ),
        f.now(),
        f.now(),
      ),
  ]);
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected network'));
  try {
    await Promise.all([f.mail.flush(), f.mail.flush()]);
    expect(network).not.toHaveBeenCalled();
    const row = await db
      .prepare(
        'SELECT status,attempts,delivery_mode,simulated_at FROM notifications_email_tasks WHERE id=?',
      )
      .bind(task)
      .first();
    expect(row).toEqual({
      status: 'SENT',
      attempts: 1,
      delivery_mode: 'TEST',
      simulated_at: f.now(),
    });
    expect(
      (
        await db
          .prepare('SELECT delivery_mode FROM notifications_email_tasks WHERE id=?')
          .bind(old!.id)
          .first<{ delivery_mode: string | null }>()
      )?.delivery_mode,
    ).toBeNull();
  } finally {
    network.mockRestore();
  }
});
it('provider failure preserves durable task; stale dedup window requires manual review and expired auth is not sent', async () => {
  const f = await fixture(),
    u = await f.student(),
    db = f.bindings.DB;
  await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
  await f.mail.flush();
  const task = await db
    .prepare('SELECT id FROM notifications_email_tasks WHERE user_id=?')
    .bind(u.id)
    .first<{ id: string }>();
  await db
    .prepare(
      "UPDATE notifications_email_tasks SET status='PENDING',delivery_mode='RESEND',sent_at=NULL WHERE id=?",
    )
    .bind(task!.id)
    .run();
  const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('provider down'));
  try {
    const outbox = new AuthEmailOutbox(
      db,
      f.security,
      { ...f.bindings, MAIL_MODE: 'resend', RESEND_API_KEY: 'synthetic-test-key' },
      f.now,
    );
    await outbox.flush();
    expect(network).toHaveBeenCalledTimes(1);
    expect(
      (
        await db
          .prepare('SELECT status FROM notifications_email_tasks WHERE id=?')
          .bind(task!.id)
          .first<{ status: string }>()
      )?.status,
    ).toBe('FAILED');
    await db
      .prepare(
        'UPDATE notifications_email_tasks SET first_attempt_at=?,next_attempt_at=? WHERE id=?',
      )
      .bind(f.now() - 86401, f.now(), task!.id)
      .run();
    await outbox.flush();
    expect(network).toHaveBeenCalledTimes(1);
    expect(
      (
        await db
          .prepare('SELECT last_error_code FROM notifications_email_tasks WHERE id=?')
          .bind(task!.id)
          .first<{ last_error_code: string }>()
      )?.last_error_code,
    ).toBe('MANUAL_REVIEW_REQUIRED');
  } finally {
    network.mockRestore();
  }
});

it('expires legacy auth envelopes before any TEST or provider send', async () => {
  const f = await fixture(),
    u = await f.student(),
    db = f.bindings.DB;
  await f.request('/auth/forgot-password', 'POST', { email: 'a@unsch.edu.pe' });
  await f.mail.flush();
  const task = await db
    .prepare('SELECT id FROM notifications_email_tasks WHERE user_id=?')
    .bind(u.id)
    .first<{ id: string }>();
  await db
    .prepare(
      "UPDATE notifications_email_tasks SET status='PENDING',sent_at=NULL,first_attempt_at=NULL,next_attempt_at=?,encrypted_payload=?,delivery_mode='TEST' WHERE id=?",
    )
    .bind(
      f.now(),
      await f.security.encrypt(
        JSON.stringify({
          to: 'synthetic@unsch.edu.pe',
          url: 'https://unimarket.test/verificar#token=synthetic',
          expiresAt: f.now() - 1,
        }),
      ),
      task!.id,
    )
    .run();
  const before = f.mails.length;
  await f.mail.flush();
  expect(f.mails.length).toBe(before);
  expect(
    (
      await db
        .prepare('SELECT last_error_code FROM notifications_email_tasks WHERE id=?')
        .bind(task!.id)
        .first<{ last_error_code: string }>()
    )?.last_error_code,
  ).toBe('TOKEN_EXPIRED');
});
