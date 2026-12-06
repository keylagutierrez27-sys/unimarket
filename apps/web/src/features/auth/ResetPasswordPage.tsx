import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMailToken } from '../../app/mail-token';
import { useSession } from '../../app/session';
import { apiRequest, errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
export function ResetPasswordPage() {
  const { token: mailToken, testResetToken, clear } = useMailToken(),
    token = testResetToken || mailToken,
    session = useSession();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (d.get('password') !== d.get('confirmation'))
        throw new Error('Las contraseñas no coinciden.');
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password: d.get('password') }),
      });
      setDone(true);
      clear();
      await session.refresh();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={done ? 'Contraseña actualizada' : 'Elige una nueva contraseña'}
      description={
        done
          ? 'Tus sesiones anteriores fueron cerradas.'
          : 'Guarda una contraseña que solo tú conozcas.'
      }
    >
      <ErrorNotice message={error} />
      {done ? (
        <div className="notice success" role="status">
          <Link className="button" to="/login">
            Ingresar con mi nueva contraseña
          </Link>
        </div>
      ) : token ? (
        <form onSubmit={submit}>
          <label>
            Nueva contraseña
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <label>
            Repetir contraseña
            <input
              name="confirmation"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
          <button className="button full" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar nueva contraseña'}
          </button>
        </form>
      ) : (
        <p className="notice">
          Este enlace no incluye un token válido. <Link to="/recuperar">Solicitar otro enlace</Link>
        </p>
      )}
    </AuthShell>
  );
}
