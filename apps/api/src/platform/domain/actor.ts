export interface Actor {
  id: string;
  sessionId: string;
  role: 'STUDENT' | 'ADMIN';
  authVersion: number;
  mfa: boolean;
}

// Administrative privileges add capabilities; they do not remove personal participation.
export const canParticipate = (actor: Pick<Actor, 'role' | 'mfa'>): boolean =>
  actor.role === 'STUDENT' || (actor.role === 'ADMIN' && actor.mfa);
