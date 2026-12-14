import { MissingBindingsError } from './platform/config';
import { runtimeBindings } from './platform/origin-policy';
import { createApplication } from './composition';
import type { Bindings } from './platform/bindings';
export default {
  async fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    const path = new URL(request.url).pathname;
    if (path !== '/api' && !path.startsWith('/api/'))
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    try {
      const activeEnv = runtimeBindings(env, request.url);
      const { app, mail } = createApplication(activeEnv);
      const response = await app.fetch(request, activeEnv, ctx);
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && response.ok)
        ctx.waitUntil(mail.flush());
      return response;
    } catch (error) {
      const requestId = crypto.randomUUID();
      // Whitelist metadata: exception messages/stacks can contain key material or payloads.
      console.error(
        JSON.stringify({
          event: 'worker_startup_failed',
          code: error instanceof MissingBindingsError ? 'CONFIGURATION_ERROR' : 'STARTUP_ERROR',
          ...(error instanceof MissingBindingsError ? { fields: error.fields } : {}),
          requestId,
        }),
      );
      return Response.json(
        {
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Servicio temporalmente no disponible',
            requestId,
          },
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  },
  async scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(createApplication(runtimeBindings(env)).mail.flush());
  },
} satisfies ExportedHandler<Bindings>;
