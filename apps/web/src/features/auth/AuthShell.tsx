import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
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
          u<span>m</span>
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
