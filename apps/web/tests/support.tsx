import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { SessionProvider } from '../src/app/session';
import { MailTokenProvider } from '../src/app/mail-token';
import { AppRouter } from '../src/app/router';
import type {
  PrivateUserDto,
  PublicUserDto,
  ListingDto,
  SessionDto,
} from '@unimarket/contracts/responses';
export const id = '10000000-0000-4000-8000-000000000001',
  listingId = '20000000-0000-4000-8000-000000000001',
  mediaId = '30000000-0000-4000-8000-000000000001';
export const user: PrivateUserDto = {
  id,
  email: 'alumno@unsch.edu.pe',
  displayName: 'Ana Estudiante',
  schoolId: 'esc-ing-sistemas',
  facultyId: 'fac-minas',
  bio: 'Una descripción',
  avatarMediaId: null,
  avatarUrl: null,
  emailVerified: true,
  enabled: true,
  role: 'STUDENT',
  version: 1,
};
export const publicUser: PublicUserDto = {
  id,
  displayName: user.displayName,
  school: { id: 'esc-ing-sistemas', name: 'Ingeniería de Sistemas', facultyId: 'fac-minas' },
  faculty: { id: 'fac-minas', name: 'Ingeniería de Minas, Geología y Civil' },
  bio: user.bio,
  avatarUrl: null,
  emailVerified: true,
  reputation: { average: null, count: 0 },
};
export const listing: ListingDto = {
  id: listingId,
  owner: publicUser,
  type: 'PRODUCT',
  title: 'Libro de álgebra',
  description: 'Un libro universitario en buen estado.',
  category: { id: 'cat-libros', name: 'Libros', listingType: 'PRODUCT' },
  currency: 'PEN',
  status: 'AVAILABLE',
  images: [{ mediaId, url: '/api/v1/media/' + mediaId, position: 0 }],
  createdAt: '2026-12-06T10:00:00Z',
  updatedAt: '2026-12-06T10:00:00Z',
  version: 1,
  pricingMode: 'FIXED',
  priceCents: 1500,
  condition: 'GOOD',
};
export const own = { listing, restricted: false, restrictionReason: null, imageIds: [mediaId] };
export const authenticated: SessionDto = {
  user,
  csrfToken: 'test-csrf-token',
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
};
export const anonymous: SessionDto = { user: null, csrfToken: null, expiresAt: null };
export const categories = [
  { id: 'cat-libros', name: 'Libros', listingType: 'PRODUCT' },
  { id: 'cat-tutorias', name: 'Tutorías', listingType: 'SERVICE' },
  { id: 'cat-programacion', name: 'Programación', listingType: 'SERVICE' },
  { id: 'cat-diseno', name: 'Diseño', listingType: 'SERVICE' },
  { id: 'cat-impresiones', name: 'Impresiones', listingType: 'SERVICE' },
];
export function page<T>(items: T[]) {
  return {
    items,
    pagination: { page: 1, pageSize: 20, total: items.length, totalPages: items.length ? 1 : 0 },
  };
}
export function response(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
export function failure(status: number, message: string) {
  return response({ error: { code: 'TEST_ERROR', message, requestId: 'test' } }, status);
}
export function mockApi(
  handler?: (path: string, options: RequestInit) => Response | Promise<Response> | undefined,
  session = anonymous,
) {
  const fetch = vi.fn(async (input: RequestInfo | URL, options: RequestInit = {}) => {
    const path = String(input).replace('/api/v1', '');
    const custom = handler?.(path, options);
    if (custom) return custom;
    if (path === '/auth/session') return response(session);
    if (path === '/categories') return response({ items: categories });
    if (path === '/faculties') return response({ items: [publicUser.faculty] });
    if (path.startsWith('/schools')) return response({ items: [publicUser.school] });
    if (path.startsWith('/catalog')) return response(page([listing]));
    if (path === '/me') return response(user);
    if (path.startsWith('/me/listings?')) return response(page([own]));
    if (path === '/me/listings/' + listingId) return response(own);
    if (path === '/listings/' + listingId) return response(listing);
    if (path === '/users/' + id) return response(publicUser);
    return failure(404, 'Recurso no encontrado');
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
export function renderApp(path = '/', token = '') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <MailTokenProvider initialToken={token}>
        <SessionProvider>
          <AppRouter />
        </SessionProvider>
      </MailTokenProvider>
    </MemoryRouter>,
  );
}
