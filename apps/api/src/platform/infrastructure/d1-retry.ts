import type { Database } from '../d1';

// Retry only explicit lock/admission errors: an ambiguous network/commit error is
// never replayed as a write. D1 batch statements retain their atomic transaction.
export async function retryD1<T>(
  operation: () => Promise<T>,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (
        attempt >= 3 ||
        !/SQLITE_BUSY|database is locked|D1 DB is overloaded|\b7429\b/i.test(String(error))
      )
        throw error;
      await sleep((attempt + 1) * 50);
    }
  }
}

export function withD1Retry<T extends Database>(db: T): T {
  const originals = new WeakMap<object, D1PreparedStatement>();
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
    const proxy = new Proxy(statement, {
      get(target, property) {
        if (property === 'bind') return (...values: unknown[]) => wrap(target.bind(...values));
        if (['first', 'all', 'run', 'raw'].includes(String(property)))
          return (...args: unknown[]) =>
            retryD1(async () => Reflect.apply(Reflect.get(target, property), target, args));
        const value = Reflect.get(target, property);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    originals.set(proxy, statement);
    return proxy;
  };
  return new Proxy(db, {
    get(target, property) {
      if (property === 'prepare') return (query: string) => wrap(target.prepare(query));
      if (property === 'batch')
        return (statements: D1PreparedStatement[]) =>
          retryD1(() => target.batch(statements.map((s) => originals.get(s) ?? s)));
      const value = Reflect.get(target, property);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
