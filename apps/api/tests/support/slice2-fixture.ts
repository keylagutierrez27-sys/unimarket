import { fixture, upload } from './fixture';
import type {
  S2Agreement,
  S2MutationResult,
  S2FinancialMedia,
} from '@unimarket/contracts/agreements';
export async function slice2Fixture(
  type: 'PRODUCT' | 'SERVICE' = 'SERVICE',
  kind: 'PROGRAMMING' | 'TUTORING' = 'PROGRAMMING',
) {
  const f = await fixture(),
    seller = await f.student('seller@unsch.edu.pe'),
    buyer = await f.student('buyer@unsch.edu.pe');
  const call = async (
    path: string,
    auth: { cookie: string; csrf: string },
    body?: unknown,
    key = crypto.randomUUID(),
    method = 'POST',
  ) => {
    const headers = new Headers({
      Origin: f.bindings.APP_ORIGIN,
      Cookie: auth.cookie,
      'X-CSRF-Token': auth.csrf,
      'Idempotency-Key': key,
    });
    let data: BodyInit | undefined;
    if (body instanceof FormData) data = body;
    else if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
      data = JSON.stringify(body);
    }
    return f.app.fetch(
      new Request(f.bindings.APP_ORIGIN + '/api/v1' + path, { method, headers, body: data }),
      f.bindings,
    );
  };
  async function json<T>(response: Response, status = 200): Promise<T> {
    if (response.status !== status) {
      const error = (await response.json()) as { error?: { code?: string } };
      throw new Error(
        `Expected ${status}, got ${response.status}: ${error.error?.code ?? 'unknown'}`,
      );
    }
    return (await response.json()) as T;
  }
  const image = await upload(f, seller);
  const created = await json<{ listing: { id: string } }>(
    await f.request(
      '/me/listings',
      'POST',
      {
        type,
        title: 'Libro para operaciones',
        description: 'Libro universitario en buen estado.',
        categoryId:
          type === 'PRODUCT'
            ? 'cat-libros'
            : kind === 'TUTORING'
              ? 'cat-tutorias'
              : 'cat-programacion',
        pricingMode: 'FIXED',
        priceCents: 1000,
        ...(type === 'PRODUCT' ? { condition: 'GOOD' } : { serviceKind: kind, modality: 'ONLINE' }),
        imageIds: type === 'PRODUCT' ? [image] : [],
      },
      seller,
    ),
    201,
  );
  const listingId = created.listing.id;
  const request = await json<S2MutationResult>(await call('/requests', buyer, { listingId }), 201);
  await json(
    await call('/requests/' + request.resource.id + '/decision', seller, {
      expectedVersion: 1,
      decision: 'CONTINUE',
    }),
  );
  const agreement =
    type === 'PRODUCT'
      ? {
          resource: {
            id: (
              (await (
                await f.request('/requests/' + request.resource.id, 'GET', undefined, buyer)
              ).json()) as { agreementId: string }
            ).agreementId,
          },
        }
      : await json<S2MutationResult>(
          await call('/requests/' + request.resource.id + '/agreements', seller, {
            expectedRequestVersion: 2,
            amountCents: 1000,
            conditions: 'Entrega del libro en la universidad.',
            dueAt: new Date((f.now() + 86400) * 1000).toISOString(),
          }),
          201,
        );
  const agreementId = agreement.resource.id;
  async function callGet(path: string, auth: { cookie: string; csrf: string }) {
    return f.request(path, 'GET', undefined, auth);
  }
  // Resolve response promises centrally, keeping diagnostics free of private payloads.
  const get = async () => json<S2Agreement>(await callGet('/agreements/' + agreementId, buyer));
  const accept = async () => {
    let a = await get();
    if (a.status === 'ACCEPTED') return a;
    await json(
      await call('/agreements/' + agreementId + '/acceptances', buyer, {
        expectedVersion: a.version,
        versionNumber: a.currentVersionNumber,
      }),
    );
    a = await get();
    await json(
      await call('/agreements/' + agreementId + '/acceptances', seller, {
        expectedVersion: a.version,
        versionNumber: a.currentVersionNumber,
      }),
    );
    return get();
  };
  const details = async (qrMediaId: string | null = null) =>
    json<S2MutationResult>(
      await call('/me/payment-details', seller, {
        method: 'YAPE',
        holderName: 'Vendedor de prueba',
        destination: '999888777',
        qrMediaId,
      }),
      201,
    );
  const stage = async (
    auth: typeof buyer,
    purpose: 'PAYMENT_PROOF' | 'REFUND_PROOF' | 'PAYMENT_QR',
    bytes: Uint8Array,
    mime = 'image/png',
  ) => {
    const form = new FormData();
    form.set('purpose', purpose);
    if (purpose !== 'PAYMENT_QR') form.set('agreementId', agreementId);
    form.set(
      'file',
      new File([new Uint8Array(bytes)], mime === 'application/pdf' ? 'prueba.pdf' : 'prueba.jfif', {
        type: mime,
      }),
    );
    return json<S2FinancialMedia>(await call('/payments/media', auth, form), 201);
  };
  return {
    ...f,
    seller,
    buyer,
    listingId,
    requestId: request.resource.id,
    agreementId,
    call,
    json,
    get,
    accept,
    details,
    stage,
  };
}
