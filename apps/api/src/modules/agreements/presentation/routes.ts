import type { Hono, Context } from 'hono';
import { z } from 'zod';
import * as input from '@unimarket/contracts/agreements';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import type { AgreementsService } from '../application/agreements-service';
const id = (c: Context<HttpEnv>, name = 'agreementId') =>
  z.string().uuid().parse(c.req.param(name));
const key = (c: Context<HttpEnv>) => z.string().uuid().parse(c.req.header('Idempotency-Key'));
export function mountAgreements(app: Hono<HttpEnv>, s: AgreementsService) {
  app.post('/api/v1/requests', async (c) =>
    c.json(
      await s.createRequest(c.get('actor'), key(c), input.createRequest.parse(await jsonBody(c))),
      201,
    ),
  );
  app.get('/api/v1/requests', async (c) =>
    c.json(
      await s.requests(
        c.get('actor'),
        input.listQuery
          .extend({ status: z.enum(['PENDING', 'CONTINUE', 'REJECTED']).optional() })
          .parse(c.req.query()),
      ),
    ),
  );
  app.get('/api/v1/requests/:requestId', async (c) =>
    c.json(await s.request(c.get('actor'), id(c, 'requestId'))),
  );
  app.post('/api/v1/requests/:requestId/decision', async (c) =>
    c.json(
      await s.decide(
        c.get('actor'),
        id(c, 'requestId'),
        key(c),
        input.decideRequest.parse(await jsonBody(c)),
      ),
    ),
  );
  app.post('/api/v1/requests/:requestId/agreements', async (c) =>
    c.json(
      await s.create(
        c.get('actor'),
        id(c, 'requestId'),
        key(c),
        input.createAgreement.parse(await jsonBody(c)),
      ),
      201,
    ),
  );
  app.get('/api/v1/agreements', async (c) =>
    c.json(
      await s.list(
        c.get('actor'),
        input.listQuery
          .extend({
            status: z.enum(['PENDING_ACCEPTANCE', 'ACCEPTED', 'CANCELLED', 'COMPLETED']).optional(),
          })
          .parse(c.req.query()),
      ),
    ),
  );
  app.get('/api/v1/agreements/:agreementId', async (c) =>
    c.json(await s.detail(c.get('actor'), id(c))),
  );
  app.get('/api/v1/agreements/:agreementId/versions', async (c) =>
    c.json(await s.versions(c.get('actor'), id(c))),
  );
  app.post('/api/v1/agreements/:agreementId/versions', async (c) =>
    c.json(
      await s.propose(c.get('actor'), id(c), key(c), input.proposeVersion.parse(await jsonBody(c))),
      201,
    ),
  );
  app.post('/api/v1/agreements/:agreementId/acceptances', async (c) =>
    c.json(
      await s.accept(c.get('actor'), id(c), key(c), input.acceptVersion.parse(await jsonBody(c))),
    ),
  );
  app.post('/api/v1/agreements/:agreementId/fulfillment', async (c) =>
    c.json(
      await s.delivery(
        c.get('actor'),
        id(c),
        key(c),
        input.versionCommand.parse(await jsonBody(c)),
        'FULFILLMENT',
      ),
    ),
  );
  app.post('/api/v1/agreements/:agreementId/receipt', async (c) =>
    c.json(
      await s.delivery(
        c.get('actor'),
        id(c),
        key(c),
        input.versionCommand.parse(await jsonBody(c)),
        'RECEIPT',
      ),
    ),
  );
  app.post('/api/v1/agreements/:agreementId/completion', async (c) =>
    c.json(
      await s.delivery(
        c.get('actor'),
        id(c),
        key(c),
        input.versionCommand.parse(await jsonBody(c)),
        'COMPLETE',
      ),
    ),
  );
  app.get('/api/v1/agreements/:agreementId/history', async (c) =>
    c.json(
      await s.history(
        c.get('actor'),
        id(c),
        input.listQuery.pick({ page: true, pageSize: true }).parse(c.req.query()),
      ),
    ),
  );
  app.post('/api/v1/agreements/:agreementId/cancellations', async (c) =>
    c.json(
      await s.cancel(c.get('actor'), id(c), key(c), input.cancelAgreement.parse(await jsonBody(c))),
      201,
    ),
  );
  app.post('/api/v1/agreements/:agreementId/cancellations/:cancellationId/decision', async (c) =>
    c.json(
      await s.decideCancellation(
        c.get('actor'),
        id(c),
        id(c, 'cancellationId'),
        key(c),
        input.decideCancellation.parse(await jsonBody(c)),
      ),
    ),
  );
}
