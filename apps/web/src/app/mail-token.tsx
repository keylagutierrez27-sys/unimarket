import { createContext, useContext, useState, type ReactNode } from 'react';
const Context = createContext<{
  token: string;
  testVerificationToken: string;
  testResetToken: string;
  setTestToken(purpose: 'verification' | 'reset', token: string): void;
  clear(): void;
}>({ token: '', testVerificationToken: '', testResetToken: '', setTestToken() {}, clear() {} });
export function takeMailToken() {
  if (!['/verificar', '/restablecer'].includes(window.location.pathname)) return '';
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  if (window.location.hash)
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + window.location.search,
    );
  return token;
}
export function MailTokenProvider({
  initialToken,
  children,
}: {
  initialToken: string;
  children: ReactNode;
}) {
  const [token, setToken] = useState(initialToken);
  const [testTokens, setTestTokens] = useState({ verification: '', reset: '' });
  return (
    <Context.Provider
      value={{
        token,
        testVerificationToken: testTokens.verification,
        testResetToken: testTokens.reset,
        setTestToken: (purpose, value) => setTestTokens((old) => ({ ...old, [purpose]: value })),
        clear: () => {
          setToken('');
          setTestTokens({ verification: '', reset: '' });
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useMailToken = () => useContext(Context);
