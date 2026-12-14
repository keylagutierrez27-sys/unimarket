import type { Hono } from 'hono';
import { z } from 'zod';
import * as contracts from '@unimarket/contracts/slice3';
import type { Slice3Operations, Call } from '../../../platform/application/slice3-operation-ports';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { boundedMultipart } from '../../../platform/http/multipart';
import { AppError } from '../../../platform/application/errors';
export function mountAdministration(app: Hono<HttpEnv>, service: Slice3Operations) {
  app.get('/api/v1/admin/listings', async (c) => {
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
    query['q'] = z.string().min(1).optional().parse(c.req.query('q'));
    query['restricted'] = z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional()
      .parse(c.req.query('restricted'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listModerationListings',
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
  app.post('/api/v1/admin/listings/:listingId/moderation', async (c) => {
    const params: Record<string, string> = {
      listingId: z.string().uuid().parse(c.req.param('listingId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'moderateListing',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ModerateSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/admin/users', async (c) => {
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
    query['q'] = z.string().min(1).optional().parse(c.req.query('q'));
    query['enabled'] = z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional()
      .parse(c.req.query('enabled'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listModerationUsers',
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
  app.post('/api/v1/admin/users/:userId/moderation', async (c) => {
    const params: Record<string, string> = {
      userId: z.string().uuid().parse(c.req.param('userId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'moderateStudentAccount',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ModerateSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/admin/categories', async (c) => {
    const params: Record<string, string> = { admin: 'true' };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listAdminCategories',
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
  app.post('/api/v1/admin/categories', async (c) => {
    const params: Record<string, string> = { admin: 'true' };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'createCategory',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.CreateCategorySchema.parse(await jsonBody(c));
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
  app.patch('/api/v1/admin/categories/:categoryId', async (c) => {
    const params: Record<string, string> = {
      categoryId: z.string().min(1).parse(c.req.param('categoryId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'updateCategory',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.UpdateCategorySchema.parse(await jsonBody(c));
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
  app.delete('/api/v1/admin/categories/:categoryId', async (c) => {
    const params: Record<string, string> = {
      categoryId: z.string().min(1).parse(c.req.param('categoryId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'deactivateCategory',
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
  app.get('/api/v1/admin/audit', async (c) => {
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
    query['from'] = z.string().datetime({ offset: true }).parse(c.req.query('from'));
    query['to'] = z.string().datetime({ offset: true }).parse(c.req.query('to'));
    query['actorId'] = z.string().min(1).optional().parse(c.req.query('actorId'));
    query['action'] = z.string().min(1).optional().parse(c.req.query('action'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listAuditEntries',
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
  app.get('/api/v1/admin/dashboard', async (c) => {
    const params: Record<string, string> = { admin: 'true' };
    const query: Record<string, unknown> = {};
    query['from'] = z.string().datetime({ offset: true }).parse(c.req.query('from'));
    query['to'] = z.string().datetime({ offset: true }).parse(c.req.query('to'));
    query['categoryId'] = z.string().min(1).optional().parse(c.req.query('categoryId'));
    query['facultyId'] = z.string().min(1).optional().parse(c.req.query('facultyId'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getOperationalDashboard',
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
  app.get('/api/v1/admin/reports/:kind/export.xlsx', async (c) => {
    const params: Record<string, string> = {
      kind: z.string().min(1).parse(c.req.param('kind')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    query['from'] = z.string().datetime({ offset: true }).parse(c.req.query('from'));
    query['to'] = z.string().datetime({ offset: true }).parse(c.req.query('to'));
    query['categoryId'] = z.string().min(1).optional().parse(c.req.query('categoryId'));
    query['facultyId'] = z.string().min(1).optional().parse(c.req.query('facultyId'));
    query['fingerprint'] = z.string().min(1).parse(c.req.query('fingerprint'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'exportOperationalXlsx',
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
  app.get('/api/v1/admin/mail/tasks', async (c) => {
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
      .enum(['PENDING', 'SENDING', 'SENT', 'FAILED'])
      .optional()
      .parse(c.req.query('status'));
    query['mode'] = z
      .enum(['TEST', 'RESEND', 'BREVO', 'LEGACY_UNKNOWN'])
      .optional()
      .parse(c.req.query('mode'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listEmailTaskMetadata',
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
  app.post('/api/v1/admin/mail/tasks/:taskId/retry', async (c) => {
    const params: Record<string, string> = {
      taskId: z.string().uuid().parse(c.req.param('taskId')),
      admin: 'true',
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'retryFailedEmailTask',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.RetryEmailSchema.parse(await jsonBody(c));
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
}
