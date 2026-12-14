import { it, expect, vi } from 'vitest';
import { fixture } from '../support/fixture';
import worker from '../../src/index';
import type { Bindings } from '../../src/platform/bindings';
it('diagnostica los nombres ausentes en logs privados sin filtrar valores a la respuesta', async () => {
  const f = await fixture();
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const env = {
      ...f.bindings,
      PASSWORD_PEPPER: undefined,
      AUTH_DATA_KEY: undefined,
    } as unknown as Bindings;
    const response = await worker.fetch(
      new Request(env.APP_ORIGIN + '/api/v1/catalog'),
      env,
      {} as ExecutionContext,
    );
    expect(response.status).toBe(503);
    const body = (await response.json()) as { error: { requestId: string; message: string } };
    expect(body.error.message).toBe('Servicio temporalmente no disponible');
    const event = JSON.parse(String(log.mock.calls[0]![0]));
    expect(event.fields).toEqual(['PASSWORD_PEPPER', 'AUTH_DATA_KEY']);
    expect(event.requestId).toBe(body.error.requestId);
    const output = JSON.stringify({ body, calls: log.mock.calls });
    for (const secret of [
      f.bindings.CSRF_SECRET,
      f.bindings.JWT_PRIVATE_JWK,
      f.bindings.ABUSE_KEY_SECRET,
    ])
      expect(output).not.toContain(secret);
  } finally {
    log.mockRestore();
  }
});
