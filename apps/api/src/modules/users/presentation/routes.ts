import { AppError } from '../../../platform/application/errors';
import type { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import {
  registerInput,
  tokenInput,
  emailInput,
  loginInput,
  resetInput,
  mfaInput,
  profileInput,
} from '@unimarket/contracts/users';
import type { UsersService } from '../application/users-service';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
import { sessionMiddleware } from '../../../platform/http/session-middleware';
export function mountUsers(app: Hono<HttpEnv>, users: UsersService, secure: boolean) {
  const ip = (c: { req: { header(name: string): string | undefined } }) =>
    c.req.header('CF-Connecting-IP') ?? 'local';
  app.post('/api/v1/auth/register', async (c) => {
    const verificationToken = await users.register(registerInput.parse(await jsonBody(c)), ip(c));
    return c.json(
      {
        message: 'Si corresponde, recibirá instrucciones por correo.',
        ...(verificationToken ? { verificationToken } : {}),
      },
      202,
    );
  });
  app.post('/api/v1/auth/verify-email', async (c) => {
    await users.consumeToken(tokenInput.parse(await jsonBody(c)).token, 'VERIFY_EMAIL');
    return c.body(null, 204);
  });
  app.post('/api/v1/auth/resend-verification', async (c) => {
    const verificationToken = await users.resend(
      emailInput.parse(await jsonBody(c)).email,
      ip(c),
      'VERIFY_EMAIL',
    );
    return c.json(
      {
        message: 'Si corresponde, recibirá instrucciones por correo.',
        ...(verificationToken ? { verificationToken } : {}),
      },
      202,
    );
  });
  app.post('/api/v1/auth/forgot-password', async (c) => {
    const resetToken = await users.resend(
      emailInput.parse(await jsonBody(c)).email,
      ip(c),
      'RESET_PASSWORD',
    );
    return c.json(
      {
        message: 'Si corresponde, recibirá instrucciones por correo.',
        ...(resetToken ? { resetToken } : {}),
      },
      202,
    );
  });
  app.post('/api/v1/auth/reset-password', async (c) => {
    const b = resetInput.parse(await jsonBody(c));
    await users.consumeToken(b.token, 'RESET_PASSWORD', b.password);
    return c.body(null, 204);
  });
  const cookieOptions = {
    httpOnly: true,
    secure,
    sameSite: 'Lax' as const,
    path: '/api',
    maxAge: 86400,
  };
  app.post('/api/v1/auth/login', async (c) => {
    const b = loginInput.parse(await jsonBody(c));
    const result = await users.login(b.email, b.password, ip(c));
    if ('requiresEmailVerification' in result)
      return c.json(
        {
          error: {
            code: 'EMAIL_NOT_VERIFIED',
            message: 'Verifica tu correo antes de ingresar.',
            requestId: c.get('requestId'),
            ...(result.verificationToken ? { verificationToken: result.verificationToken } : {}),
          },
        },
        403,
      );
    if ('challengeId' in result) return c.json(result, 202);
    const { jwt, ...session } = result;
    setCookie(c, 'um_session', jwt, cookieOptions);
    return c.json(session);
  });
  app.post('/api/v1/auth/mfa/verify', async (c) => {
    const b = mfaInput.parse(await jsonBody(c));
    const { jwt, ...session } = await users.completeMfa(b.challengeId, b.code);
    setCookie(c, 'um_session', jwt, cookieOptions);
    return c.json(session);
  });
  app.get('/api/v1/auth/session', async (c) => {
    const cookie = getCookie(c, 'um_session');
    if (cookie) {
      try {
        return c.json(await users.session(await users.authenticate(cookie)));
      } catch (e) {
        if (!(e instanceof AppError) || ![401, 403].includes(e.status)) throw e;
      }
    }
    return c.json({ user: null, expiresAt: null, csrfToken: null });
  });
  app.post('/api/v1/auth/logout', async (c) => {
    const cookie = getCookie(c, 'um_session');
    if (cookie) await users.logoutToken(cookie, c.req.header('X-CSRF-Token') ?? '');
    deleteCookie(c, 'um_session', { path: '/api', secure, httpOnly: true, sameSite: 'Lax' });
    return c.body(null, 204);
  });
  const auth = sessionMiddleware(users);
  app.use('/api/v1/me', auth);
  app.use('/api/v1/me/*', auth);
  app.get('/api/v1/me', async (c) => c.json(await users.ownProfile(c.get('actor'))));
  app.patch('/api/v1/me', async (c) =>
    c.json(await users.updateProfile(c.get('actor'), profileInput.parse(await jsonBody(c)))),
  );
  app.get('/api/v1/users/:userId', async (c) =>
    c.json(await users.publicProfile(z.string().uuid().parse(c.req.param('userId')))),
  );
  app.get('/api/v1/faculties', async (c) => c.json({ items: await users.faculties() }));
  app.get('/api/v1/schools', async (c) => {
    const b = z
      .object({ facultyId: z.string().min(1).max(100).optional() })
      .strict()
      .parse(c.req.query());
    return c.json({ items: await users.schools(b.facultyId) });
  });
}
