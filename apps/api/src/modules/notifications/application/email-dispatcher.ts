import { needsManualReview, retryAt, type DeliveryMode } from '../domain/email-task';
import { isSafeNotificationPath } from '../domain/notification';
export interface QueuedEmail {
  id: string;
  template: string;
  mode: DeliveryMode | null;
  encrypted: string;
  firstAttempt: number | null;
}
export interface DecodedEmail {
  to: string;
  url?: string;
  expiresAt?: number;
  kind?: string;
  eventType?: string;
  targetPath?: string;
}
export interface EmailTaskRepository {
  due(now: number): Promise<QueuedEmail[]>;
  claim(id: string, now: number, lease: string, mode: DeliveryMode): Promise<number | null>;
  manualReview(id: string, now: number): Promise<void>;
  finish(
    id: string,
    lease: string,
    result: {
      status: 'SENT' | 'FAILED';
      now: number;
      nextAttempt: number;
      error: string | null;
      simulated: boolean;
      providerId?: string;
    },
  ): Promise<void>;
}
export interface EmailSenderPort {
  send(mail: DecodedEmail, template: string, taskId: string, mode: DeliveryMode): Promise<string>;
}
export class EmailDispatcher {
  constructor(
    private tasks: EmailTaskRepository,
    private sender: EmailSenderPort,
    private decode: (encrypted: string) => Promise<DecodedEmail>,
    private now: () => number,
    private id: () => string,
    private configuredMode: DeliveryMode,
  ) {}
  async flush() {
    const now = this.now();
    for (const row of await this.tasks.due(now)) {
      if (needsManualReview(row.mode, row.firstAttempt, now)) {
        await this.tasks.manualReview(row.id, now);
        continue;
      }
      const mode = row.mode ?? this.configuredMode,
        lease = this.id(),
        attempts = await this.tasks.claim(row.id, now, lease, mode);
      if (attempts === null) continue;
      try {
        const mail = await this.decode(row.encrypted),
          business = row.template === 'BUSINESS_NOTIFICATION';
        if (
          business
            ? mail.kind !== 'BUSINESS_NOTIFICATION' ||
              !mail.eventType ||
              !isSafeNotificationPath(mail.targetPath ?? '')
            : !mail.url || !Number.isFinite(mail.expiresAt)
        )
          throw new Error('INVALID_ENVELOPE');
        if (!business && mail.expiresAt! <= now) {
          await this.tasks.finish(row.id, lease, {
            status: 'FAILED',
            now,
            nextAttempt: 253402300799,
            error: 'TOKEN_EXPIRED',
            simulated: false,
          });
          continue;
        }
        const providerId = await this.sender.send(mail, row.template, row.id, mode);
        await this.tasks.finish(row.id, lease, {
          status: 'SENT',
          now,
          nextAttempt: now,
          error: null,
          simulated: mode === 'TEST',
          providerId,
        });
      } catch {
        await this.tasks.finish(row.id, lease, {
          status: 'FAILED',
          now,
          nextAttempt: retryAt(now, attempts),
          error: 'DELIVERY_FAILED',
          simulated: false,
        });
      }
    }
  }
}
