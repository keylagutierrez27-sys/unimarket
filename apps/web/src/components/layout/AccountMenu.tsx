import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import type { PrivateUserDto } from '@unimarket/contracts/responses';

export function AccountMenu({
  user,
  busy,
  onLogout,
}: {
  user: PrivateUserDto;
  busy: boolean;
  onLogout(): void;
}) {
  const [open, setOpen] = useState(false),
    [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const avatar = user.avatarMediaId ? '/api/v1/me/media/' + user.avatarMediaId : user.avatarUrl;
  useEffect(() => setFailed(false), [avatar]);
  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div
      className="account-menu"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        type="button"
        className={'account-trigger' + (open ? ' is-open' : '')}
        aria-label={'Menú de cuenta de ' + user.displayName}
        aria-expanded={open}
        aria-controls="account-navigation"
        onClick={() => setOpen(!open)}
        ref={trigger}
      >
        <span className="account-avatar">
          {avatar && !failed ? (
            <img src={avatar} alt="" onError={() => setFailed(true)} />
          ) : (
            user.displayName
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join('')
          )}
        </span>
        <span className="account-name">{user.displayName}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="m7 10 5 5 5-5" />
        </svg>
      </button>
      {open && (
        <div
          className="account-dropdown"
          id="account-navigation"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setOpen(false);
          }}
        >
          <p className="account-heading">Tu espacio UniMarket</p>
          <NavLink to="/mis-publicaciones">Mis publicaciones</NavLink>
          {user.role === 'STUDENT' && <NavLink to="/mis-tutorias">Mis tutorías</NavLink>}
          <NavLink to="/operaciones">Operaciones</NavLink>
          <NavLink to="/medios-de-cobro">Medios de cobro</NavLink>
          <NavLink to="/incidentes">Incidentes</NavLink>
          <NavLink to="/perfil">Mi perfil</NavLink>
          {user.role === 'ADMIN' && <NavLink to="/administracion">Administración</NavLink>}
          <button type="button" className="account-logout" disabled={busy} onClick={onLogout}>
            {busy ? 'Cerrando…' : 'Cerrar sesión'}
          </button>
        </div>
      )}
    </div>
  );
}
