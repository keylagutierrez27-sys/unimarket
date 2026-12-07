import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { AppError } from '../application/errors';
import type { HttpEnv } from './types';
import type { UsersService } from '../../modules/users/application/users-service';
export function sessionMiddleware(users: UsersService): MiddlewareHandler<HttpEnv> {
  return async (c, next) => {
    const token = getCookie(c, 'um_session');
    if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Inicie sesión');
    const actor = await users.authenticate(token);
    c.set('actor', actor);
    if (!['GET', 'HEAD'].includes(c.req.method))
      await users.checkCsrf(actor, c.req.header('X-CSRF-Token') ?? '');
    await next();
  };
}
