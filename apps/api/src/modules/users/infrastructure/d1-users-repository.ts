import type {
  UserRepository,
  Account,
  Credential,
  TokenIssue,
  Challenge,
  PrivateUser,
  PublicUser,
  ProfileChange,
  Faculty,
  School,
} from '../application/ports';
import type { AuthToken } from '../domain/auth-token';
import type { Actor, SessionRecord } from '../domain/session';
import type { ReputationReader } from '../../trust/application/reputation-reader';
import { AppError } from '../../../platform/application/errors';
import { notFound, conflict } from '../../../platform/domain/errors';
import { sql, batch, type AuditStatement, type Database } from '../../../platform/d1';
interface AccountRow {
  id: string;
  email: string;
  role: 'STUDENT' | 'ADMIN';
  verified_at: number | null;
  enabled: number;
  auth_version: number;
  password_hash: string;
  password_salt: string;
  password_algorithm: 'PBKDF2-SHA256';
  password_iterations: number;
  password_pepper_version: string;
}
interface ProfileRow {
  user_id: string;
  display_name: string;
  school_id: string | null;
  description: string;
  photo_id: string | null;
  version: number;
  faculty_id: string | null;
  school_name: string | null;
  faculty_name: string | null;
  email: string;
  role: 'STUDENT' | 'ADMIN';
  enabled: number;
  verified_at: number | null;
}
const profileSelect = `SELECT p.*,a.email,a.role,a.enabled,a.verified_at,s.faculty_id,s.name school_name,f.name faculty_name FROM users_profiles p JOIN users_accounts a ON a.id=p.user_id LEFT JOIN users_schools s ON s.id=p.school_id LEFT JOIN users_faculties f ON f.id=s.faculty_id`;
function account(r: AccountRow | null): Account | null {
  return (
    r && {
      id: r.id,
      email: r.email,
      role: r.role,
      verifiedAt: r.verified_at,
      enabled: r.enabled === 1,
      authVersion: r.auth_version,
      credential: {
        hash: r.password_hash,
        salt: r.password_salt,
        algorithm: r.password_algorithm,
        iterations: r.password_iterations,
        pepperVersion: r.password_pepper_version,
      },
    }
  );
}
function privateDto(r: ProfileRow): PrivateUser {
  return {
    id: r.user_id,
    email: r.email,
    displayName: r.display_name,
    schoolId: r.school_id,
    facultyId: r.faculty_id,
    bio: r.description,
    avatarMediaId: r.photo_id,
    avatarUrl: r.photo_id ? `/api/v1/media/${r.photo_id}` : null,
    emailVerified: r.verified_at !== null,
    enabled: r.enabled === 1,
    role: r.role,
    version: r.version,
  };
}
export class D1UsersRepository implements UserRepository {
  constructor(
    private db: Database,
    private reputation: ReputationReader,
    private audit: AuditStatement,
    private deliveryMode: 'TEST' | 'RESEND' | 'BREVO' = 'TEST',
  ) {}
  async accountByEmail(email: string) {
    return account(
      await sql(this.db, 'SELECT * FROM users_accounts WHERE email=?', email).first<AccountRow>(),
    );
  }
  async accountById(id: string) {
    return account(
      await sql(this.db, 'SELECT * FROM users_accounts WHERE id=?', id).first<AccountRow>(),
    );
  }
  async rehash(id: string, oldHash: string, c: Credential, now: number) {
    await sql(
      this.db,
      'UPDATE users_accounts SET password_hash=?,password_salt=?,password_iterations=?,password_pepper_version=?,updated_at=? WHERE id=? AND password_hash=?',
      c.hash,
      c.salt,
      c.iterations,
      c.pepperVersion,
      now,
      id,
      oldHash,
    ).run();
  }
  private issueStatements(userId: string, i: TokenIssue) {
    return [
      sql(
        this.db,
        'UPDATE users_auth_tokens SET invalidated_at=? WHERE user_id=? AND purpose=? AND consumed_at IS NULL AND invalidated_at IS NULL',
        i.now,
        userId,
        i.purpose,
      ),
      sql(
        this.db,
        'INSERT INTO users_auth_tokens(id,user_id,purpose,token_hash,created_at,expires_at) VALUES(?,?,?,?,?,?)',
        i.id,
        userId,
        i.purpose,
        i.hash,
        i.now,
        i.now + 86400,
      ),
      sql(
        this.db,
        'INSERT INTO notifications_events(id,event_type,aggregate_type,aggregate_id,payload_json,created_at) VALUES(?,?,?,?,?,?)',
        i.eventId,
        i.purpose,
        'USER',
        userId,
        '{}',
        i.now,
      ),
      sql(
        this.db,
        'INSERT INTO notifications_email_tasks(id,event_id,user_id,template,encrypted_payload,key_version,next_attempt_at,created_at,delivery_mode) VALUES(?,?,?,?,?,?,?,?,?)',
        i.taskId,
        i.eventId,
        userId,
        i.purpose,
        i.encryptedPayload,
        i.keyVersion,
        i.now,
        i.now,
        this.deliveryMode,
      ),
    ];
  }
  async register(
    id: string,
    name: string,
    email: string,
    c: Credential,
    registration: { now: number; operationId: string },
  ) {
    const { now, operationId } = registration;
    await batch(this.db, [
      sql(
        this.db,
        'INSERT INTO users_accounts(id,email,password_hash,password_salt,password_algorithm,password_iterations,password_pepper_version,created_at,updated_at,verified_at,enabled) VALUES(?,?,?,?,?,?,?,?,?,?,1)',
        id,
        email,
        c.hash,
        c.salt,
        c.algorithm,
        c.iterations,
        c.pepperVersion,
        now,
        now,
        now,
      ),
      sql(
        this.db,
        'INSERT INTO users_profiles(user_id,display_name,updated_at) VALUES(?,?,?)',
        id,
        name,
        now,
      ),
      this.audit(operationId, id, 'REGISTER', 'USER', id, now),
    ]);
  }
  async issue(userId: string, i: TokenIssue) {
    await batch(this.db, this.issueStatements(userId, i));
  }
  async tokenByHash(hash: string) {
    const t = await sql(this.db, 'SELECT * FROM users_auth_tokens WHERE token_hash=?', hash).first<{
      id: string;
      user_id: string;
      purpose: AuthToken['purpose'];
      created_at: number;
      expires_at: number;
      consumed_at: number | null;
      invalidated_at: number | null;
    }>();
    return (
      t && {
        id: t.id,
        userId: t.user_id,
        purpose: t.purpose,
        createdAt: t.created_at,
        expiresAt: t.expires_at,
        consumedAt: t.consumed_at,
        invalidatedAt: t.invalidated_at,
      }
    );
  }
  async consume(t: AuthToken, op: string, now: number, c?: Credential) {
    const statements = [
      sql(
        this.db,
        'INSERT INTO users_auth_consumptions(token_id,operation_id,purpose,consumed_at) VALUES(?,?,?,?)',
        t.id,
        op,
        t.purpose,
        now,
      ),
    ];
    if (c) {
      statements.push(
        sql(
          this.db,
          'UPDATE users_accounts SET password_hash=?,password_salt=?,password_algorithm=?,password_iterations=?,password_pepper_version=?,auth_version=auth_version+1,updated_at=? WHERE id=?',
          c.hash,
          c.salt,
          c.algorithm,
          c.iterations,
          c.pepperVersion,
          now,
          t.userId,
        ),
        sql(
          this.db,
          'UPDATE users_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',
          now,
          t.userId,
        ),
        sql(
          this.db,
          'UPDATE users_auth_tokens SET invalidated_at=? WHERE user_id=? AND consumed_at IS NULL AND invalidated_at IS NULL',
          now,
          t.userId,
        ),
      );
    } else
      statements.push(
        sql(
          this.db,
          'UPDATE users_accounts SET verified_at=COALESCE(verified_at,?),updated_at=? WHERE id=?',
          now,
          now,
          t.userId,
        ),
      );
    statements.push(this.audit(op, t.userId, t.purpose, 'USER', t.userId, now));
    await batch(this.db, statements);
  }
  async createSession(s: SessionRecord) {
    await batch(this.db, [
      sql(
        this.db,
        'INSERT INTO users_sessions(id,user_id,auth_version,created_at,expires_at,mfa_verified_at) VALUES(?,?,?,?,?,?)',
        s.id,
        s.userId,
        s.authVersion,
        s.createdAt,
        s.expiresAt,
        s.mfaVerifiedAt,
      ),
      this.audit(s.id, s.userId, 'LOGIN', 'SESSION', s.id, s.createdAt),
    ]);
  }
  async session(id: string) {
    const s = await sql(this.db, 'SELECT * FROM users_sessions WHERE id=?', id).first<{
      id: string;
      user_id: string;
      auth_version: number;
      created_at: number;
      expires_at: number;
      revoked_at: number | null;
      mfa_verified_at: number | null;
    }>();
    return (
      s && {
        id: s.id,
        userId: s.user_id,
        authVersion: s.auth_version,
        createdAt: s.created_at,
        expiresAt: s.expires_at,
        revokedAt: s.revoked_at,
        mfaVerifiedAt: s.mfa_verified_at,
      }
    );
  }
  async revoke(id: string, now: number) {
    await sql(
      this.db,
      'UPDATE users_sessions SET revoked_at=COALESCE(revoked_at,?) WHERE id=?',
      now,
      id,
    ).run();
  }
  async createChallenge(id: string, hash: string, userId: string, now: number) {
    await sql(
      this.db,
      'INSERT INTO users_mfa_challenges(id,user_id,challenge_hash,created_at,expires_at) VALUES(?,?,?,?,?)',
      id,
      userId,
      hash,
      now,
      now + 300,
    ).run();
  }
  async challengeAttempt(id: string, now: number): Promise<Challenge | null> {
    const c = await sql(
      this.db,
      'UPDATE users_mfa_challenges SET attempts=attempts+1 WHERE id=? AND consumed_at IS NULL AND expires_at>? AND attempts<5 RETURNING *',
      id,
      now,
    ).first<{
      id: string;
      user_id: string;
      expires_at: number;
      consumed_at: number | null;
      attempts: number;
    }>();
    return (
      c && {
        id: c.id,
        userId: c.user_id,
        expiresAt: c.expires_at,
        consumedAt: c.consumed_at,
        attempts: c.attempts,
      }
    );
  }
  async mfaSecret(userId: string) {
    const c = await sql(
      this.db,
      'SELECT encrypted_secret,last_accepted_step FROM users_mfa_credentials WHERE user_id=?',
      userId,
    ).first<{ encrypted_secret: string; last_accepted_step: number | null }>();
    return c && { encrypted: c.encrypted_secret, lastStep: c.last_accepted_step };
  }
  async consumeMfa(ch: Challenge, step: number, now: number) {
    await batch(this.db, [
      sql(
        this.db,
        'INSERT INTO users_mfa_consumptions(challenge_id,user_id,step,consumed_at) VALUES(?,?,?,?)',
        ch.id,
        ch.userId,
        step,
        now,
      ),
    ]);
  }
  async privateProfile(id: string) {
    const r = await sql(this.db, profileSelect + ' WHERE p.user_id=?', id).first<ProfileRow>();
    return r && privateDto(r);
  }
  async publicProfiles(ids: string[]) {
    const result = new Map<string, PublicUser>();
    if (!ids.length) return result;
    const rows = await sql(
      this.db,
      profileSelect +
        ` WHERE a.enabled=1 AND a.verified_at IS NOT NULL AND p.user_id IN (${ids.map(() => '?').join(',')})`,
      ...ids,
    ).all<ProfileRow>();
    const reps = await this.reputation.summaries(ids);
    for (const r of rows.results)
      result.set(r.user_id, {
        id: r.user_id,
        displayName: r.display_name,
        school: r.school_id
          ? { id: r.school_id, name: r.school_name!, facultyId: r.faculty_id! }
          : null,
        faculty: r.faculty_id ? { id: r.faculty_id, name: r.faculty_name! } : null,
        bio: r.description,
        avatarUrl: r.photo_id ? `/api/v1/media/${r.photo_id}` : null,
        emailVerified: true,
        reputation: reps.get(r.user_id) ?? { average: null, count: 0 },
      });
    return result;
  }
  async updateProfile(actor: Actor, change: ProfileChange, now: number, op: string) {
    const old = await this.privateProfile(actor.id);
    if (!old) notFound();
    if (old.version !== change.expectedVersion) conflict();
    const school = change.schoolId === undefined ? old.schoolId : change.schoolId;
    if (
      school &&
      !(await sql(
        this.db,
        'SELECT s.id FROM users_schools s JOIN users_faculties f ON f.id=s.faculty_id WHERE s.id=? AND s.active=1 AND f.active=1',
        school,
      ).first())
    )
      throw new AppError(422, 'VALIDATION_ERROR', 'Escuela inválida');
    const photo = change.avatarMediaId === undefined ? old.avatarMediaId : change.avatarMediaId;
    const stmts = [
      sql(
        this.db,
        "INSERT INTO administration_mutation_guards(operation_id,entity_type,entity_id,actor_id,expected_version,created_at) VALUES(?,'PROFILE',?,?,?,?)",
        op,
        actor.id,
        actor.id,
        change.expectedVersion,
        now,
      ),
    ];
    if (photo && photo !== old.avatarMediaId) {
      const m = await sql(
        this.db,
        "SELECT id FROM media_objects WHERE id=? AND owner_id=? AND context='PROFILE' AND (state='STAGED' OR (state='CLAIMED' AND claimed_entity_id=?))",
        photo,
        actor.id,
        actor.id,
      ).first();
      if (!m) throw new AppError(422, 'VALIDATION_ERROR', 'Foto inválida');
      stmts.push(
        sql(
          this.db,
          "UPDATE media_objects SET state='CLAIMED',claimed_entity_id=?,claimed_at=? WHERE id=? AND state='STAGED'",
          actor.id,
          now,
          photo,
        ),
      );
    }
    stmts.push(
      sql(
        this.db,
        'UPDATE users_profiles SET display_name=?,school_id=?,description=?,photo_id=?,version=version+1,updated_at=? WHERE user_id=? AND version=?',
        change.displayName ?? old.displayName,
        school,
        change.bio ?? old.bio,
        photo,
        now,
        actor.id,
        change.expectedVersion,
      ),
      this.audit(op, actor.id, 'UPDATE_PROFILE', 'USER', actor.id, now),
    );
    if (old.avatarMediaId && photo !== old.avatarMediaId)
      stmts.push(
        sql(
          this.db,
          "UPDATE media_objects SET state='ABANDONED',claimed_entity_id=NULL,claimed_at=NULL,abandoned_at=? WHERE id=? AND owner_id=? AND context='PROFILE'",
          now,
          old.avatarMediaId,
          actor.id,
        ),
      );
    await batch(this.db, stmts);
    return (await this.privateProfile(actor.id))!;
  }
  async faculties() {
    return (
      await sql(
        this.db,
        'SELECT id,name FROM users_faculties WHERE active=1 ORDER BY name',
      ).all<Faculty>()
    ).results;
  }
  async schools(facultyId?: string) {
    return (
      await sql(
        this.db,
        'SELECT s.id,s.name,s.faculty_id facultyId FROM users_schools s JOIN users_faculties f ON f.id=s.faculty_id WHERE s.active=1 AND f.active=1' +
          (facultyId ? ' AND s.faculty_id=?' : '') +
          ' ORDER BY s.name',
        ...(facultyId ? [facultyId] : []),
      ).all<School>()
    ).results;
  }
  async limit(scope: string, keyHash: string, window: number, max: number, now: number) {
    const start = Math.floor(now / window) * window;
    const row = await sql(
      this.db,
      'INSERT INTO users_rate_limits(scope,key_hash,window_start,count,expires_at) VALUES(?,?,?,1,?) ON CONFLICT(scope,key_hash,window_start) DO UPDATE SET count=count+1 RETURNING count',
      scope,
      keyHash,
      start,
      start + window,
    ).first<{ count: number }>();
    return row!.count > max ? start + window - now : 0;
  }
}
