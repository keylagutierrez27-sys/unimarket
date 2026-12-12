import { useMailToken } from '../../app/mail-token';
import { TestEmailVerification } from './TestEmailVerification';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { SessionDto } from '@unimarket/contracts/responses';
import { apiRequest, errorMessage, ApiError } from '../../app/api-client';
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
    session = useSession(),
    mail = useMailToken();
  const [challenge, setChallenge] = useState<Challenge | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [needsVerification, setNeedsVerification] = useState(false),
    [verified, setVerified] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    setNeedsVerification(false);
    setVerified(false);
    if (!challenge) mail.setTestToken('verification', '');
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
      if (e instanceof ApiError && e.details.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerification(true);
        setVerified(false);
        mail.setTestToken('verification', e.details.verificationToken ?? '');
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={challenge ? 'Verifica tu acceso' : 'Qué bueno verte de nuevo'}
      description={
        challenge
          ? 'Introduce el código de tu aplicación de autenticación.'
          : 'Ingresa con tu correo para continuar.'
      }
    >
      <ErrorNotice message={error} />
      {verified && (
        <p className="notice success" role="status">
          Correo verificado. Ya puedes ingresar.
        </p>
      )}
      {needsVerification && (
        <>
          <TestEmailVerification
            onVerified={() => {
              setVerified(true);
              setNeedsVerification(false);
              setError('');
            }}
          />
          <Link to="/verificar">Reenviar verificación</Link>
        </>
      )}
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
                onChange={() => {
                  setNeedsVerification(false);
                  setVerified(false);
                  mail.setTestToken('verification', '');
                }}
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
