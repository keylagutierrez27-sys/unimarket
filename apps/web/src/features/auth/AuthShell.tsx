import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
export function AuthShell({
  title,
  description,
  children,
  visual,
}: {
  title: string;
  description: string;
  children: ReactNode;
  visual?: 'login' | 'register';
}) {
  if (visual)
    return (
      <div className={'auth-split auth-split--' + visual}>
        <section className="auth-split-visual" aria-labelledby="auth-visual-title">
          <img
            className="auth-campus-image"
            src={
              visual === 'register' ? '/images/unsch-estudiantes.jfif' : '/images/unsch-campus.jfif'
            }
            alt=""
            width={visual === 'register' ? 1983 : 1376}
            height={visual === 'register' ? 544 : 768}
            fetchPriority="high"
          />
          <div className="auth-visual-copy">
            <p className="eyebrow">HECHO PARA TU COMUNIDAD</p>
            <h1 id="auth-visual-title">
              {visual === 'login' ? (
                <>
                  Tu comunidad.
                  <br />
                  <span>Tu mercado.</span>
                </>
              ) : (
                <>
                  Forma parte de la
                  <br />
                  <span>comunidad UNSCH.</span>
                </>
              )}
            </h1>
            <p className="auth-visual-subtitle">Compra, vende y aprende en la UNSCH.</p>
            <ul className="auth-benefits" aria-label="Descubre en UniMarket">
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 7h14l1 14H4L5 7Z M8 7V5a4 4 0 0 1 8 0v2" />
                </svg>
                <span>Productos</span>
              </li>
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="7" width="18" height="14" rx="2" />
                  <path d="M8 7V4h8v3 M3 12l9 4 9-4 M12 13v5" />
                </svg>
                <span>Servicios</span>
              </li>
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m2 8 10-5 10 5-10 5L2 8Z M6 10v7c4 3 8 3 12 0v-7 M22 8v9" />
                </svg>
                <span>Tutorías</span>
              </li>
            </ul>
          </div>
        </section>
        <div className="auth-card-column">
          <section className="auth-panel surface" aria-labelledby="auth-form-title">
            <p className="auth-card-eyebrow">UNIMARKET · UNSCH</p>
            <h2 id="auth-form-title">{title}</h2>
            <p className="muted">{description}</p>
            {children}
          </section>
        </div>
      </div>
    );
  return (
    <div className="auth-layout">
      <section className="auth-intro">
        <p className="eyebrow">HECHO PARA TU COMUNIDAD</p>
        <h1>
          Tu próximo hallazgo
          <br />
          <em>empieza aquí.</em>
        </h1>
        <p>
          Un espacio para compartir lo que tienes
          <br />y encontrar lo que necesitas.
        </p>
        <Link to="/">← Explorar sin cuenta</Link>
        <span className="auth-decoration" aria-hidden="true">
          <img src="/images/logo-unimarket.png" alt="" width={144} height={144} />
        </span>
      </section>
      <section className="auth-panel surface">
        <h2>{title}</h2>
        <p className="muted">{description}</p>
        {children}
      </section>
    </div>
  );
}
