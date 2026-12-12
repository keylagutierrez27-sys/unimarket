import { institutionalEmail } from '../domain/email';
import { validatePassword } from '../domain/password';
import { validateProfile } from '../domain/profile';
import { validateToken, type TokenPurpose } from '../domain/auth-token';
import { sessionIsActive, type Actor } from '../domain/session';
import { AppError } from '../../../platform/application/errors';
import { notFound } from '../../../platform/domain/errors';
import type { Clock } from '../../../platform/application/ports';
import type {
  UserRepository,
  Security,
  Account,
  TokenIssue,
  PrivateUser,
  ProfileChange,
} from './ports';
export class UsersService {
  constructor(
    private repo: UserRepository,
    private security: Security,
    private clock: Clock,
    private config: {
      allowAny: boolean;
      origin: string;
      keyVersion: string;
      exposeTestTokens?: boolean;
    },
  ) {}
  async limit(scope: string, key: string, window: number, max: number) {
    const retry = await this.repo.limit(
      scope,
      await this.security.abuseKey(key),
      window,
      max,
      this.clock.now(),
    );
    if (retry) throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos', retry);
  }
  private async issueData(
    email: string,
    purpose: TokenPurpose,
  ): Promise<{ issue: TokenIssue; token: string }> {
    const token = this.security.opaque(),
      now = this.clock.now();
    return {
      token,
      issue: {
        id: this.security.id(),
        hash: await this.security.hash(token),
        purpose,
        now,
        encryptedPayload: await this.security.encrypt(
          JSON.stringify({
            to: email,
            url: `${this.config.origin}/${purpose === 'VERIFY_EMAIL' ? 'verificar' : 'restablecer'}#token=${token}`,
            expiresAt: now + 86400,
          }),
        ),
        keyVersion: this.config.keyVersion,
        eventId: this.security.id(),
        taskId: this.security.id(),
      },
    };
  }
  async register(input: { displayName: string; email: string; password: string }, ip: string) {
    validatePassword(input.password);
    const email = institutionalEmail(input.email, this.config.allowAny);
    validateProfile(input.displayName, '');
    await this.limit('register-ip', ip, 3600, 10);
    if (await this.repo.accountByEmail(email)) return;
    const { issue, token } = await this.issueData(email, 'VERIFY_EMAIL');
    try {
      await this.repo.register(
        this.security.id(),
        input.displayName,
        email,
        await this.security.credential(input.password),
        issue,
      );
    } catch (e) {
      if (!(await this.repo.accountByEmail(email))) throw e;
      return;
    }
    return this.config.exposeTestTokens ? token : undefined;
  }
  async resend(email: string, ip: string, purpose: TokenPurpose) {
    email = email.trim().toLowerCase();
    await this.limit(purpose + '-email', email, 3600, 3);
    await this.limit(purpose + '-ip', ip, 3600, 20);
    const a = await this.repo.accountByEmail(email);
    if (!a || (purpose === 'VERIFY_EMAIL' && a.verifiedAt !== null)) return;
    const { issue, token } = await this.issueData(email, purpose);
    await this.repo.issue(a.id, issue);
    return this.config.exposeTestTokens ? token : undefined;
  }
  async consumeToken(raw: string, purpose: TokenPurpose, password?: string) {
    if (password !== undefined) validatePassword(password);
    const token = await this.repo.tokenByHash(await this.security.hash(raw));
    const now = this.clock.now();
    validateToken(token, purpose, now);
    await this.repo.consume(
      token,
      this.security.id(),
      now,
      password === undefined ? undefined : await this.security.credential(password),
    );
  }
  private eligible(a: Account): void {
    if (a.verifiedAt === null || !a.enabled)
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Verifique su correo y el estado de su cuenta');
  }
  private async startSession(a: Account, mfa: boolean) {
    this.eligible(a);
    const now = this.clock.now(),
      sid = this.security.id(),
      expiresAt = now + 86400;
    await this.repo.createSession({
      id: sid,
      userId: a.id,
      authVersion: a.authVersion,
      createdAt: now,
      expiresAt,
      revokedAt: null,
      mfaVerifiedAt: mfa ? now : null,
    });
    const jwt = await this.security.sign({
      sub: a.id,
      sid,
      authVersion: a.authVersion,
      amr: mfa ? ['pwd', 'otp'] : ['pwd'],
      iat: now,
      exp: expiresAt,
    });
    return {
      jwt,
      user: (await this.repo.privateProfile(a.id))!,
      expiresAt: new Date(expiresAt * 1000).toISOString(),
      csrfToken: await this.security.csrf(sid),
    };
  }
  async login(email: string, password: string, ip: string) {
    email = email.trim().toLowerCase();
    await this.limit('login-email', email, 900, 10);
    await this.limit('login-ip', ip, 900, 50);
    const a = await this.repo.accountByEmail(email);
    const dummy = this.security.dummyCredential();
    const valid = await this.security.verifyPassword(password, a?.credential ?? dummy);
    if (!a || !valid) throw new AppError(401, 'INVALID_CREDENTIALS', 'Credenciales inválidas');
    if (!a.enabled) this.eligible(a);
    if (a.verifiedAt === null) {
      const verificationToken = this.config.exposeTestTokens
        ? await this.resend(email, ip, 'VERIFY_EMAIL')
        : undefined;
      return { requiresEmailVerification: true as const, verificationToken };
    }
    this.eligible(a);
    if (this.security.needsRehash(a.credential))
      await this.repo.rehash(
        a.id,
        a.credential.hash,
        await this.security.credential(password),
        this.clock.now(),
      );
    if (a.role === 'ADMIN') {
      const id = this.security.id(),
        now = this.clock.now();
      await this.repo.createChallenge(id, await this.security.hash(id), a.id, now);
      return {
        challengeId: id,
        expiresAt: new Date((now + 300) * 1000).toISOString(),
        requiresMfa: true as const,
      };
    }
    return this.startSession(a, false);
  }
  async completeMfa(id: string, code: string) {
    const now = this.clock.now(),
      ch = await this.repo.challengeAttempt(id, now);
    if (!ch) throw new AppError(401, 'INVALID_CHALLENGE', 'Desafío inválido');
    const cred = await this.repo.mfaSecret(ch.userId);
    const step = cred
      ? await this.security.totpStep(await this.security.decrypt(cred.encrypted), code, now)
      : null;
    if (step === null || (cred?.lastStep !== null && step <= cred!.lastStep!))
      throw new AppError(401, 'INVALID_OTP', 'Código inválido');
    await this.repo.consumeMfa(ch, step, now);
    const a = await this.repo.accountById(ch.userId);
    if (!a || a.role !== 'ADMIN') throw new AppError(403, 'FORBIDDEN', 'Acceso denegado');
    return this.startSession(a, true);
  }
  async authenticate(jwt: string): Promise<Actor> {
    let claims;
    try {
      claims = await this.security.verify(jwt, this.clock.now());
    } catch {
      throw new AppError(401, 'UNAUTHENTICATED', 'Sesión inválida');
    }
    const [s, a] = await Promise.all([
      this.repo.session(claims.sid),
      this.repo.accountById(claims.sub),
    ]);
    if (
      !s ||
      !a ||
      s.userId !== a.id ||
      claims.authVersion !== a.authVersion ||
      !sessionIsActive(s, this.clock.now(), a.authVersion)
    )
      throw new AppError(401, 'UNAUTHENTICATED', 'Sesión inválida');
    this.eligible(a);
    if (a.role === 'ADMIN' && s.mfaVerifiedAt === null)
      throw new AppError(403, 'MFA_REQUIRED', 'Segundo factor requerido');
    return {
      id: a.id,
      sessionId: s.id,
      role: a.role,
      authVersion: a.authVersion,
      mfa: s.mfaVerifiedAt !== null,
    };
  }
  async session(actor: Actor) {
    const s = await this.repo.session(actor.sessionId);
    return {
      user: await this.repo.privateProfile(actor.id),
      expiresAt: new Date(s!.expiresAt * 1000).toISOString(),
      csrfToken: await this.security.csrf(actor.sessionId),
    };
  }
  async logout(actor: Actor) {
    await this.repo.revoke(actor.sessionId, this.clock.now());
  }
  async logoutToken(jwt: string, csrf: string) {
    let c;
    try {
      c = await this.security.verify(jwt, this.clock.now());
    } catch {
      return;
    }
    const session = await this.repo.session(c.sid);
    if (!session || session.userId !== c.sub || session.revokedAt !== null) return;
    if (csrf !== (await this.security.csrf(c.sid)))
      throw new AppError(403, 'CSRF_REJECTED', 'Solicitud no autorizada');
    await this.repo.revoke(c.sid, this.clock.now());
  }
  async checkCsrf(actor: Actor, token: string) {
    if (token !== (await this.security.csrf(actor.sessionId)))
      throw new AppError(403, 'CSRF_REJECTED', 'Solicitud no autorizada');
  }
  async ownProfile(actor: Actor) {
    return (await this.repo.privateProfile(actor.id)) ?? notFound();
  }
  async publicProfile(id: string) {
    return (await this.repo.publicProfiles([id])).get(id) ?? notFound();
  }
  async updateProfile(actor: Actor, change: ProfileChange): Promise<PrivateUser> {
    const old = await this.ownProfile(actor);
    validateProfile(change.displayName ?? old.displayName, change.bio ?? old.bio);
    return this.repo.updateProfile(actor, change, this.clock.now(), this.security.id());
  }
  faculties() {
    return this.repo.faculties();
  }
  schools(facultyId?: string) {
    return this.repo.schools(facultyId);
  }
}
