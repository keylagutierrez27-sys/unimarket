import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { PrivateUserDto, SessionDto } from '@unimarket/contracts/responses';
import { apiRequest, apiBlob, ApiError, errorMessage } from './api-client';
interface SessionContextValue {
  status: 'loading' | 'anonymous' | 'authenticated';
  user: PrivateUserDto | null;
  expired: boolean;
  error: string;
  generation: number;
  refresh(): Promise<void>;
  accept(session: SessionDto): void;
  logout(): Promise<void>;
  request<T>(path: string, options?: RequestInit): Promise<T>;
  blob(path: string, signal?: AbortSignal): Promise<Blob>;
  drafts: Map<string, unknown>;
}
const SessionContext = createContext<SessionContextValue | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionDto>({
    user: null,
    expiresAt: null,
    csrfToken: null,
  });
  const [status, setStatus] = useState<SessionContextValue['status']>('loading');
  const [expired, setExpired] = useState(false),
    [error, setError] = useState(''),
    [generation, setGeneration] = useState(0);
  const drafts = useRef(new Map<string, unknown>()),
    identity = useRef<string | null>(null),
    authRevision = useRef(0);
  const accept = useCallback((value: SessionDto) => {
    authRevision.current++;
    if (value.user && identity.current && identity.current !== value.user.id) {
      drafts.current.clear();
      setGeneration((n) => n + 1);
    }
    if (value.user) identity.current = value.user.id;
    setSession(value);
    setStatus(value.user ? 'authenticated' : 'anonymous');
    setExpired(false);
    setError('');
  }, []);
  const refresh = useCallback(async () => {
    const startedRevision = authRevision.current;
    try {
      const value = await apiRequest<SessionDto>('/auth/session');
      if (startedRevision === authRevision.current) accept(value);
    } catch (e) {
      if (startedRevision !== authRevision.current) return;
      setStatus('anonymous');
      setError(errorMessage(e));
    }
  }, [accept]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const expire = useCallback(() => {
    authRevision.current++;
    setSession({ user: null, expiresAt: null, csrfToken: null });
    setStatus('anonymous');
    setExpired(true);
  }, []);
  useEffect(() => {
    if (!session.expiresAt) return;
    const ms = Date.parse(session.expiresAt) - Date.now();
    const timer = setTimeout(expire, Math.max(0, ms));
    return () => clearTimeout(timer);
  }, [session.expiresAt, expire]);
  const request = useCallback(
    async <T,>(path: string, options: RequestInit = {}) => {
      try {
        return await apiRequest<T>(path, options, session.csrfToken ?? undefined);
      } catch (e) {
        if (
          e instanceof ApiError &&
          (e.status === 401 ||
            (e.status === 403 &&
              [
                'ACCOUNT_DISABLED',
                'SESSION_REVOKED',
                'MFA_REQUIRED',
                'ADMIN_MFA_REQUIRED',
              ].includes(e.details.code)))
        )
          expire();
        throw e;
      }
    },
    [session.csrfToken, expire],
  );
  const blob = useCallback(
    async (path: string, signal?: AbortSignal) => {
      try {
        return await apiBlob(path, { signal });
      } catch (e) {
        if (
          e instanceof ApiError &&
          (e.status === 401 ||
            (e.status === 403 &&
              [
                'ACCOUNT_DISABLED',
                'SESSION_REVOKED',
                'MFA_REQUIRED',
                'ADMIN_MFA_REQUIRED',
              ].includes(e.details.code)))
        )
          expire();
        throw e;
      }
    },
    [expire],
  );
  const logout = useCallback(async () => {
    await request('/auth/logout', { method: 'POST' });
    drafts.current.clear();
    identity.current = null;
    setGeneration((n) => n + 1);
    accept({ user: null, expiresAt: null, csrfToken: null });
  }, [request, accept]);
  return (
    <SessionContext.Provider
      value={{
        status,
        user: session.user,
        expired,
        error,
        generation,
        refresh,
        accept,
        logout,
        request,
        blob,
        drafts: drafts.current,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider requerido');
  return value;
}
export function useDraft<T>(key: string, initial: () => T) {
  const { drafts } = useSession();
  const [value, setValue] = useState<T>(() => (drafts.get(key) as T | undefined) ?? initial());
  const update = useCallback(
    (next: T | ((old: T) => T)) => {
      setValue((old) => {
        const v = typeof next === 'function' ? (next as (v: T) => T)(old) : next;
        drafts.set(key, v);
        return v;
      });
    },
    [drafts, key],
  );
  return [value, update, () => drafts.delete(key)] as const;
}
export function safeReturnTo(value: string | null) {
  if (!value || value.includes('\\')) return '/mis-publicaciones';
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return '/mis-publicaciones';
    if (
      url.pathname === '/' ||
      /^\/(perfil|mis-publicaciones|operaciones|solicitudes|acuerdos|medios-de-cobro|publicaciones|tutorias|mis-tutorias|incidentes|notificaciones|administracion|oferentes)(\/|$)/.test(
        url.pathname,
      )
    )
      return url.pathname + url.search;
  } catch {
    /* Invalid external return paths are ignored. */
  }
  return '/mis-publicaciones';
}
