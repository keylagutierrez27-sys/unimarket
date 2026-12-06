import { createContext, useContext, useState, type ReactNode } from 'react';
const Context = createContext<{ token: string; clear(): void }>({ token: '', clear() {} });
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
  return (
    <Context.Provider value={{ token, clear: () => setToken('') }}>{children}</Context.Provider>
  );
}
export const useMailToken = () => useContext(Context);
