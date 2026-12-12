import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, errorMessage } from '../../app/api-client';
import { useMailToken } from '../../app/mail-token';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
import type { AuthActionDto } from '@unimarket/contracts/responses';
export function VerifyEmailPage() {
  const { token: mailToken, testVerificationToken, setTestToken, clear } = useMailToken();
  const token = testVerificationToken || mailToken;
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [verified, setVerified] = useState(false),
    [sent, setSent] = useState(false);
  async function verify() {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
      setVerified(true);
      clear();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function resend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<AuthActionDto>('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email: d.get('email') }),
      });
      clear();
      setTestToken('verification', result.verificationToken ?? '');
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={verified ? 'Correo verificado' : 'Verifica tu correo'}
      description={
        verified
          ? 'Tu cuenta está lista para comenzar.'
          : 'Confirmar tu correo nos permite habilitar tu cuenta.'
      }
    >
      <ErrorNotice message={error} />
      {verified ? (
        <div className="notice success" role="status">
          <p>Ya puedes ingresar a UniMarket.</p>
          <Link className="button" to="/login">
            Ingresar
          </Link>
        </div>
      ) : (
        <>
          {token && (
            <button className="button full" disabled={busy} onClick={() => void verify()}>
              {busy
                ? 'Verificando…'
                : testVerificationToken
                  ? 'Verificar correo ahora (Modo Prueba)'
                  : 'Confirmar mi correo'}
            </button>
          )}
          <h3>¿Necesitas otro enlace?</h3>
          {sent && (
            <p role="status" className="notice success">
              Si corresponde, enviamos un nuevo enlace a tu correo.
            </p>
          )}
          <form onSubmit={resend}>
            <label>
              Correo institucional
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <button className="button secondary full" disabled={busy}>
              Reenviar verificación
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
