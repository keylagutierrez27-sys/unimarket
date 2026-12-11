import type { Hono } from 'hono';
import { z } from 'zod';
import * as contracts from '@unimarket/contracts/slice3';
import type { Slice3Operations, Call } from '../../../platform/application/slice3-operation-ports';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { boundedMultipart } from '../../../platform/http/multipart';
import { AppError } from '../../../platform/application/errors';
export function mountTutoring(app: Hono<HttpEnv>, service: Slice3Operations) {
  app.get('/api/v1/tutoring/offers', async (c) => {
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
    query['q'] = z.string().min(1).optional().parse(c.req.query('q'));
    query['course'] = z.string().min(1).optional().parse(c.req.query('course'));
    query['schoolId'] = z.string().min(1).optional().parse(c.req.query('schoolId'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listTutoringOffers',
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
  app.get('/api/v1/tutoring/offers/:listingId', async (c) => {
    const params: Record<string, string> = {
      listingId: z.string().uuid().parse(c.req.param('listingId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getTutoringOffer',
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
  app.put('/api/v1/me/tutoring/offers/:listingId', async (c) => {
    const params: Record<string, string> = {
      listingId: z.string().uuid().parse(c.req.param('listingId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'upsertTutoringOffer',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.UpsertOfferSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/tutoring/tutors/:tutorId/availability', async (c) => {
    const params: Record<string, string> = {
      tutorId: z.string().uuid().parse(c.req.param('tutorId')),
    };
    const query: Record<string, unknown> = {};
    query['from'] = z.string().datetime({ offset: true }).parse(c.req.query('from'));
    query['to'] = z.string().datetime({ offset: true }).parse(c.req.query('to'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from || to - from > 31 * 86400000)
        throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listPublicFreeAvailability',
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
  app.get('/api/v1/me/tutoring/availability', async (c) => {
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
    query['from'] = z.string().datetime({ offset: true }).parse(c.req.query('from'));
    query['to'] = z.string().datetime({ offset: true }).parse(c.req.query('to'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from || to - from > 31 * 86400000)
        throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listOwnAvailability',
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
  app.post('/api/v1/me/tutoring/availability', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from || to - from > 31 * 86400000)
        throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'createAvailability',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.CreateAvailabilitySchema.parse(await jsonBody(c));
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
  app.patch('/api/v1/me/tutoring/availability/:availabilityId', async (c) => {
    const params: Record<string, string> = {
      availabilityId: z.string().uuid().parse(c.req.param('availabilityId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from || to - from > 31 * 86400000)
        throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'updateAvailability',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.UpdateAvailabilitySchema.parse(await jsonBody(c));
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
  app.delete('/api/v1/me/tutoring/availability/:availabilityId', async (c) => {
    const params: Record<string, string> = {
      availabilityId: z.string().uuid().parse(c.req.param('availabilityId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from || to - from > 31 * 86400000)
        throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'deactivateAvailability',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ExpectedVersionSchema.parse(await jsonBody(c));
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
  app.post('/api/v1/tutoring/reservations', async (c) => {
    const params: Record<string, string> = {};
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'createAcceptedAgreementReservation',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.CreateReservationSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/me/tutoring/reservations', async (c) => {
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
    query['role'] = z.enum(['tutor', 'student']).optional().parse(c.req.query('role'));
    query['status'] = z
      .enum(['REQUESTED', 'PENDING_PAYMENT', 'CONFIRMED', 'REJECTED', 'CANCELLED'])
      .optional()
      .parse(c.req.query('status'));
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listOwnReservations',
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
  app.get('/api/v1/tutoring/reservations/:reservationId', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getOwnReservation',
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
  app.post('/api/v1/tutoring/reservations/:reservationId/confirmation', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'confirmPaidReservation',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ExpectedVersionSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/tutoring/reservations/:reservationId/session-access', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'getPaidSessionAccess',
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
  app.put('/api/v1/tutoring/reservations/:reservationId/session-access', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'setSessionAccess',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.SetSessionAccessSchema.parse(await jsonBody(c));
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
  app.get('/api/v1/tutoring/reservations/:reservationId/reschedules', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'listReschedules',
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
  app.post('/api/v1/tutoring/reservations/:reservationId/reschedules', async (c) => {
    const params: Record<string, string> = {
      reservationId: z.string().uuid().parse(c.req.param('reservationId')),
    };
    const query: Record<string, unknown> = {};
    if (query.from && query.to) {
      const from = Date.parse(String(query.from)),
        to = Date.parse(String(query.to));
      if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
    }
    const call: Call = {
      operation: 'proposeReschedule',
      actor: c.get('actor') ?? null,
      params,
      query,
      body: {},
      key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
    };
    call.body = contracts.ProposeRescheduleSchema.parse(await jsonBody(c));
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
  app.post(
    '/api/v1/tutoring/reservations/:reservationId/reschedules/:proposalId/decision',
    async (c) => {
      const params: Record<string, string> = {
        reservationId: z.string().uuid().parse(c.req.param('reservationId')),
        proposalId: z.string().uuid().parse(c.req.param('proposalId')),
      };
      const query: Record<string, unknown> = {};
      if (query.from && query.to) {
        const from = Date.parse(String(query.from)),
          to = Date.parse(String(query.to));
        if (to <= from) throw new AppError(422, 'INVALID_RANGE', 'Rango inválido');
      }
      const call: Call = {
        operation: 'decideReschedule',
        actor: c.get('actor') ?? null,
        params,
        query,
        body: {},
        key: z.string().uuid().parse(c.req.header('Idempotency-Key')),
      };
      call.body = contracts.DecideRescheduleSchema.parse(await jsonBody(c));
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
    },
  );
}
