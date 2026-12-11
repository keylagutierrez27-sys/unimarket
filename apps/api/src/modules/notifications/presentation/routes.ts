import type { Hono } from 'hono';
import { z } from 'zod';
import * as contracts from '@unimarket/contracts/slice3';
import type { Slice3Operations, Call } from '../../../platform/application/slice3-operation-ports';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { boundedMultipart } from '../../../platform/http/multipart';
import { AppError } from '../../../platform/application/errors';
export function mountNotifications(app: Hono<HttpEnv>, service: Slice3Operations) {
  app.get('/api/v1/me/notifications', async (c) => {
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
    query['read'] = z.enum(['all', 'read', 'unread']).optional().parse(c.req.query('read'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listOwnNotifications',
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
  app.get('/api/v1/me/notifications/unread-count', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getUnreadCount',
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
  app.post('/api/v1/me/notifications/:notificationId/read', async (c) => {
    const params: Record<string, string> = {
      notificationId: z.string().uuid().parse(c.req.param('notificationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'readOwnNotification',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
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
  app.post('/api/v1/me/notifications/read-all', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'readAllOwnNotifications',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ReadAllSchema.parse(await jsonBody(c));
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
