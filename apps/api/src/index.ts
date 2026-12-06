import { createApplication } from './composition';
import type { Bindings } from './platform/bindings';
export default {
  async fetch(request: Request, env: Bindings, ctx: ExecutionContext) {
    const path = new URL(request.url).pathname;
    if (path !== '/api' && !path.startsWith('/api/'))
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    try {
      const { app, mail } = createApplication(env);
      const response = await app.fetch(request, env, ctx);
      if (
        request.method === 'POST' &&
        /\/auth\/(register|resend-verification|forgot-password)$/.test(path)
      )
        ctx.waitUntil(mail.flush());
      return response;
    } catch {
      return Response.json(
        {
          error: {
            code: 'SERVICE_UNAVAILABLE',
            message: 'Servicio temporalmente no disponible',
            requestId: crypto.randomUUID(),
          },
        },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  },
  async scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    ctx.waitUntil(createApplication(env).mail.flush());
  },
} satisfies ExportedHandler<Bindings>;
