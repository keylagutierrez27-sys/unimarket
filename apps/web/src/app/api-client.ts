import type { ErrorEnvelope } from '@unimarket/contracts/errors';
export class ApiError extends Error {
  constructor(
    public status: number,
    public details: ErrorEnvelope['error'],
  ) {
    super(details.message);
  }
}
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  csrfToken?: string,
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Ruta API inválida');
  const headers = new Headers(options.headers);
  if (csrfToken) headers.set('X-CSRF-Token', csrfToken);
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json');
  const response = await fetch('/api/v1' + path, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ErrorEnvelope | null;
    throw new ApiError(
      response.status,
      body?.error ?? {
        code: 'UNAVAILABLE',
        message: 'No se pudo conectar con UniMarket. Intenta de nuevo.',
        requestId: '',
      },
    );
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}
