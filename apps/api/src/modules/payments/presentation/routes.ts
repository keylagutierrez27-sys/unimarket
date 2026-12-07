import type { Hono, Context } from 'hono';
import { z } from 'zod';
import * as input from '@unimarket/contracts/payments';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { boundedMultipart } from '../../../platform/http/multipart';
import { AppError } from '../../../platform/application/errors';
import type { PaymentsService } from '../application/payments-service';
import type { FinancialMediaService } from '../application/financial-media-service';
const id = (c: Context<HttpEnv>, name = 'agreementId') =>
  z.string().uuid().parse(c.req.param(name));
const key = (c: Context<HttpEnv>) => z.string().uuid().parse(c.req.header('Idempotency-Key'));
function binary(data: { bytes: Uint8Array; mime: string }) {
  return new Response(new Uint8Array(data.bytes).buffer, {
    headers: {
      'Content-Type': data.mime,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...(data.mime === 'application/pdf'
        ? { 'Content-Disposition': 'attachment; filename="comprobante.pdf"' }
        : {}),
    },
  });
}
export function mountPayments(
  app: Hono<HttpEnv>,
  s: PaymentsService,
  media: FinancialMediaService,
) {
  app.get('/api/v1/me/payment-details', async (c) => c.json(await s.ownDetails(c.get('actor'))));
  app.post('/api/v1/me/payment-details', async (c) =>
    c.json(
      await s.detailsMutation(
        c.get('actor'),
        key(c),
        input.createPaymentDetails.parse(await jsonBody(c)),
      ),
      201,
    ),
  );
  app.patch('/api/v1/me/payment-details/:detailsId', async (c) =>
    c.json(
      await s.detailsMutation(
        c.get('actor'),
        key(c),
        input.updatePaymentDetails.parse(await jsonBody(c)),
        id(c, 'detailsId'),
      ),
    ),
  );
  app.delete('/api/v1/me/payment-details/:detailsId', async (c) =>
    c.json(
      await s.detailsMutation(
        c.get('actor'),
        key(c),
        input.versionCommand.parse(await jsonBody(c)),
        id(c, 'detailsId'),
        true,
      ),
    ),
  );
  app.get('/api/v1/agreements/:agreementId/payment-details', async (c) =>
    c.json(await s.instructions(c.get('actor'), id(c))),
  );
  app.get('/api/v1/agreements/:agreementId/payment-details/:detailsId/qr', async (c) =>
    binary(await media.qr(c.get('actor'), id(c), id(c, 'detailsId'))),
  );
  app.get('/api/v1/agreements/:agreementId/payment', async (c) =>
    c.json(await s.detail(c.get('actor'), id(c))),
  );
  app.post('/api/v1/agreements/:agreementId/payment-reports', async (c) =>
    c.json(
      await s.report(c.get('actor'), id(c), key(c), input.reportPayment.parse(await jsonBody(c))),
      201,
    ),
  );
  app.post('/api/v1/payments/:paymentId/confirmation', async (c) =>
    c.json(
      await s.review(
        c.get('actor'),
        id(c, 'paymentId'),
        key(c),
        input.reviewPayment.parse(await jsonBody(c)),
        false,
      ),
    ),
  );
  app.post('/api/v1/payments/:paymentId/observation', async (c) =>
    c.json(
      await s.review(
        c.get('actor'),
        id(c, 'paymentId'),
        key(c),
        input.observePayment.parse(await jsonBody(c)),
        true,
      ),
    ),
  );
  app.post('/api/v1/agreements/:agreementId/refunds', async (c) =>
    c.json(
      await s.reportRefund(
        c.get('actor'),
        id(c),
        key(c),
        input.reportRefund.parse(await jsonBody(c)),
      ),
      201,
    ),
  );
  app.post('/api/v1/payments/refunds/:refundId/confirmation', async (c) =>
    c.json(
      await s.confirmRefund(
        c.get('actor'),
        id(c, 'refundId'),
        key(c),
        input.confirmRefund.parse(await jsonBody(c)),
      ),
    ),
  );
  app.post('/api/v1/payments/media', async (c) => {
    const requestKey = key(c),
      form = await boundedMultipart(c);
    if (
      [...form.keys()].some((k) => !['file', 'purpose', 'agreementId'].includes(k)) ||
      form.getAll('file').length !== 1 ||
      form.getAll('purpose').length !== 1 ||
      form.getAll('agreementId').length > 1
    )
      throw new AppError(422, 'VALIDATION_ERROR', 'Campos de carga inválidos');
    const purpose = z
        .enum(['PAYMENT_PROOF', 'REFUND_PROOF', 'PAYMENT_QR'])
        .parse(form.get('purpose')),
      agreementId = form.has('agreementId')
        ? z.string().uuid().parse(form.get('agreementId'))
        : undefined;
    if ((purpose === 'PAYMENT_QR' && agreementId) || (purpose !== 'PAYMENT_QR' && !agreementId))
      throw new AppError(422, 'VALIDATION_ERROR', 'Contexto de archivo inválido');
    const file = form.get('file');
    if (!file || typeof file === 'string')
      throw new AppError(422, 'VALIDATION_ERROR', 'Archivo requerido');
    return c.json(
      await media.upload(
        c.get('actor'),
        requestKey,
        purpose,
        agreementId,
        new Uint8Array(await file.arrayBuffer()),
        file.type,
      ),
      201,
    );
  });
  app.get('/api/v1/me/payment-media/:mediaId', async (c) =>
    binary(await media.preview(c.get('actor'), id(c, 'mediaId'))),
  );
  app.get('/api/v1/agreements/:agreementId/evidence/:mediaId', async (c) =>
    binary(await media.evidence(c.get('actor'), id(c), id(c, 'mediaId'))),
  );
}
