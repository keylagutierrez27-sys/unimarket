import type { DecodedEmail, EmailSenderPort } from '../application/email-dispatcher';
import type { Bindings } from '../../../platform/bindings';
import type { DeliveryMode } from '../domain/email-task';
import { MemoryEmailSender } from './memory-email-sender';

/** HTTP-only transports, compatible with Workers; queued tasks stay pinned to their provider. */
export class HttpEmailSender implements EmailSenderPort {
  constructor(
    private env: Bindings,
    private memory: MemoryEmailSender,
  ) {}
  async send(mail: DecodedEmail, template: string, id: string, mode: DeliveryMode) {
    if (mode === 'TEST') {
      if (this.env.MAIL_MODE !== 'test') throw new Error('MODE_MISMATCH');
      return this.memory.send(mail, template, id);
    }
    if (this.env.MAIL_MODE !== mode.toLowerCase()) throw new Error('MODE_MISMATCH');
    const business = template === 'BUSINESS_NOTIFICATION';
    const subject = business
      ? 'UniMarket: nueva notificación'
      : template === 'VERIFY_EMAIL'
        ? 'UniMarket: activa tu correo institucional'
        : 'UniMarket: recupera tu contraseña';
    const text = business
      ? 'Hay una actualización en tu operación. Visita ' +
        (mail.url || (this.env.APP_BASE_URL || this.env.APP_ORIGIN) + mail.targetPath)
      : `Abre este enlace para continuar: ${mail.url}\nVálido por 24 horas desde su emisión.`;
    const escape = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const html = business
      ? `<p>${escape(text)}</p>`
      : `<p>Abre el enlace para continuar:</p><p><a href="${escape(mail.url!)}">${template === 'VERIFY_EMAIL' ? 'Activar mi cuenta' : 'Restablecer contraseña'}</a></p><p>Válido por 24 horas desde su emisión.</p>`;
    let response: Response;
    if (mode === 'BREVO') {
      if (!this.env.BREVO_API_KEY || !this.env.MAIL_FROM)
        throw new Error('PROVIDER_NOT_CONFIGURED');
      const from = this.env.MAIL_FROM.trim();
      const named = /^(.*?)\s*<([^<>]+)>$/.exec(from);
      const sender = named ? { name: named[1]!.trim(), email: named[2]!.trim() } : { email: from };
      response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': this.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender,
          to: [{ email: mail.to }],
          subject,
          textContent: text,
          htmlContent: html,
          headers: { IdempotencyKey: id },
        }),
      });
    } else {
      if (!this.env.RESEND_API_KEY || !this.env.MAIL_FROM)
        throw new Error('PROVIDER_NOT_CONFIGURED');
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': id,
        },
        body: JSON.stringify({ from: this.env.MAIL_FROM, to: [mail.to], subject, text, html }),
      });
    }
    if (!response.ok) throw new Error('PROVIDER_FAILED');
    const body = (await response.json()) as { id?: string; messageId?: string };
    const providerId = mode === 'BREVO' ? body.messageId : body.id;
    if (!providerId) throw new Error('INVALID_PROVIDER_RESPONSE');
    return providerId;
  }
}
