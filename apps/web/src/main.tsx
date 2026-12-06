import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppRouter } from './app/router';
import { SessionProvider } from './app/session';
import { MailTokenProvider, takeMailToken } from './app/mail-token';
import './styles.css';
const initialToken = takeMailToken();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MailTokenProvider initialToken={initialToken}>
        <SessionProvider>
          <AppRouter />
        </SessionProvider>
      </MailTokenProvider>
    </BrowserRouter>
  </StrictMode>,
);
