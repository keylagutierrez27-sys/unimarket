import { createContext, useContext, useState, type ReactNode } from 'react';
const Context = createContext<{
  token: string;
  testResetToken: string;
  setTestToken(purpose: 'reset', token: string): void;
  clear(): void;
}>({ token: '', testResetToken: '', setTestToken() {}, clear() {} });
export function takeMailToken() {
  if (!['/verify-email', '/verificar', '/restablecer'].includes(window.location.pathname))
    return '';
  const url = new URL(window.location.href);
  const token =
    url.searchParams.get('token') ?? new URLSearchParams(url.hash.slice(1)).get('token') ?? '';
  if (url.searchParams.has('token') || url.hash) {
    url.searchParams.delete('token');
    url.hash = '';
    window.history.replaceState(window.history.state, '', url.pathname + url.search);
  }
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
  const [testTokens, setTestTokens] = useState({ reset: '' });
  return (
    <Context.Provider
      value={{
        token,
        testResetToken: testTokens.reset,
        setTestToken: (purpose, value) => setTestTokens((old) => ({ ...old, [purpose]: value })),
        clear: () => {
          setToken('');
          setTestTokens({ reset: '' });
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useMailToken = () => useContext(Context);
