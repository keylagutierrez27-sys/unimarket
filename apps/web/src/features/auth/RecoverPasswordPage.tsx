import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
export function RecoverPasswordPage() {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: d.get('email') }),
      });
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
        <p className="notice success" role="status">
          Si el correo está registrado, recibirás instrucciones. El enlace vence en 24 horas.
        </p>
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
