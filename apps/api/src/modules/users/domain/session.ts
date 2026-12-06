export type { Actor } from '../../../platform/domain/actor';
export interface SessionRecord {
  id: string;
  userId: string;
  authVersion: number;
  createdAt: number;
  expiresAt: number;
  revokedAt: number | null;
  mfaVerifiedAt: number | null;
}
export function sessionIsActive(s: SessionRecord, now: number, authVersion: number): boolean {
  return (
    s.revokedAt === null && s.createdAt <= now && s.expiresAt > now && s.authVersion === authVersion
  );
}
