import type { Hono } from 'hono';
import { z } from 'zod';
import {
  searchInput,
  ownSearchInput,
  listingInput,
  updateListingInput,
  statusInput,
} from '@unimarket/contracts/catalog';
import type { CatalogService } from '../application/catalog-service';
import type { SearchCriteria } from '../domain/search-criteria';
import type { HttpEnv } from '../../../platform/http/types';
import { jsonBody } from '../../../platform/http/middleware';
export function mountCatalog(
  app: Hono<HttpEnv>,
  catalog: CatalogService,
  respondPublic: (q: SearchCriteria) => Promise<Response>,
) {
  app.get('/api/v1/catalog', async (c) =>
    respondPublic(
      searchInput.parse(
        Object.fromEntries(
          Object.entries(c.req.query()).filter(([, value]) => value.trim() !== ''),
        ),
      ),
    ),
  );
  app.get('/api/v1/listings', async (c) =>
    respondPublic(
      searchInput.parse(
        Object.fromEntries(
          Object.entries(c.req.query()).filter(([, value]) => value.trim() !== ''),
        ),
      ),
    ),
  );
  app.get('/api/v1/listings/:listingId', async (c) =>
    c.json(await catalog.detail(z.string().uuid().parse(c.req.param('listingId')))),
  );
  app.get('/api/v1/categories', async (c) => {
    const q = z
      .object({ type: z.enum(['PRODUCT', 'SERVICE']).optional() })
      .strict()
      .parse(c.req.query());
    const items = (await catalog.categories(q.type)).map(({ slug: _, ...category }) => category);
    return c.json({ items });
  });
  app.get('/api/v1/me/listings', async (c) =>
    c.json(await catalog.ownPage(c.get('actor'), ownSearchInput.parse(c.req.query()))),
  );
  app.get('/api/v1/me/listings/:listingId', async (c) =>
    c.json(await catalog.own(c.get('actor'), z.string().uuid().parse(c.req.param('listingId')))),
  );
  app.post('/api/v1/me/listings', async (c) =>
    c.json(await catalog.create(c.get('actor'), listingInput.parse(await jsonBody(c))), 201),
  );
  app.patch('/api/v1/me/listings/:listingId', async (c) => {
    const { expectedVersion, ...content } = updateListingInput.parse(await jsonBody(c));
    return c.json(
      await catalog.update(
        c.get('actor'),
        z.string().uuid().parse(c.req.param('listingId')),
        expectedVersion,
        content,
      ),
    );
  });
  app.post('/api/v1/me/listings/:listingId/status', async (c) => {
    const b = statusInput.parse(await jsonBody(c));
    return c.json(
      await catalog.changeStatus(
        c.get('actor'),
        z.string().uuid().parse(c.req.param('listingId')),
        b.expectedVersion,
        b.status,
      ),
    );
  });
}
