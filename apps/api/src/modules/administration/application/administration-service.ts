import { validateReportCriteria } from '../domain/report-criteria';
import { validateModeration } from '../domain/moderation';
import { Slice3Service } from '../../../platform/application/slice3-service';
import {
  string as s,
  num as n,
  type Call,
  type S3Security,
  type Slice3Repository,
  type Slice3UnitOfWork,
} from '../../../platform/application/slice3-operation-ports';
import type { ReportSnapshotReader, ReportExporterPort } from './ports';
import { reportKinds, validateWorkbookBudget } from '../domain/report';
export class AdministrationService extends Slice3Service {
  constructor(
    repo: Slice3Repository,
    uow: Slice3UnitOfWork,
    security: S3Security,
    clock: { now(): number },
    private reports: ReportSnapshotReader,
    private exporter: ReportExporterPort,
  ) {
    super(repo, uow, security, clock);
  }
  async run(c: Call): Promise<unknown> {
    const a = this.actor(c, true),
      o = c.operation,
      b = c.body,
      p = c.params;
    if (
      [
        'listModerationListings',
        'listModerationUsers',
        'listAdminCategories',
        'listAuditEntries',
        'listEmailTaskMetadata',
      ].includes(o)
    )
      return this.repo.list(o, a, p, c.query);
    if (o === 'getOperationalDashboard') {
      validateReportCriteria('agreements', s(c.query, 'from'), s(c.query, 'to'));
      return this.reports.dashboard(a, c.query);
    }
    if (o === 'exportOperationalXlsx') {
      validateReportCriteria(
        p.kind!,
        s(c.query, 'from'),
        s(c.query, 'to'),
        c.query.categoryId as string | undefined,
        c.query.facultyId as string | undefined,
      );
      this.state(reportKinds.includes(p.kind as (typeof reportKinds)[number]), 'INVALID_REPORT');
      const snapshot = await this.reports.snapshot(p.kind!, a, c.query);
      this.state(c.query.fingerprint === snapshot.fingerprint, 'REPORT_CHANGED');
      validateWorkbookBudget(
        [snapshot.rows.length + 1, 4],
        snapshot.columns.length * (snapshot.rows.length + 1) + 8,
      );
      const bytes = this.exporter.export(snapshot);
      await this.reports.auditDownload(a, snapshot);
      return {
        download: bytes,
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: 'unimarket-' + p.kind + '.xlsx',
      };
    }
    if (o === 'createCategory')
      return this.mutation(c, 'CATEGORY', 'cat-' + this.security.id(), []);
    if (o === 'updateCategory' || o === 'deactivateCategory') {
      const r = await this.row('category', p.categoryId!);
      this.version(r, b.expectedVersion);
      return this.mutation(c, 'CATEGORY', p.categoryId!, [
        { kind: 'category', id: p.categoryId!, version: n(r, 'lock_version') },
      ]);
    }
    if (o === 'moderateListing') {
      validateModeration(s(b, 'reason'), s(b, 'action'));
      const r = await this.row('listing', p.listingId!);
      this.version(r, b.expectedVersion, 'version');
      return this.mutation(
        c,
        'MODERATION',
        p.listingId!,
        [{ kind: 'listing', id: p.listingId!, version: n(r, 'version') }],
        {},
        [s(r, 'owner_id')],
        '/mis-publicaciones',
      );
    }
    if (o === 'moderateStudentAccount') {
      const r = await this.row('account', p.userId!);
      validateModeration(s(b, 'reason'), s(b, 'action'), s(r, 'role'));
      this.state(r.role === 'STUDENT', 'STUDENT_ONLY');
      this.version(r, b.expectedVersion, 'auth_version');
      return this.mutation(
        c,
        'MODERATION',
        p.userId!,
        [{ kind: 'account', id: p.userId!, version: n(r, 'auth_version') }],
        {},
        [p.userId!],
        '/perfil',
      );
    }
    if (o === 'retryFailedEmailTask') {
      const r = await this.row('emailTask', p.taskId!);
      this.state(
        r.status === 'FAILED' ||
          (r.status === 'SENDING' && n(r, 'lease_until') <= this.clock.now()),
      );
      this.state(r.last_error_code !== 'TOKEN_EXPIRED', 'TOKEN_EXPIRED');
      if (
        r.status === 'SENDING' ||
        r.last_error_code === 'MANUAL_REVIEW_REQUIRED' ||
        ((r.delivery_mode === 'RESEND' || r.delivery_mode === 'BREVO') &&
          r.first_attempt_at !== null &&
          this.clock.now() - n(r, 'first_attempt_at') >=
            (r.delivery_mode === 'BREVO' ? 900 : 86400))
      )
        this.state(b.acknowledgeDuplicateRisk === true, 'DUPLICATE_RISK_ACK_REQUIRED');
      return this.mutation(c, 'EMAIL_TASK', p.taskId!, [], {
        attempts: n(r, 'attempts'),
        status: r.status,
      });
    }
    throw new Error('Unknown administration operation');
  }
}
