import { useState } from 'react';
import { apiRequest, errorMessage } from '../../app/api-client';
import { ErrorNotice } from '../../components/forms/feedback';

export function ResendVerificationButton({ email }: { email: string }) {
  const [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false),
    [error, setError] = useState('');
  async function resend() {
    setBusy(true);
    setError('');
    setSent(false);
    try {
      await apiRequest('/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <ErrorNotice message={error} />
      {sent && (
        <p role="status">
          Si tu cuenta está pendiente, recibirás un nuevo enlace en tu correo institucional
          @unsch.edu.pe.
        </p>
      )}
      <button
        type="button"
        className="button secondary full"
        disabled={busy}
        onClick={() => void resend()}
      >
        {busy ? 'Enviando…' : 'Reenviar correo de verificación'}
      </button>
    </div>
  );
}
