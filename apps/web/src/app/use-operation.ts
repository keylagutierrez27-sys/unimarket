import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from './session';
import { ApiError, errorMessage, submissionKey } from './api-client';
export function useOperation() {
  const session = useSession(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [conflict, setConflict] = useState(false),
    running = useRef(false);
  async function run<T>(
    path: string,
    body: unknown,
    onSuccess: (result: T) => void | Promise<void>,
    method = 'POST',
  ) {
    if (running.current || session.status !== 'authenticated') return;
    running.current = true;
    setBusy(true);
    setError('');
    setConflict(false);
    try {
      const key = submissionKey(
        session.drafts,
        method + path,
        body instanceof FormData
          ? [...body.entries()].map(([k, v]) => [
              k,
              typeof v === 'string'
                ? v
                : { name: v.name, size: v.size, lastModified: v.lastModified },
            ])
          : body,
      );
      const result = await session.request<T>(path, {
        method,
        headers: { 'Idempotency-Key': key },
        body: body instanceof FormData ? body : JSON.stringify(body),
      });
      session.drafts.delete('submission:' + method + path);
      window.dispatchEvent(new Event('unimarket:mutation'));
      await onSuccess(result);
    } catch (e) {
      setConflict(e instanceof ApiError && e.status === 409);
      setError(
        e instanceof ApiError && [403, 404].includes(e.status)
          ? 'Operación no disponible para esta cuenta.'
          : errorMessage(e),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return {
    run,
    busy,
    error,
    conflict,
    clear: () => {
      setError('');
      setConflict(false);
    },
  };
}
export function usePrivateQuery<T>(path: string | null) {
  const { request, status, generation } = useSession();
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({
      data: null,
      error: '',
      loading: true,
    }),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, error: '', loading: !!path && status === 'authenticated' });
    if (path && status === 'authenticated')
      void request<T>(path, { signal: controller.signal })
        .then((data) => {
          if (!controller.signal.aborted) setState({ data, error: '', loading: false });
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setState({
              data: null,
              error:
                e instanceof ApiError && [403, 404].includes(e.status)
                  ? 'Operación no disponible para esta cuenta.'
                  : errorMessage(e),
              loading: false,
            });
        });
    return () => controller.abort();
  }, [path, request, status, generation, revision]);
  const reload = useCallback(() => setRevision((r) => r + 1), []);
  return { ...state, reload };
}
