import { canonical } from '../../../platform/application/operation-ports';
import { canParticipate } from '../../../platform/domain/actor';
import { Slice3Service } from '../../../platform/application/slice3-service';
import {
  string as s,
  num as n,
  type Call,
  type Row,
  type PrivateEvidencePort,
  type S3Security,
  type Slice3Repository,
  type Slice3UnitOfWork,
} from '../../../platform/application/slice3-operation-ports';
import {
  canReadIncident,
  validateReview,
  validateEvidenceFile,
  validateIncidentAgreement,
} from '../domain/rules';
export class TrustService extends Slice3Service {
  constructor(
    repo: Slice3Repository,
    uow: Slice3UnitOfWork,
    security: S3Security,
    clock: { now(): number },
    private evidence: PrivateEvidencePort,
  ) {
    super(repo, uow, security, clock);
  }
  private async authorize(c: Call, i: Row) {
    const actor = this.actor(c);
    const a = i.target_agreement_id
      ? await this.row('agreement', s(i, 'target_agreement_id'))
      : null;
    const grant =
      actor.role === 'ADMIN' && actor.mfa
        ? await this.repo.get('assignment', s(i, 'id') + ':' + actor.id)
        : null;
    this.allow(
      canReadIncident(
        {
          reporter: s(i, 'reporter_id'),
          buyer: a ? s(a, 'buyer_id') : '',
          seller: a ? s(a, 'seller_id') : '',
          scope: s(i, 'access_scope'),
        },
        actor.id,
        !!grant && grant.revoked_at === null && s(grant, 'justification').trim().length > 0,
      ),
    );
    const participant =
      i.reporter_id === actor.id ||
      (i.access_scope === 'AGREEMENT_PARTIES' && a && [a.buyer_id, a.seller_id].includes(actor.id));
    if (actor.role === 'ADMIN')
      this.allow(actor.mfa && (participant || (!!grant && grant.revoked_at === null)));
  }
  async attach(c: Call, bytes: Uint8Array, mime: string) {
    const i = await this.row('incident', c.params.incidentId!);
    await this.authorize(c, i);
    this.allow(i.reporter_id === this.actor(c).id);
    const inspected = await this.evidence.inspect(bytes, mime);
    const safe = {
      ...c,
      body: {
        expectedVersion: c.body.expectedVersion,
        mime: inspected.mime,
        size: bytes.length,
        sha: inspected.hash,
      },
    };
    const hash = await this.security.hash(
      canonical({ operation: c.operation, params: c.params, body: safe.body }),
    );
    const replay = await this.uow.replay(this.actor(c), c.operation, c.key, hash);
    if (replay) return replay;
    this.version(i, c.body.expectedVersion);
    this.state(['OPEN', 'IN_REVIEW'].includes(s(i, 'status')));
    const count = await this.repo.get('evidenceCount', s(i, 'id'));
    validateEvidenceFile(bytes.length, inspected.mime, n(count ?? {}, 'count'));
    const objectKey = 'private/incidents/' + this.security.id();
    await this.evidence.put(objectKey, bytes, inspected.mime);
    return this.mutation(
      safe,
      'EVIDENCE',
      this.security.id(),
      [{ kind: 'incident', id: s(i, 'id'), version: n(i, 'lock_version') }],
      { incidentId: i.id, objectKey },
      [],
      '/incidentes/' + i.id,
    );
  }

  async run(c: Call): Promise<unknown> {
    const { operation: o, params: p, body: b } = c;
    if (o === 'listPublicReviews') return this.repo.list(o, null, p, c.query);
    const actor = this.actor(c, p.admin === 'true');
    if (o === 'listOwnIncidents' || o === 'listAdminIncidentMetadata')
      return this.repo.list(o, actor, p, c.query);
    if (o === 'submitCompletedAgreementReview') {
      const a = await this.row('agreement', p.agreementId!);
      this.allow(canParticipate(actor) && (a.buyer_id === actor.id || a.seller_id === actor.id));
      validateReview(s(a, 'status'), n(b, 'rating'), s(b, 'comment'));
      const subject = actor.id === a.buyer_id ? s(a, 'seller_id') : s(a, 'buyer_id');
      return this.mutation(
        c,
        'REVIEW',
        this.security.id(),
        [{ kind: 'agreement', id: p.agreementId!, version: n(a, 'lock_version') }],
        { agreementId: p.agreementId, subject },
        [subject],
        '/usuarios/' + subject,
      );
    }
    if (o === 'createIncident') {
      this.allow(canParticipate(actor));
      const target = b.target as { type: string; id: string };
      let locks: { kind: string; id: string; version: number }[] = [],
        recipients: string[] = [],
        snapshot: string | null = null;
      const r = await this.row(
        target.type === 'AGREEMENT' ? 'agreement' : target.type === 'USER' ? 'account' : 'listing',
        target.id,
      );
      if (target.type === 'AGREEMENT') {
        this.allow(r.buyer_id === actor.id || r.seller_id === actor.id);
        validateIncidentAgreement(s(r, 'status'));
        locks = [{ kind: 'agreement', id: target.id, version: n(r, 'lock_version') }];
        recipients = [s(r, 'buyer_id'), s(r, 'seller_id')];
        snapshot = s(r, 'status');
      }
      return this.mutation(
        c,
        'INCIDENT',
        this.security.id(),
        locks,
        { targetType: target.type, targetId: target.id, snapshot },
        [actor.id],
        '/incidentes',
      );
    }
    const i = await this.row('incident', p.incidentId!);
    const reviewOps = ['startIncidentReview', 'assignIncidentReviewer', 'revokeIncidentReviewer'];
    if (reviewOps.includes(o)) this.actor(c, true);
    else await this.authorize(c, i);
    if (
      ['getAuthorizedIncident', 'getAssignedAdminIncident', 'listIncidentResolutions'].includes(o)
    )
      return this.repo.list(o, actor, p, c.query);
    if (o === 'getPrivateIncidentEvidence') {
      const m = await this.row('evidence', p.mediaId!);
      this.allow(m.incident_id === i.id && m.visibility === 'PRIVATE');
      const file = await this.evidence.get(s(m, 'object_key'));
      this.state(file, 'EVIDENCE_UNAVAILABLE');
      await this.authorize(c, await this.row('incident', p.incidentId!));
      await this.repo.list('auditEvidenceRead', actor, p, {});
      // Return actual validated media type; never an R2 URL.
      return {
        download: file.bytes,
        mime: s(m, 'content_type'),
        filename: 'evidencia' + (m.content_type === 'application/pdf' ? '.pdf' : '.img'),
      };
    }
    this.version(i, b.expectedVersion);
    const lock = { kind: 'incident', id: p.incidentId!, version: n(i, 'lock_version') };
    if (o === 'attachPrivateIncidentEvidence') {
      this.allow(i.reporter_id === actor.id);
      this.state(['OPEN', 'IN_REVIEW'].includes(s(i, 'status')));
      this.state(typeof b.objectKey === 'string');
      return this.mutation(
        c,
        'EVIDENCE',
        this.security.id(),
        [lock],
        { incidentId: p.incidentId },
        [],
        '/incidentes/' + p.incidentId,
      );
    }
    this.state(i.status !== 'RESOLVED');
    if (o === 'assignIncidentReviewer') {
      const admin = await this.row('account', s(b, 'adminId'));
      this.state(admin.enabled === 1 && admin.role === 'ADMIN');
      return this.mutation(
        c,
        'ASSIGNMENT',
        p.incidentId!,
        [lock],
        { adminId: b.adminId },
        [s(b, 'adminId')],
        '/administracion/incidentes/' + p.incidentId,
      );
    }
    if (o === 'revokeIncidentReviewer')
      return this.mutation(
        c,
        'ASSIGNMENT',
        p.incidentId!,
        [lock],
        { adminId: p.adminId },
        [],
        '/administracion/incidentes',
      );
    if (o === 'startIncidentReview')
      return this.mutation(
        c,
        'INCIDENT',
        p.incidentId!,
        [lock],
        {},
        [s(i, 'reporter_id'), actor.id],
        '/incidentes/' + p.incidentId,
      );
    if (o === 'resolveIncident') {
      this.actor(c, true);
      this.state(i.status === 'IN_REVIEW');
      const agreement = i.target_agreement_id
        ? await this.row('agreement', s(i, 'target_agreement_id'))
        : null;
      const recipients = [
        s(i, 'reporter_id'),
        ...(agreement ? [s(agreement, 'buyer_id'), s(agreement, 'seller_id')] : []),
      ];
      return this.mutation(
        c,
        'INCIDENT',
        p.incidentId!,
        [lock],
        {},
        recipients,
        '/incidentes/' + p.incidentId,
      );
    }
    throw new Error('Unknown trust operation');
  }
}
