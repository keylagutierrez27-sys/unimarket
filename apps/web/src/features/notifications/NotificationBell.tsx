import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useSession } from '../../app/session';
export function NotificationBell() {
  const s = useSession(),
    [count, setCount] = useState(0),
    [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (s.status !== 'authenticated') {
      setCount(0);
      return;
    }
    const abort = new AbortController();
    let busy = false;
    const refresh = async () => {
      if (document.visibilityState === 'hidden' || busy) return;
      busy = true;
      try {
        const r = await s.request<{ count: number }>('/me/notifications/unread-count', {
          signal: abort.signal,
        });
        if (!abort.signal.aborted) {
          setCount(r.count);
          setUnavailable(false);
        }
      } catch {
        if (!abort.signal.aborted) setUnavailable(true);
      } finally {
        busy = false;
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 60000),
      handler = () => void refresh();
    window.addEventListener('focus', handler);
    window.addEventListener('unimarket:mutation', handler);
    document.addEventListener('visibilitychange', handler);
    return () => {
      abort.abort();
      clearInterval(timer);
      window.removeEventListener('focus', handler);
      window.removeEventListener('unimarket:mutation', handler);
      document.removeEventListener('visibilitychange', handler);
    };
  }, [s.status, s.generation, s.request]);
  if (s.status !== 'authenticated') return null;
  return (
    <NavLink to="/notificaciones" aria-label={'Notificaciones: ' + count + ' no leídas'}>
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </svg>{' '}
      <span className="notification-label">Notificaciones</span>{' '}
      <strong className="notification-count">{count}</strong>
      {unavailable && <small> · Actualizar</small>}
    </NavLink>
  );
}
