import type { Security } from '../../users/application/ports';
import type { Bindings } from '../../../platform/bindings';
import { sql, type Database } from '../../../platform/d1';
export interface AuthEmail {
  to: string;
  url: string;
  expiresAt: number;
}
export type EmailSink = (email: AuthEmail, taskId: string) => Promise<void>;
export class AuthEmailOutbox {
  constructor(
    private db: Database,
    private security: Security,
    private env: Bindings,
    private now: () => number,
    private testSink?: EmailSink,
  ) {}
  async flush() {
    const now = this.now();
    const rows = await sql(
      this.db,
      "SELECT id,encrypted_payload FROM notifications_email_tasks WHERE next_attempt_at<=? AND (status IN ('PENDING','FAILED') OR (status='SENDING' AND lease_until<=?)) ORDER BY created_at LIMIT 20",
      now,
      now,
    ).all<{ id: string; encrypted_payload: string }>();
    for (const row of rows.results) {
      const claim = await sql(
        this.db,
        "UPDATE notifications_email_tasks SET status='SENDING',attempts=attempts+1,lease_until=? WHERE id=? AND (status IN ('PENDING','FAILED') OR (status='SENDING' AND lease_until<=?)) RETURNING attempts",
        now + 60,
        row.id,
        now,
      ).first<{ attempts: number }>();
      if (!claim) continue;
      try {
        const mail = JSON.parse(await this.security.decrypt(row.encrypted_payload)) as AuthEmail;
        if (mail.expiresAt <= now) {
          await sql(
            this.db,
            "UPDATE notifications_email_tasks SET status='FAILED',last_error_code='TOKEN_EXPIRED',next_attempt_at=?,lease_until=NULL WHERE id=?",
            253402300799,
            row.id,
          ).run();
          continue;
        }
        if (this.env.MAIL_MODE === 'test') {
          if (this.testSink) await this.testSink(mail, row.id);
          else {
            await sql(
              this.db,
              "UPDATE notifications_email_tasks SET status='PENDING',lease_until=NULL,next_attempt_at=? WHERE id=?",
              now + 300,
              row.id,
            ).run();
            continue;
          }
        } else {
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
              'Idempotency-Key': row.id,
            },
            body: JSON.stringify({
              from: this.env.MAIL_FROM,
              to: [mail.to],
              subject: 'UniMarket: acceso a tu cuenta',
              text: `Abre este enlace para continuar: ${mail.url}\nVálido por 24 horas desde su emisión.`,
            }),
          });
          if (!response.ok) throw new Error('PROVIDER_FAILED');
        }
        await sql(
          this.db,
          "UPDATE notifications_email_tasks SET status='SENT',sent_at=?,lease_until=NULL,last_error_code=NULL WHERE id=?",
          now,
          row.id,
        ).run();
      } catch {
        await sql(
          this.db,
          "UPDATE notifications_email_tasks SET status='FAILED',last_error_code='DELIVERY_FAILED',next_attempt_at=?,lease_until=NULL WHERE id=?",
          now + Math.min(3600, 30 * 2 ** Math.min(claim.attempts, 6)),
          row.id,
        ).run();
      }
    }
  }
}
