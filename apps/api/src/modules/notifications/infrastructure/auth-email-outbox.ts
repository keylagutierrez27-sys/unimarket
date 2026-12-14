import type { Security } from '../../users/application/ports';
import type { Bindings } from '../../../platform/bindings';
import { sql, type Database } from '../../../platform/d1';
import {
  EmailDispatcher,
  type EmailTaskRepository,
  type QueuedEmail,
  type DecodedEmail,
} from '../application/email-dispatcher';
import { MemoryEmailSender } from './memory-email-sender';
import { HttpEmailSender } from './http-email-sender';
export interface AuthEmail {
  to: string;
  url: string;
  expiresAt: number;
}
export type EmailSink = (email: AuthEmail, taskId: string) => Promise<void>;
export class AuthEmailOutbox {
  readonly simulated: MemoryEmailSender['deliveries'];
  private dispatcher: EmailDispatcher;
  constructor(
    db: Database,
    security: Security,
    env: Bindings,
    now: () => number,
    sink?: EmailSink,
  ) {
    const memory = new MemoryEmailSender(now, sink);
    this.simulated = memory.deliveries;
    const tasks: EmailTaskRepository = {
      due: async (now) =>
        (
          await sql(
            db,
            "SELECT id,template,delivery_mode AS mode,encrypted_payload AS encrypted,first_attempt_at AS firstAttempt FROM notifications_email_tasks WHERE next_attempt_at<=? AND template IN ('VERIFY_EMAIL','RESET_PASSWORD','BUSINESS_NOTIFICATION') AND (status IN ('PENDING','FAILED') OR (status='SENDING' AND lease_until<=?)) ORDER BY created_at,id LIMIT 20",
            now,
            now,
          ).all<QueuedEmail>()
        ).results,
      claim: async (id, now, lease, mode) => {
        const r = await sql(
          db,
          "UPDATE notifications_email_tasks SET status='SENDING',attempts=attempts+1,lease_until=?,lease_token=?,last_attempt_at=?,first_attempt_at=COALESCE(first_attempt_at,?),delivery_mode=COALESCE(delivery_mode,?) WHERE id=? AND next_attempt_at<=? AND (status IN ('PENDING','FAILED') OR (status='SENDING' AND lease_until<=?)) RETURNING attempts",
          now + 60,
          lease,
          now,
          now,
          mode,
          id,
          now,
          now,
        ).first<{ attempts: number }>();
        return r?.attempts ?? null;
      },
      manualReview: async (id, now) => {
        await sql(
          db,
          "UPDATE notifications_email_tasks SET status='FAILED',last_error_code='MANUAL_REVIEW_REQUIRED',next_attempt_at=253402300799,lease_until=NULL,lease_token=NULL WHERE id=? AND (status IN ('PENDING','FAILED') OR lease_until<=?)",
          id,
          now,
        ).run();
      },
      finish: async (id, lease, r) => {
        await sql(
          db,
          'UPDATE notifications_email_tasks SET status=?,sent_at=CASE WHEN ?=1 THEN ? ELSE sent_at END,simulated_at=CASE WHEN ?=1 THEN ? ELSE simulated_at END,provider_message_id=COALESCE(?,provider_message_id),next_attempt_at=?,last_error_code=?,lease_until=NULL,lease_token=NULL WHERE id=? AND lease_token=?',
          r.status,
          r.status === 'SENT' ? 1 : 0,
          r.now,
          r.simulated ? 1 : 0,
          r.now,
          r.providerId ?? null,
          r.nextAttempt,
          r.error,
          id,
          lease,
        ).run();
      },
    };
    this.dispatcher = new EmailDispatcher(
      tasks,
      new HttpEmailSender(env, memory),
      async (v) => JSON.parse(await security.decrypt(v)) as DecodedEmail,
      now,
      () => security.id(),
      env.MAIL_MODE === 'test' ? 'TEST' : env.MAIL_MODE === 'brevo' ? 'BREVO' : 'RESEND',
    );
  }
  flush() {
    return this.dispatcher.flush();
  }
}
