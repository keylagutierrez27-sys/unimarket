import type {
  S2Agreement,
  S2Request,
  S2Version,
  S2PaymentDetails,
} from '@unimarket/contracts/agreements';
import { user, listingId, page, response, mockApi, authenticated } from './support';
export const agreement: S2Agreement = {
  id: '40000000-0000-4000-8000-000000000001',
  requestId: '50000000-0000-4000-8000-000000000001',
  listingId,
  listingTitle: 'Servicio de operación',
  listingType: 'SERVICE',
  serviceKind: 'PROGRAMMING',
  buyerId: user.id,
  sellerId: '60000000-0000-4000-8000-000000000001',
  status: 'PENDING_ACCEPTANCE',
  version: 1,
  currentVersionNumber: 1,
  amountCents: 1000,
  currency: 'PEN',
  dueAt: '2027-01-01T10:00:00Z',
  deliveryStatus: 'PENDING',
  fulfilledAt: null,
  receivedAt: null,
  payment: {
    id: '70000000-0000-4000-8000-000000000001',
    status: 'UNREPORTED',
    version: 1,
    currentReportVersion: 0,
    confirmedReportVersion: null,
    reportedAmountCents: null,
    confirmedAmountCents: null,
  },
  refund: { id: null, status: 'NONE', version: null, amountCents: null, confirmedAt: null },
  cancellation: null,
  allowedActions: [
    'CREATE_VERSION',
    'ACCEPT_VERSION',
    'CANCEL_UNILATERAL',
    'PROPOSE_MUTUAL_CANCELLATION',
  ],
  createdAt: '2026-12-08T10:00:00Z',
  updatedAt: '2026-12-08T10:00:00Z',
};
export const operationRequest: S2Request = {
  id: agreement.requestId,
  listingId,
  listingTitle: agreement.listingTitle,
  listingType: 'SERVICE',
  buyerId: agreement.buyerId,
  sellerId: agreement.sellerId,
  status: 'PENDING',
  version: 1,
  createdAt: agreement.createdAt,
  resolvedAt: null,
  agreementId: null,
  allowedActions: [],
};
export const version: S2Version = {
  versionNumber: 1,
  amountCents: 1000,
  currency: 'PEN',
  conditions: 'Entrega en la universidad.',
  dueAt: agreement.dueAt,
  createdBy: agreement.sellerId,
  createdAt: agreement.createdAt,
  acceptances: [],
};
export const details: S2PaymentDetails = {
  id: '80000000-0000-4000-8000-000000000001',
  method: 'YAPE',
  holderName: 'Titular de prueba',
  destination: '999888777',
  qrMediaId: null,
  active: true,
  version: 1,
  updatedAt: agreement.createdAt,
};
export function operationsApi(
  a: S2Agreement = agreement,
  handler?: (path: string, options: RequestInit) => Response | Promise<Response> | undefined,
) {
  return mockApi((p, o) => {
    const custom = handler?.(p, o);
    if (custom) return custom;
    if (p === '/agreements/' + a.id) return response(a);
    if (p === '/requests/' + a.requestId) return response(operationRequest);
    if (p === '/agreements/' + a.id + '/versions') return response({ items: [version] });
    if (p === '/agreements/' + a.id + '/payment')
      return response({ payment: a.payment, reports: [], refund: null });
    if (p.startsWith('/agreements/' + a.id + '/history')) return response(page([]));
    if (p === '/agreements/' + a.id + '/payment-details' || p === '/me/payment-details')
      return response({ items: [details] });
    if (p.startsWith('/requests?')) return response(page([operationRequest]));
    if (p.startsWith('/agreements?')) return response(page([a]));
    return undefined;
  }, authenticated);
}
