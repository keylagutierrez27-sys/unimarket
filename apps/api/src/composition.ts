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
  const app = new Hono<HttpEnv>();
  configureHttp(app, env.APP_ORIGIN);
  mountUsers(app, users, config.secure);
  mountCatalog(app, catalog, (q) =>
    catalogCache.respond(env.APP_ORIGIN, q, () => catalog.search(q)),
  );
  mountMedia(app, media, users);
  return { app, users, catalog, media, mail, security, profiles };
}
