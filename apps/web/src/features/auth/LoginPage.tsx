import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { SessionDto } from '@unimarket/contracts/responses';
import { apiRequest, errorMessage } from '../../app/api-client';
import { useSession, safeReturnTo } from '../../app/session';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
interface Challenge {
  challengeId: string;
  expiresAt: string;
  requiresMfa: true;
}
export function LoginPage() {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    session = useSession();
  const [challenge, setChallenge] = useState<Challenge | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const response = challenge
        ? await apiRequest<SessionDto>('/auth/mfa/verify', {
            method: 'POST',
            body: JSON.stringify({ challengeId: challenge.challengeId, code: data.get('code') }),
          })
        : await apiRequest<SessionDto | Challenge>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email: data.get('email'), password: data.get('password') }),
          });
      if ('requiresMfa' in response) {
        setChallenge(response);
        return;
      }
      session.accept(response);
      navigate(safeReturnTo(params.get('returnTo')), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      visual="login"
      title={challenge ? 'Verifica tu acceso' : '¡Bienvenido de nuevo!'}
      description={
        challenge
          ? 'Introduce el código de tu aplicación de autenticación.'
          : 'Ingresa con tu correo para continuar.'
      }
    >
      <ErrorNotice message={error} />
      <form onSubmit={submit}>
        {challenge ? (
          <>
            <label>
              Código de autenticación
              <input
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                autoComplete="one-time-code"
                required
              />
            </label>
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setChallenge(null);
                setError('');
              }}
            >
              Volver a ingresar
            </button>
          </>
        ) : (
          <>
            <label>
              Correo institucional
              <input
                name="email"
                disabled={busy}
                type="email"
                autoComplete="username"
                maxLength={254}
                required
                placeholder="tu.nombre@unsch.edu.pe"
              />
            </label>
            <label>
              Contraseña
              <input
                name="password"
                disabled={busy}
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
              />
            </label>
            <Link className="inline-link" to="/recuperar">
              Olvidé mi contraseña
            </Link>
          </>
        )}
        <button className="button full" disabled={busy}>
          {busy ? 'Verificando…' : challenge ? 'Verificar código' : 'Ingresar'}
        </button>
      </form>
      <p className="auth-bottom">
        ¿Aún no tienes cuenta? <Link to="/registro">Regístrate</Link>
      </p>
    </AuthShell>
  );
}
