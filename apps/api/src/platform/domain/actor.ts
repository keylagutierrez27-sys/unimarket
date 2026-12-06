export interface Actor {
  id: string;
  sessionId: string;
  role: 'STUDENT' | 'ADMIN';
  authVersion: number;
  mfa: boolean;
}
