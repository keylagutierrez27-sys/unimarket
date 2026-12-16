import { AppError } from '../../../platform/application/errors';
import type { Input, Row } from '../../../platform/application/slice3-operation-ports';
import type { Actor } from '../../../platform/domain/actor';
import { sql, type Database } from '../../../platform/d1';
import { iso, page } from '../../../platform/infrastructure/d1-slice3-repository';
export class D1TrustRepository {
  constructor(
    private db: Database,
    private now: () => number,
    private id: () => string,
  ) {}
  async list(
    view: string,
    actor: Actor | null,
    p: Record<string, string>,
    q: Input,
  ): Promise<unknown> {
    if (view === 'auditEvidenceRead') {
      const now = this.now();
      const result = await sql(
        this.db,
        `INSERT INTO administration_audit_entries(id,actor_id,action,entity_type,entity_id,created_at) SELECT ?,?,'INCIDENT_EVIDENCE_READ','INCIDENT',?,? WHERE EXISTS(SELECT 1 FROM users_accounts u JOIN users_sessions ss ON ss.user_id=u.id WHERE u.id=? AND u.enabled=1 AND u.auth_version=? AND ss.id=? AND ss.revoked_at IS NULL AND ss.expires_at>? AND ss.auth_version=u.auth_version AND (u.role='STUDENT' OR ss.mfa_verified_at IS NOT NULL)) AND EXISTS(SELECT 1 FROM trust_incidents i LEFT JOIN agreements_agreements a ON a.id=i.target_agreement_id WHERE i.id=? AND ((? IN('STUDENT','ADMIN') AND (i.reporter_id=? OR (i.access_scope='AGREEMENT_PARTIES' AND ? IN(a.buyer_id,a.seller_id)))) OR (?='ADMIN' AND EXISTS(SELECT 1 FROM trust_incident_access x JOIN users_sessions ss ON ss.id=? WHERE x.incident_id=i.id AND x.user_id=? AND x.revoked_at IS NULL AND ss.mfa_verified_at IS NOT NULL))))`,
        this.id(),
        actor!.id,
        p.incidentId!,
        now,
        actor!.id,
        actor!.authVersion,
        actor!.sessionId,
        now,
        p.incidentId!,
        actor!.role,
        actor!.id,
        actor!.id,
        actor!.role,
        actor!.sessionId,
        actor!.id,
      ).run();
      if (result.meta.changes !== 1) throw new AppError(403, 'FORBIDDEN', 'Acceso revocado');
      return {};
    }
    const all = async (query: string, ...v: (string | number | null)[]) =>
      (await sql(this.db, query, ...v).all<Row>()).results;
    if (view === 'listPublicReviews') {
      const rows = await all(
        'SELECT r.*,p.display_name FROM trust_reviews r JOIN users_profiles p ON p.user_id=r.author_id WHERE r.subject_id=? AND r.valid=1 ORDER BY r.created_at DESC',
        p.userId!,
      );
      const summary = await sql(
        this.db,
        'SELECT count(*) AS count,avg(rating) AS average FROM trust_reviews WHERE subject_id=? AND valid=1',
        p.userId!,
      ).first<Row>();
      return {
        ...page(
          rows.map((r) => ({
            id: r.id,
            author: { userId: r.author_id, displayName: r.display_name },
            rating: r.rating,
            comment: r.comment,
            createdAt: iso(r.created_at),
          })),
          q,
        ),
        reputation: { average: summary?.average ?? null, count: summary?.count ?? 0 },
      };
    }
    const summary = (r: Row) => ({
      id: r.id,
      target: {
        type: r.target_agreement_id ? 'AGREEMENT' : r.target_user_id ? 'USER' : 'LISTING',
        id: r.target_agreement_id ?? r.target_user_id ?? r.target_listing_id,
      },
      status: r.status,
      version: r.lock_version,
      createdAt: iso(r.created_at),
      updatedAt: iso(r.updated_at),
      accessScope: r.access_scope,
    });
    if (view === 'listOwnIncidents' || view === 'listAdminIncidentMetadata') {
      const rows = await all(
        `SELECT i.* FROM trust_incidents i LEFT JOIN agreements_agreements a ON a.id=i.target_agreement_id WHERE (?=1 OR i.reporter_id=? OR (i.access_scope='AGREEMENT_PARTIES' AND (a.buyer_id=? OR a.seller_id=?))) AND (? IS NULL OR i.status=?) AND (? IS NULL OR i.target_agreement_id=?) ORDER BY i.created_at DESC`,
        view === 'listAdminIncidentMetadata' ? 1 : 0,
        actor!.id,
        actor!.id,
        actor!.id,
        (q.status as string) ?? null,
        (q.status as string) ?? null,
        (q.agreementId as string) ?? null,
        (q.agreementId as string) ?? null,
      );
      return page(rows.map(summary), q);
    }
    if (
      ['getAuthorizedIncident', 'getAssignedAdminIncident', 'listIncidentResolutions'].includes(
        view,
      )
    ) {
      const resolutions = await all(
        'SELECT * FROM trust_incident_resolutions WHERE incident_id=? ORDER BY created_at',
        p.incidentId!,
      );
      const mapped = resolutions.map((r) => ({
        id: r.id,
        incidentId: r.incident_id,
        adminId: r.admin_id,
        resolution: r.resolution,
        createdAt: iso(r.created_at),
      }));
      if (view === 'listIncidentResolutions') return { items: mapped };
      const i = (await all('SELECT * FROM trust_incidents WHERE id=?', p.incidentId!))[0]!;
      const evidence = await all(
        'SELECT m.*,e.created_at AS attached_at FROM trust_incident_evidence e JOIN media_objects m ON m.id=e.media_id WHERE e.incident_id=?',
        p.incidentId!,
      );
      const result = {
        ...summary(i),
        reporterId: i.reporter_id,
        reason: i.reason,
        resolvedAt: iso(i.resolved_at),
        evidence: evidence.map((m) => ({
          mediaId: m.id,
          mime: m.content_type,
          sizeBytes: m.size_bytes,
          visibility: 'PRIVATE',
          createdAt: iso(m.attached_at),
          downloadPath: '/api/v1/incidents/' + i.id + '/evidence/' + m.id,
        })),
        resolutions: mapped,
        allowedActions:
          i.status === 'RESOLVED'
            ? ['READ_EVIDENCE']
            : view === 'getAssignedAdminIncident'
              ? ['READ_EVIDENCE', 'ASSIGN_REVIEWER', 'RESOLVE_INCIDENT']
              : i.reporter_id === actor!.id
                ? ['ATTACH_EVIDENCE', 'READ_EVIDENCE']
                : ['READ_EVIDENCE'],
      };
      if (view === 'getAssignedAdminIncident') {
        const assignments = await all(
          'SELECT * FROM trust_incident_access WHERE incident_id=?',
          p.incidentId!,
        );
        return {
          ...result,
          assignments: assignments.map((r) => ({
            incidentId: r.incident_id,
            adminId: r.user_id,
            version: r.lock_version,
            justification: r.justification,
            grantedAt: iso(r.granted_at),
            revokedAt: iso(r.revoked_at),
          })),
        };
      }
      return result;
    }
  }
}
