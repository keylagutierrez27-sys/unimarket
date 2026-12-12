import { it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp, response, page } from './support';
import { slice3Api } from './slice3-support';
it('renders the audit allowlist without edit controls or raw metadata', async () => {
  slice3Api(
    (p) =>
      p.startsWith('/admin/audit?')
        ? response(
            page([
              {
                id: 'a',
                actorId: 'admin',
                action: 'S3.moderateListing',
                entityType: 'LISTING',
                entityId: 'listing',
                createdAt: '2026-12-11T10:00:00Z',
                reason: 'Moderación documentada',
                result: 'SUCCESS',
                metadata_json: 'private secret',
              },
            ]),
          )
        : undefined,
    true,
  );
  renderApp('/administracion?tab=audit');
  expect(await screen.findByText('Moderación documentada')).not.toBeNull();
  expect(screen.queryByText('private secret')).toBeNull();
  expect(screen.queryByRole('button', { name: /Editar|Borrar/ })).toBeNull();
});
