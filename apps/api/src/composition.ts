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
import {
  FinancialEvidenceInspector,
  R2EvidenceStorage,
} from './modules/payments/infrastructure/r2-evidence-storage';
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
import { R2ImageStorage, StructuralImageInspector } from './platform/media/r2-image-storage';
import { MediaService } from './platform/application/media-use-cases';
import {
  AuthEmailOutbox,
  type EmailSink,
} from './modules/notifications/infrastructure/auth-email-outbox';
import { mountUsers } from './modules/users/presentation/routes';
import { mountCatalog } from './modules/catalog/presentation/routes';
import { mountMedia } from './platform/http/media-routes';
export function createApplication(
  env: Bindings,
  options: { now?: () => number; cache?: PublicCache; emailSink?: EmailSink } = {},
) {
  const config = validateConfig(env),
    clock = { now: options.now ?? (() => Math.floor(Date.now() / 1000)) },
    db = env.DB.withSession('first-primary'),
    security = new WebCryptoSecurity(env);
  const auditWriter = new D1AuditWriter(db);
  const audit: AuditStatement = (id, actorId, action, entityType, entityId, createdAt) =>
    auditWriter.statement({ id, actorId, action, entityType, entityId, createdAt });
  const profiles = new D1UsersRepository(db, new D1ReputationReader(db), audit);
  const users = new UsersService(profiles, security, clock, config);
  const catalog = new CatalogService(new D1CatalogRepository(db, profiles, audit), clock, security);
  const media = new MediaService(
    new D1MediaRepository(db),
    new R2ImageStorage(env.MEDIA),
    new StructuralImageInspector(),
    security,
    clock,
  );
  const mail = new AuthEmailOutbox(db, security, env, clock.now, options.emailSink);
  const cache: PublicCache = options.cache ?? {
    async match(request) {
      return (await caches.open('unimarket-catalog')).match(request);
    },
    async put(request, response) {
      await (await caches.open('unimarket-catalog')).put(request, response);
    },
  };
  const catalogCache = new CatalogCache(db, cache);
  const agreementRepo = new D1AgreementsRepository(db),
    paymentRepo = new D1PaymentsRepository(db, security);
  const operationUow = new D1OperationUnitOfWork(
    db,
    [
      new D1AgreementMutations(db),
      new D1PaymentMutations(db),
      new D1OperationEvents(db, () => security.id()),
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
    new R2EvidenceStorage(env.MEDIA),
    new D1AgreementEvidenceGrants(db),
    new D1EvidenceReadAudit(db, () => security.id()),
    operationUow,
    operationSecurity,
    clock,
  );
  const app = new Hono<HttpEnv>();
  configureHttp(app, env.APP_ORIGIN);
  mountUsers(app, users, config.secure);
  const privateAuth = sessionMiddleware(users);
  for (const prefix of ['/api/v1/requests', '/api/v1/agreements', '/api/v1/payments']) {
    app.use(prefix, privateAuth);
    app.use(prefix + '/*', privateAuth);
  }
  app.use('/api/v1/payments/media', async (c, next) => {
    if (c.req.method === 'POST') await users.limit('upload', c.get('actor').id, 3600, 30);
    await next();
  });
  mountAgreements(app, agreements);
  mountPayments(app, payments, financialMedia);
  mountCatalog(app, catalog, (q) =>
    catalogCache.respond(env.APP_ORIGIN, q, () => catalog.search(q)),
  );
  mountMedia(app, media, users);
  return {
    app,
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
