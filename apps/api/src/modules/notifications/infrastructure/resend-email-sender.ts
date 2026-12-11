import type { DecodedEmail, EmailSenderPort } from '../application/email-dispatcher';
import type { Bindings } from '../../../platform/bindings';
import type { DeliveryMode } from '../domain/email-task';
import { MemoryEmailSender } from './memory-email-sender';
export class ResendEmailSender implements EmailSenderPort {
  constructor(
    private env: Bindings,
    private memory: MemoryEmailSender,
  ) {}
  async send(mail: DecodedEmail, template: string, id: string, mode: DeliveryMode) {
    if (mode === 'TEST') {
      if (this.env.MAIL_MODE !== 'test') throw new Error('MODE_MISMATCH');
      return this.memory.send(mail, template, id);
    }
    if (this.env.MAIL_MODE === 'test') throw new Error('MODE_MISMATCH');
    const business = template === 'BUSINESS_NOTIFICATION';
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': id,
      },
      body: JSON.stringify({
        from: this.env.MAIL_FROM,
        to: [mail.to],
        subject: business ? 'UniMarket: nueva notificación' : 'UniMarket: acceso a tu cuenta',
        text: business
          ? 'Hay una actualización en tu operación. Visita ' + this.env.APP_ORIGIN + mail.targetPath
          : `Abre este enlace para continuar: ${mail.url}\nVálido por 24 horas desde su emisión.`,
      }),
    });
    if (!response.ok) throw new Error('PROVIDER_FAILED');
    const body = (await response.json()) as { id?: string };
    return body.id ?? id;
  }
}
