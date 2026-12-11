import type { DecodedEmail } from '../application/email-dispatcher';
export class MemoryEmailSender {
  readonly deliveries = new Map<string, { template: string; at: number }>();
  constructor(
    private now: () => number,
    private authSink?: (
      mail: { to: string; url: string; expiresAt: number },
      id: string,
    ) => Promise<void>,
  ) {}
  async send(mail: DecodedEmail, template: string, id: string) {
    if (template !== 'BUSINESS_NOTIFICATION' && this.authSink)
      await this.authSink({ to: mail.to, url: mail.url!, expiresAt: mail.expiresAt! }, id);
    this.deliveries.set(id, { template, at: this.now() });
    if (this.deliveries.size > 100) this.deliveries.delete(this.deliveries.keys().next().value!);
    return 'test/' + id;
  }
}
