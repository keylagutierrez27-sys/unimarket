import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
import type { AuthActionDto } from '@unimarket/contracts/responses';
import { useMailToken } from '../../app/mail-token';
export function RecoverPasswordPage() {
  const mail = useMailToken();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await apiRequest<AuthActionDto>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: d.get('email') }),
      });
      mail.setTestToken('reset', result.resetToken ?? '');
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell title="Recupera tu acceso" description="Te ayudamos a volver a tu cuenta.">
      <ErrorNotice message={error} />
      {sent ? (
        <div className="notice success" role="status">
          <p>Si el correo está registrado, recibirás instrucciones. El enlace vence en 24 horas.</p>
          {mail.testResetToken && (
            <Link className="button" to="/restablecer">
              Restablecer ahora (Modo Prueba)
            </Link>
          )}
        </div>
      ) : (
        <form onSubmit={submit}>
          <label>
            Correo institucional
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <button className="button full" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar instrucciones'}
          </button>
        </form>
      )}
      <p className="auth-bottom">
        <Link to="/login">Volver a ingresar</Link>
      </p>
    </AuthShell>
  );
}
