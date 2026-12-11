import type { Hono } from 'hono';
import { z } from 'zod';
import * as contracts from '@unimarket/contracts/slice3';
import type { Slice3Operations, Call } from '../../../platform/application/slice3-operation-ports';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { boundedMultipart } from '../../../platform/http/multipart';
import { AppError } from '../../../platform/application/errors';
import type { TrustService } from '../application/trust-service';
export function mountTrust(app: Hono<HttpEnv>, service: TrustService) {
  app.get('/api/v1/users/:userId/reviews', async (c) => {
    const params: Record<string, string> = {
      userId: z.string().uuid().parse(c.req.param('userId')),
    };
    const query: Record<string, unknown> = {};
    query['page'] = z.coerce.number().int().min(1).optional().parse(c.req.query('page'));
    query['pageSize'] = z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .parse(c.req.query('pageSize'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listPublicReviews',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/agreements/:agreementId/reviews', async (c) => {
    const params: Record<string, string> = {
      agreementId: z.string().uuid().parse(c.req.param('agreementId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'submitCompletedAgreementReview',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.CreateReviewSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 201);
  });
  app.get('/api/v1/me/incidents', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    query['page'] = z.coerce.number().int().min(1).optional().parse(c.req.query('page'));
    query['pageSize'] = z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .parse(c.req.query('pageSize'));
    query['status'] = z
      .enum(['OPEN', 'IN_REVIEW', 'RESOLVED'])
      .optional()
      .parse(c.req.query('status'));
    query['agreementId'] = z.string().min(1).optional().parse(c.req.query('agreementId'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listOwnIncidents',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/incidents', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'createIncident',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.CreateIncidentSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 201);
  });
  app.get('/api/v1/incidents/:incidentId', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getAuthorizedIncident',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/incidents/:incidentId/evidence', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'attachPrivateIncidentEvidence',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    const form = await boundedMultipart(c);
    if ([...form.keys()].some((k) => !['file', 'expectedVersion'].includes(k)))
      throw new AppError(422, 'VALIDATION_ERROR', 'Campo no permitido');
    call.body = {
      expectedVersion: z.coerce.number().int().min(1).parse(form.get('expectedVersion')),
    };
    const file = form.get('file');
    if (!(file instanceof File)) throw new AppError(422, 'VALIDATION_ERROR', 'Archivo requerido');
    const result: unknown = await service.attach(
      call,
      new Uint8Array(await file.arrayBuffer()),
      file.type,
    );
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 201);
  });
  app.get('/api/v1/incidents/:incidentId/evidence/:mediaId', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      mediaId: z.string().uuid().parse(c.req.param('mediaId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getPrivateIncidentEvidence',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.get('/api/v1/admin/incidents', async (c) => {
    const params: Record<string, string> = { admin: 'true' };
    const query: Record<string, unknown> = {};
    query['page'] = z.coerce.number().int().min(1).optional().parse(c.req.query('page'));
    query['pageSize'] = z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .optional()
      .parse(c.req.query('pageSize'));
    query['status'] = z
      .enum(['OPEN', 'IN_REVIEW', 'RESOLVED'])
      .optional()
      .parse(c.req.query('status'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listAdminIncidentMetadata',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.get('/api/v1/admin/incidents/:incidentId', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getAssignedAdminIncident',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/admin/incidents/:incidentId/assignments', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'assignIncidentReviewer',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.AssignReviewerSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 201);
  });
  app.delete('/api/v1/admin/incidents/:incidentId/assignments/:adminId', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      adminId: z.string().uuid().parse(c.req.param('adminId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'revokeIncidentReviewer',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ReasonedVersionSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/admin/incidents/:incidentId/review', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'startIncidentReview',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ReasonedVersionSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.get('/api/v1/admin/incidents/:incidentId/resolutions', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listIncidentResolutions',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: '',
    };
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 200);
  });
  app.post('/api/v1/admin/incidents/:incidentId/resolutions', async (c) => {
    const params: Record<string, string> = {
      incidentId: z.string().uuid().parse(c.req.param('incidentId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'resolveIncident',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ReasonedVersionSchema.parse(await jsonBody(c));
    const result = await service.run(call);
    c.header('Cache-Control', 'no-store');
    if (result && typeof result === 'object' && 'download' in result) {
      const r = result as { download: Uint8Array; mime: string; filename: string };
      c.header('Content-Type', r.mime);
      c.header('Content-Disposition', 'attachment; filename="' + r.filename + '"');
      c.header('X-Content-Type-Options', 'nosniff');
      return c.body(new Uint8Array(r.download));
    }
    return c.json(result as Record<string, unknown>, 201);
  });
}
