import type { S3Command } from '../../../platform/application/slice3-operation-ports';
import { sql, type Database } from '../../../platform/d1';
export class D1TrustMutations {
  constructor(private db: Database) {}
  async build(c: S3Command) {
    const d = c.data,
      q = (s: string, ...v: (string | number | null)[]) => sql(this.db, s, ...v),
      s = (k: string) => String(d[k] ?? '');
    const rows: D1PreparedStatement[] = [];
    switch (c.operation) {
      case 'submitCompletedAgreementReview':
        rows.push(
          q(
            'INSERT INTO trust_reviews(id,agreement_id,author_id,subject_id,rating,comment,created_at) VALUES(?,?,?,?,?,?,?)',
            c.id,
            s('agreementId'),
            c.actor.id,
            s('subject'),
            Number(d.rating),
            s('comment'),
            c.now,
          ),
        );
        break;
      case 'createIncident':
        rows.push(
          q(
            'INSERT INTO trust_incidents(id,reporter_id,target_user_id,target_listing_id,target_agreement_id,reason,created_at,updated_at,access_scope,target_agreement_status_snapshot) VALUES(?,?,?,?,?,?,?,?,?,?)',
            c.id,
            c.actor.id,
            d.targetType === 'USER' ? s('targetId') : null,
            d.targetType === 'LISTING' ? s('targetId') : null,
            d.targetType === 'AGREEMENT' ? s('targetId') : null,
            s('reason'),
            c.now,
            c.now,
            d.targetType === 'AGREEMENT' ? 'AGREEMENT_PARTIES' : 'REPORTER_ONLY',
            d.snapshot as string | null,
          ),
        );
        break;
      case 'attachPrivateIncidentEvidence':
        rows.push(
          q(
            `INSERT INTO media_objects(id,owner_id,object_key,context,content_type,size_bytes,sha256,state,claimed_entity_id,claimed_at,created_at,visibility) VALUES(?,?,?,'INCIDENT',?,?,?,'CLAIMED',?,?,?,'PRIVATE')`,
            c.id,
            c.actor.id,
            s('objectKey'),
            s('mime'),
            Number(d.size),
            s('sha'),
            s('incidentId'),
            c.now,
            c.now,
          ),
          q(
            'INSERT INTO trust_incident_evidence(incident_id,media_id,added_by,created_at) VALUES(?,?,?,?)',
            s('incidentId'),
            c.id,
            c.actor.id,
            c.now,
          ),
          q(
            'UPDATE trust_incidents SET lock_version=lock_version+1,updated_at=? WHERE id=?',
            c.now,
            s('incidentId'),
          ),
        );
        break;
      case 'assignIncidentReviewer':
      case 'startIncidentReview': {
        const admin = c.operation === 'startIncidentReview' ? c.actor.id : s('adminId');
        rows.push(
          q(
            `INSERT INTO trust_incident_access(incident_id,user_id,granted_by,justification,granted_at) VALUES(?,?,?,?,?) ON CONFLICT(incident_id,user_id) DO UPDATE SET granted_by=excluded.granted_by,justification=excluded.justification,granted_at=excluded.granted_at,revoked_at=NULL,lock_version=trust_incident_access.lock_version+1`,
            c.id,
            admin,
            c.actor.id,
            s('reason'),
            c.now,
          ),
        );
        rows.push(
          q(
            "UPDATE trust_incidents SET status=CASE WHEN ?='startIncidentReview' THEN 'IN_REVIEW' ELSE status END,lock_version=lock_version+1,updated_at=? WHERE id=?",
            c.operation,
            c.now,
            c.id,
          ),
        );
        break;
      }
      case 'revokeIncidentReviewer':
        rows.push(
          q(
            'UPDATE trust_incident_access SET revoked_at=?,lock_version=lock_version+1 WHERE incident_id=? AND user_id=?',
            c.now,
            c.id,
            s('adminId'),
          ),
          q(
            'UPDATE trust_incidents SET lock_version=lock_version+1,updated_at=? WHERE id=?',
            c.now,
            c.id,
          ),
        );
        break;
      case 'resolveIncident':
        rows.push(
          q(
            'INSERT INTO trust_incident_resolutions(id,incident_id,admin_id,resolution,created_at,operation_id,incident_version) VALUES(?,?,?,?,?,?,?)',
            c.operationId,
            c.id,
            c.actor.id,
            s('reason'),
            c.now,
            c.operationId,
            Number(d.expectedVersion),
          ),
          q(
            "UPDATE trust_incidents SET status='RESOLVED',lock_version=lock_version+1,updated_at=?,resolved_at=? WHERE id=?",
            c.now,
            c.now,
            c.id,
          ),
        );
        break;
    }
    return rows;
  }
}
