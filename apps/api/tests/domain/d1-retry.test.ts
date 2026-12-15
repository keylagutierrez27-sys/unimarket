import { it, expect } from 'vitest';
import { retryD1 } from '../../src/platform/infrastructure/d1-retry';
it('reintenta SQLITE_BUSY con 50/100/150 ms y devuelve el resultado una sola vez', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await retryD1(
    async () => {
      if (++attempts < 4) throw new Error('D1_ERROR: SQLITE_BUSY: database is locked');
      return 42;
    },
    async (ms) => {
      delays.push(ms);
    },
  );
  expect(result).toBe(42);
  expect(attempts).toBe(4);
  expect(delays).toEqual([50, 100, 150]);
});
it('limita sobrecarga y nunca reejecuta errores de integridad o commits ambiguos', async () => {
  for (const message of [
    'UNIQUE constraint failed',
    'OPERATION_CONFLICT',
    'network connection lost',
    'syntax error',
  ]) {
    let calls = 0;
    await expect(
      retryD1(
        async () => {
          calls++;
          throw new Error(message);
        },
        async () => {},
      ),
    ).rejects.toThrow(message);
    expect(calls).toBe(1);
  }
  let calls = 0;
  await expect(
    retryD1(
      async () => {
        calls++;
        throw new Error('D1 DB is overloaded');
      },
      async () => {},
    ),
  ).rejects.toThrow('overloaded');
  expect(calls).toBe(4);
});
