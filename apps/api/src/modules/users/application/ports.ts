import type { Actor, SessionRecord } from '../domain/session';
import type { AuthToken, TokenPurpose } from '../domain/auth-token';
export interface Credential {
  hash: string;
  salt: string;
  algorithm: 'PBKDF2-SHA256';
  iterations: number;
  pepperVersion: string;
}
export interface Account {
  id: string;
  email: string;
  role: 'STUDENT' | 'ADMIN';
  verifiedAt: number | null;
  enabled: boolean;
  authVersion: number;
  credential: Credential;
}
export interface Faculty {
  id: string;
  name: string;
}
export interface School {
  id: string;
  name: string;
  facultyId: string;
}
export interface PublicUser {
  id: string;
  displayName: string;
  school: School | null;
  faculty: Faculty | null;
  bio: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  reputation: { average: number | null; count: number };
}
export interface PrivateUser {
  id: string;
  email: string;
  displayName: string;
  schoolId: string | null;
  facultyId: string | null;
  bio: string;
  avatarMediaId: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  enabled: boolean;
  role: 'STUDENT' | 'ADMIN';
  version: number;
}
export interface ProfileChange {
  expectedVersion: number;
  displayName?: string;
  schoolId?: string | null;
  bio?: string;
  avatarMediaId?: string | null;
}
export interface TokenIssue {
  id: string;
  hash: string;
  purpose: TokenPurpose;
  now: number;
  encryptedPayload: string;
  keyVersion: string;
  eventId: string;
  taskId: string;
}
export interface Challenge {
  id: string;
  userId: string;
  expiresAt: number;
  consumedAt: number | null;
  attempts: number;
}
export interface UserRepository {
  accountByEmail(email: string): Promise<Account | null>;
  accountById(id: string): Promise<Account | null>;
  register(
    id: string,
    name: string,
    email: string,
    credential: Credential,
    registration: { now: number; operationId: string },
  ): Promise<void>;
  issue(userId: string, issue: TokenIssue): Promise<void>;
  tokenByHash(hash: string): Promise<AuthToken | null>;
  consume(
    token: AuthToken,
    operationId: string,
    now: number,
    credential?: Credential,
  ): Promise<void>;
  createSession(session: SessionRecord): Promise<void>;
  session(id: string): Promise<SessionRecord | null>;
  revoke(id: string, now: number): Promise<void>;
  createChallenge(id: string, hash: string, userId: string, now: number): Promise<void>;
  challengeAttempt(id: string, now: number): Promise<Challenge | null>;
  mfaSecret(userId: string): Promise<{ encrypted: string; lastStep: number | null } | null>;
  consumeMfa(challenge: Challenge, step: number, now: number): Promise<void>;
  privateProfile(id: string): Promise<PrivateUser | null>;
  publicProfiles(ids: string[]): Promise<Map<string, PublicUser>>;
  updateProfile(
    actor: Actor,
    change: ProfileChange,
    now: number,
    operationId: string,
  ): Promise<PrivateUser>;
  faculties(): Promise<Faculty[]>;
  schools(facultyId?: string): Promise<School[]>;
  limit(scope: string, keyHash: string, window: number, max: number, now: number): Promise<number>;
  rehash(userId: string, oldHash: string, credential: Credential, now: number): Promise<void>;
}
export interface JwtClaims {
  sub: string;
  sid: string;
  authVersion: number;
  amr: string[];
  iat: number;
  exp: number;
}
export interface Security {
  id(): string;
  opaque(): string;
  hash(value: string): Promise<string>;
  credential(password: string): Promise<Credential>;
  verifyPassword(password: string, credential: Credential): Promise<boolean>;
  needsRehash(credential: Credential): boolean;
  dummyCredential(): Credential;
  encrypt(value: string): Promise<string>;
  decrypt(value: string): Promise<string>;
  sign(claims: JwtClaims): Promise<string>;
  verify(jwt: string, now: number): Promise<JwtClaims>;
  csrf(sid: string): Promise<string>;
  abuseKey(value: string): Promise<string>;
  totpStep(secret: string, code: string, now: number): Promise<number | null>;
}
