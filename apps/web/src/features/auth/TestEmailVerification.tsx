import { useRef, useState } from 'react';
import { apiRequest, errorMessage } from '../../app/api-client';
import { useMailToken } from '../../app/mail-token';
import { ErrorNotice } from '../../components/forms/feedback';

/** The server supplies this capability only for local MAIL_MODE=test. Never persist it. */
export function TestEmailVerification({ onVerified }: { onVerified(): void }) {
  const mail = useMailToken(),
    running = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function verify() {
    if (running.current || !mail.testVerificationToken) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: mail.testVerificationToken }),
      });
      mail.setTestToken('verification', '');
      onVerified();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  if (!mail.testVerificationToken) return null;
  return (
    <div>
      <p>Modo Prueba: activa tu cuenta sin abrir un correo.</p>
      <ErrorNotice message={error} />
      <button type="button" className="button full" disabled={busy} onClick={() => void verify()}>
        {busy ? 'Verificando…' : 'Verificar correo ahora (Modo Prueba)'}
      </button>
    </div>
  );
}
