import { NotificationBell } from '../../features/notifications/NotificationBell';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../../app/session';
import { errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../forms/feedback';
export function AppLayout({ children }: { children: ReactNode }) {
  const session = useSession(),
    navigate = useNavigate(),
    location = useLocation();
  const immersiveAuth = ['/login', '/registro'].includes(location.pathname);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    setError('');
    try {
      await session.logout();
      navigate('/');
    } catch (e) {
      setError('El cierre no se confirmó. ' + errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <header className={'site-header' + (immersiveAuth ? ' site-header--auth' : '')}>
        <div className="header-inner">
          <Link to="/" className="brand" aria-label="UniMarket, inicio">
            <img
              className="brand-logo"
              src="/images/logo-unimarket.png"
              alt=""
              width={56}
              height={56}
            />
            <span>
              UniMarket<small>COMUNIDAD UNSCH</small>
            </span>
          </Link>
          {immersiveAuth ? (
            <Link className="auth-home-link" to="/">
              ← Volver al inicio
            </Link>
          ) : (
            <nav aria-label="Navegación principal">
              <NavLink to="/" end>
                Explorar
              </NavLink>
              <NavLink to="/tutorias">Tutorías</NavLink>
              {session.user ? (
                <>
                  <NavLink to="/mis-publicaciones">Mis publicaciones</NavLink>
                  <NavLink to="/perfil">Mi perfil</NavLink>
                  {session.user.role === 'STUDENT' && (
                    <NavLink to="/mis-tutorias">Mis tutorías</NavLink>
                  )}
                  <NavLink to="/incidentes">Incidentes</NavLink>
                  <NotificationBell />
                  {session.user.role === 'ADMIN' && (
                    <NavLink to="/administracion">Administración</NavLink>
                  )}
                  <NavLink to="/operaciones">Operaciones</NavLink>
                  <NavLink to="/medios-de-cobro">Medios de cobro</NavLink>
                  <button className="text-button" disabled={busy} onClick={() => void logout()}>
                    {busy ? 'Cerrando…' : 'Cerrar sesión'}
                  </button>
                  <Link className="button small" to="/mis-publicaciones/nueva">
                    + Publicar
                  </Link>
                </>
              ) : (
                <>
                  <NavLink to="/login">Ingresar</NavLink>
                  <Link className="button small" to="/registro">
                    Crear cuenta
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>
      </header>
      <main id="contenido" className={immersiveAuth ? 'auth-main' : 'container'} tabIndex={-1}>
        <ErrorNotice message={error} />
        {session.error && (
          <div className="notice error" role="alert">
            {session.error}{' '}
            <button onClick={() => void session.refresh()}>Reintentar conexión</button>
          </div>
        )}
        {session.expired && (
          <div className="notice" role="status">
            Tu sesión venció. Tu borrador sigue en esta pestaña.{' '}
            <Link to={'/login?returnTo=' + encodeURIComponent(location.pathname + location.search)}>
              Inicia sesión para continuar
            </Link>
            .
          </div>
        )}
        {children}
      </main>
      {immersiveAuth ? (
        <footer className="auth-page-footer">UniMarket · Comunidad universitaria UNSCH</footer>
      ) : (
        <footer className="site-footer">
          <span className="brand-footer">UniMarket</span>
          <p>Productos y habilidades, cerca de ti.</p>
          <span>Comunidad universitaria · Ayacucho</span>
        </footer>
      )}
    </>
  );
}
