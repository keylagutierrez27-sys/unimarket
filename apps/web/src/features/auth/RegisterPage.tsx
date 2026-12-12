import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';
import { AuthShell } from './AuthShell';
import type { AuthActionDto } from '@unimarket/contracts/responses';
import { TestEmailVerification } from './TestEmailVerification';
import { useMailToken } from '../../app/mail-token';
export function RegisterPage() {
  const mail = useMailToken();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState(false),
    [verified, setVerified] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (d.get('password') !== d.get('confirmation'))
        throw new Error('Las contraseñas no coinciden.');
      const result = await apiRequest<AuthActionDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          displayName: d.get('displayName'),
          email: d.get('email'),
          password: d.get('password'),
        }),
      });
      mail.setTestToken('verification', result.verificationToken ?? '');
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={
        verified ? 'Correo verificado' : sent ? 'Revisa tu correo' : 'Forma parte de UniMarket'
      }
      description={
        verified
          ? 'Tu cuenta está lista para comenzar.'
          : sent
            ? 'Si corresponde, recibirás un enlace de verificación válido por 24 horas.'
            : 'Una sola cuenta para ofrecer y descubrir.'
      }
    >
      {sent ? (
        <div className="notice success" role="status">
          {verified ? (
            <p>Correo verificado. Ya puedes ingresar.</p>
          ) : (
            <>
              <p>Antes de publicar, confirma el acceso a tu correo institucional.</p>
              <TestEmailVerification onVerified={() => setVerified(true)} />
              <Link to="/verificar">Reenviar verificación</Link>
            </>
          )}
          <p>
            <Link to="/login">Ir a ingresar</Link>
          </p>
        </div>
      ) : (
        <>
          <ErrorNotice message={error} />
          <form onSubmit={submit}>
            <label>
              Nombre visible
              <input name="displayName" autoComplete="name" minLength={2} maxLength={80} required />
            </label>
            <label>
              Correo institucional
              <input
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="tu.nombre@unsch.edu.pe"
                required
              />
              <small>Usa tu dirección @unsch.edu.pe.</small>
            </label>
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
              <small>Entre 12 y 128 caracteres.</small>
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
              {busy ? 'Creando cuenta…' : 'Crear mi cuenta'}
            </button>
          </form>
          <p className="auth-bottom">
            ¿Ya tienes cuenta? <Link to="/login">Ingresa</Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
