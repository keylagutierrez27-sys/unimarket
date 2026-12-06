import { useEffect, useState, useCallback } from 'react';
import { apiRequest, errorMessage } from './api-client';
export function useQuery<T>(path: string) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string }>({
      data: null,
      loading: true,
      error: '',
    }),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, loading: true, error: '' });
    apiRequest<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, loading: false, error: '' });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setState({ data: null, loading: false, error: errorMessage(e) });
      });
    return () => controller.abort();
  }, [path, revision]);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  return { ...state, reload };
}
