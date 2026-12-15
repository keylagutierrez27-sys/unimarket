import { withD1Retry } from './platform/infrastructure/d1-retry';
import { D1CompletedListingMutations } from './modules/catalog/infrastructure/d1-completed-listing-mutations';
import { D1ReviewEligibility } from './modules/trust/infrastructure/d1-review-eligibility';
import { refundReportQuery } from './modules/payments/infrastructure/d1-report-projection';
import { usersStockQuery } from './modules/users/infrastructure/d1-report-projection';
import { listingsStockQuery } from './modules/catalog/infrastructure/d1-report-projection';
import { createMediaStorage } from './platform/media/d1-lightweight-storage';
import { auditReportProjection } from './modules/administration/infrastructure/d1-report-projection';
import { incidentsReportProjection } from './modules/trust/infrastructure/d1-report-projection';
import { tutoringReportProjection } from './modules/tutoring/infrastructure/d1-report-projection';
import { paymentsReportProjection } from './modules/payments/infrastructure/d1-report-projection';
import { agreementsReportProjection } from './modules/agreements/infrastructure/d1-report-projection';
import { slice3Projections } from './slice3-projections';
import { D1TutoringOperationEvents } from './modules/notifications/infrastructure/d1-tutoring-operation-events';
import { D1CategoryModeration } from './modules/catalog/infrastructure/d1-category-moderation';
import { D1UserModeration } from './modules/users/infrastructure/d1-user-moderation';
import { D1Slice2EmailEvents } from './modules/notifications/infrastructure/d1-slice2-email-events';
import { D1TutoringTerms } from './modules/tutoring/infrastructure/d1-tutoring-terms';
import { D1Slice3Repository } from './platform/infrastructure/d1-slice3-repository';
import { D1Slice3UnitOfWork } from './platform/infrastructure/d1-slice3-unit-of-work';
import { D1TutoringRepository } from './modules/tutoring/infrastructure/d1-tutoring-repository';
import {
  D1TutoringMutations,
  D1TutoringPaymentCoordination,
} from './modules/tutoring/infrastructure/d1-tutoring-mutations';
import { D1TrustRepository } from './modules/trust/infrastructure/d1-trust-repository';
import { D1TrustMutations } from './modules/trust/infrastructure/d1-trust-mutations';
import { D1NotificationsRepository } from './modules/notifications/infrastructure/d1-notifications-repository';
import { D1BusinessEvents } from './modules/notifications/infrastructure/d1-business-events';
import { D1Slice3Support } from './modules/administration/infrastructure/d1-slice3-support';
import { D1AdministrationRepository } from './modules/administration/infrastructure/d1-administration-repository';
import { D1Reports } from './modules/administration/infrastructure/d1-reports';
import { XlsxExporter } from './modules/administration/infrastructure/xlsx-exporter';
import { TutoringService } from './modules/tutoring/application/tutoring-service';
import { TrustService } from './modules/trust/application/trust-service';
import { NotificationsService } from './modules/notifications/application/notifications-service';
import { AdministrationService } from './modules/administration/application/administration-service';
import { mountTutoring } from './modules/tutoring/presentation/routes';
import { mountTrust } from './modules/trust/presentation/routes';
import { mountNotifications } from './modules/notifications/presentation/routes';
import { mountAdministration } from './modules/administration/presentation/routes';
import { PrivateEvidenceInspector } from './platform/media/private-evidence-inspector';
import { AppError } from './platform/application/errors';
import type { Call, Slice3Operations } from './platform/application/slice3-operation-ports';
import { canonical } from './platform/application/operation-ports';
import { sessionMiddleware } from './platform/http/session-middleware';
import { D1AgreementsRepository } from './modules/agreements/infrastructure/d1-agreements-repository';
import { D1PaymentsRepository } from './modules/payments/infrastructure/d1-payments-repository';
import { D1ListingReader } from './modules/catalog/infrastructure/d1-listing-reader';
import { D1AgreementMutations } from './modules/agreements/infrastructure/d1-agreement-mutations';
import { D1PaymentMutations } from './modules/payments/infrastructure/d1-payment-mutations';
import { D1OperationSupport } from './modules/administration/infrastructure/d1-operation-support';
import { D1OperationEvents } from './modules/notifications/infrastructure/d1-operation-events';
import { D1OperationUnitOfWork } from './platform/infrastructure/d1-operation-unit-of-work';
import { D1AgreementEvidenceGrants } from './modules/trust/infrastructure/d1-agreement-evidence-grants';
import { D1EvidenceReadAudit } from './modules/administration/infrastructure/d1-evidence-read-audit';
import { FinancialEvidenceInspector } from './modules/payments/infrastructure/r2-evidence-storage';
import { AgreementsService } from './modules/agreements/application/agreements-service';
import { PaymentsService } from './modules/payments/application/payments-service';
import { FinancialMediaService } from './modules/payments/application/financial-media-service';
import { mountAgreements } from './modules/agreements/presentation/routes';
import { mountPayments } from './modules/payments/presentation/routes';
import { D1AuditWriter } from './modules/administration/infrastructure/d1-audit-writer';
import type { AuditStatement } from './platform/d1';
import { Hono } from 'hono';
import type { Bindings } from './platform/bindings';
import type { HttpEnv } from './platform/http/types';
import { validateConfig } from './platform/config';
import { configureHttp } from './platform/http/middleware';
import { WebCryptoSecurity } from './modules/users/infrastructure/web-crypto-security';
import { D1UsersRepository } from './modules/users/infrastructure/d1-users-repository';
import { D1ReputationReader } from './modules/trust/infrastructure/d1-reputation-reader';
import { UsersService } from './modules/users/application/users-service';
import { CatalogService } from './modules/catalog/application/catalog-service';
import { D1CatalogRepository } from './modules/catalog/infrastructure/d1-catalog-repository';
import {
  CatalogCache,
  type PublicCache,
} from './modules/catalog/infrastructure/cloudflare-catalog-cache';
import { D1MediaRepository } from './platform/media/d1-media-repository';
import { StructuralImageInspector } from './platform/media/r2-image-storage';
import { MediaService } from './platform/application/media-use-cases';
import {
  AuthEmailOutbox,
  type EmailSink,
} from './modules/notifications/infrastructure/auth-email-outbox';
import { mountUsers } from './modules/users/presentation/routes';
import { mountCatalog } from './modules/catalog/presentation/routes';
import { mountMedia } from './platform/http/media-routes';
const workerPublicCacheScope = {};
export function createApplication(
  env: Bindings,
  options: { now?: () => number; cache?: PublicCache; emailSink?: EmailSink } = {},
) {
  const config = validateConfig(env),
    clock = { now: options.now ?? (() => Math.floor(Date.now() / 1000)) },
    db = withD1Retry(env.DB.withSession('first-primary')),
    security = new WebCryptoSecurity(env);
  const storage = createMediaStorage(db, env.MEDIA);
  const auditWriter = new D1AuditWriter(db);
  const audit: AuditStatement = (id, actorId, action, entityType, entityId, createdAt) =>
    auditWriter.statement({ id, actorId, action, entityType, entityId, createdAt });
  const profiles = new D1UsersRepository(
    db,
    new D1ReputationReader(db),
    audit,
    config.deliveryMode,
  );
  const users = new UsersService(profiles, security, clock, config);
  const catalog = new CatalogService(new D1CatalogRepository(db, profiles, audit), clock, security);
  const media = new MediaService(
    new D1MediaRepository(db),
    storage.images,
    new StructuralImageInspector(),
    security,
    clock,
  );
  const mail = new AuthEmailOutbox(db, security, env, clock.now, options.emailSink);
  const cache: PublicCache = options.cache ?? {
    async match(request) {
      return (caches as unknown as { default: PublicCache }).default.match(request);
    },
    async put(request, response) {
      await (caches as unknown as { default: PublicCache }).default.put(request, response);
    },
  };
  const catalogCache = new CatalogCache(db, cache, {
    scope: options.cache ?? workerPublicCacheScope,
    now: () => clock.now() * 1000,
  });
  const agreementRepo = new D1AgreementsRepository(db),
    paymentRepo = new D1PaymentsRepository(db, security);
  const s3security = {
    id: () => security.id(),
    hash: (v: string) => security.abuseKey(v),
    encrypt: (v: string) => security.encrypt(v),
    decrypt: (v: string) => security.decrypt(v),
  };
  const businessEvents = new D1BusinessEvents(
    db,
    s3security,
    config.deliveryMode,
    config.keyVersion,
    env.APP_BASE_URL || env.APP_ORIGIN,
  );
  const tutoringMutations = new D1TutoringMutations(db, config.keyVersion);
  const operationUow = new D1OperationUnitOfWork(
    db,
    [
      new D1AgreementMutations(db),
      new D1CompletedListingMutations(db, () => security.id()),
      new D1PaymentMutations(db),
      new D1TutoringPaymentCoordination(db, tutoringMutations),
      new D1TutoringOperationEvents(db, businessEvents, s3security),
      new D1OperationEvents(db, () => security.id()),
      new D1Slice2EmailEvents(
        db,
        {
          id: () => security.id(),
          hash: (v) => security.abuseKey(v),
          encrypt: (v) => security.encrypt(v),
          decrypt: (v) => security.decrypt(v),
        },
        config.deliveryMode,
        config.keyVersion,
        env.APP_BASE_URL || env.APP_ORIGIN,
      ),
      new D1OperationSupport(db),
    ],
    clock,
  );
  const operationSecurity = {
    id: () => security.id(),
    hash: (value: string) => security.abuseKey(value),
  };
  const agreements = new AgreementsService(
    agreementRepo,
    new D1ListingReader(db),
    paymentRepo,
    operationUow,
    operationSecurity,
    clock,
    new D1TutoringTerms(db, clock.now),
    new D1ReviewEligibility(db),
  );
  const payments = new PaymentsService(
    paymentRepo,
    agreementRepo,
    security,
    config.keyVersion,
    operationUow,
    operationSecurity,
    clock,
  );
  const financialMedia = new FinancialMediaService(
    paymentRepo,
    agreementRepo,
    new FinancialEvidenceInspector(),
    storage.privateFiles,
    new D1AgreementEvidenceGrants(db),
    new D1EvidenceReadAudit(db, () => security.id()),
    operationUow,
    operationSecurity,
    clock,
  );
  const app = new Hono<HttpEnv>();
  configureHttp(app, env.APP_ORIGIN, env.APP_ALLOWED_ORIGINS);
  app.use('*', async (c, next) => {
    await next();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method) && c.res.ok) catalogCache.invalidate();
  });
  mountUsers(app, users, config.secure, media);
  const privateAuth = sessionMiddleware(users);
  for (const prefix of ['/api/v1/requests', '/api/v1/agreements', '/api/v1/payments']) {
    app.use(prefix, privateAuth);
    app.use(prefix + '/*', privateAuth);
  }
  app.use('/api/v1/payments/media', async (c, next) => {
    if (c.req.method === 'POST') await users.limit('upload', c.get('actor').id, 3600, 30);
    await next();
  });
  const tutoringRepo = new D1TutoringRepository(db, clock.now),
    trustRepo = new D1TrustRepository(db, clock.now, () => security.id()),
    notificationsRepo = new D1NotificationsRepository(db),
    administrationRepo = new D1AdministrationRepository(db);
  const s3repo = new D1Slice3Repository(
    db,
    [
      tutoringRepo.list.bind(tutoringRepo),
      trustRepo.list.bind(trustRepo),
      notificationsRepo.list.bind(notificationsRepo),
      administrationRepo.list.bind(administrationRepo),
    ],
    slice3Projections,
  );
  const s3uow = new D1Slice3UnitOfWork(
    db,
    [
      tutoringMutations,
      new D1TrustMutations(db),
      new D1CategoryModeration(db),
      new D1UserModeration(db),
      businessEvents,
      new D1Slice3Support(db),
    ],
    clock.now,
  );
  const tutoring = new TutoringService(s3repo, s3uow, s3security, clock);
  const privateStorage = storage.privateFiles,
    privateInspector = new PrivateEvidenceInspector();
  const trust = new TrustService(s3repo, s3uow, s3security, clock, {
    inspect: (b, m) => privateInspector.inspect(b, m),
    put: (k, b, m) => privateStorage.putPrivate(k, b, m),
    get: (k) => privateStorage.getPrivate(k),
  });
  const notifications = new NotificationsService(s3repo, s3uow, s3security, clock);
  const administration = new AdministrationService(
    s3repo,
    s3uow,
    s3security,
    clock,
    new D1Reports(
      db,
      s3security,
      clock.now,
      {
        agreements: agreementsReportProjection,
        payments: paymentsReportProjection,
        tutoring: tutoringReportProjection,
        incidents: incidentsReportProjection,
        audit: auditReportProjection,
      },
      {
        refunds: refundReportQuery,
        usersStock: usersStockQuery,
        listingsStock: listingsStockQuery,
      },
    ),
    new XlsxExporter(),
  );
  for (const prefix of ['/api/v1/tutoring/reservations', '/api/v1/incidents', '/api/v1/admin']) {
    app.use(prefix, privateAuth);
    app.use(prefix + '/*', privateAuth);
  }
  app.use('/api/v1/admin/*', async (c, next) => {
    const a = c.get('actor');
    if (a.role !== 'ADMIN' || !a.mfa)
      throw new AppError(403, 'ADMIN_MFA_REQUIRED', 'Se requiere ADMIN y MFA');
    await next();
  });
  const wrap = (service: Slice3Operations): Slice3Operations => ({
    run: async (c: Call) => {
      if (c.actor && c.key && c.operation !== 'readAllOwnNotifications') {
        const hash = await operationSecurity.hash(
          canonical({ operation: c.operation, params: c.params, body: c.body }),
        );
        const replay = await s3uow.replay(c.actor, c.operation, c.key, hash);
        if (replay) return replay;
      }
      return service.run(c);
    },
  });
  app.use('/api/v1/incidents/:incidentId/evidence', async (c, next) => {
    if (c.req.method === 'POST') await users.limit('upload', c.get('actor').id, 3600, 30);
    await next();
  });
  mountTutoring(app, wrap(tutoring), (query, load) =>
    catalogCache.respondPublic(env.APP_ORIGIN, '/api/v1/tutoring/offers', query, load),
  );
  mountTrust(app, trust);
  mountNotifications(app, wrap(notifications));
  mountAdministration(app, wrap(administration));
  mountAgreements(app, agreements);
  mountPayments(app, payments, financialMedia);
  mountCatalog(app, catalog, (q) =>
    catalogCache.respond(env.APP_ORIGIN, q, () => catalog.search(q)),
  );
  mountMedia(app, media, users);
  return {
    app,
    tutoring,
    trust,
    notifications,
    administration,
    s3uow,
    users,
    catalog,
    media,
    mail,
    security,
    profiles,
    agreements,
    payments,
    financialMedia,
  };
}
