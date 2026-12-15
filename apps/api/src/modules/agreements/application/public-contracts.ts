import type { Actor } from '../../../platform/domain/actor';
export interface RequestRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  listingType: 'PRODUCT' | 'SERVICE';
  serviceKind: string | null;
  buyerId: string;
  sellerId: string;
  status: string;
  version: number;
  createdAt: number;
  resolvedAt: number | null;
  productAmountCents: number | null;
  productConditions: string | null;
  productDueAt: number | null;
  agreementId: string | null;
}
export interface AgreementContext {
  id: string;
  requestId: string;
  listingId: string;
  listingTitle: string;
  listingType: 'PRODUCT' | 'SERVICE';
  serviceKind: string | null;
  buyerId: string;
  sellerId: string;
  status: string;
  version: number;
  currentVersionNumber: number;
  amountCents: number;
  conditions: string;
  dueAt: number;
  fulfilledAt: number | null;
  receivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}
export interface ListingReader {
  available(
    id: string,
  ): Promise<{
    id: string;
    ownerId: string;
    title: string;
    type: 'PRODUCT' | 'SERVICE';
    priceCents: number | null;
  } | null>;
}
export interface AgreementReader {
  context(id: string): Promise<AgreementContext | null>;
  authorize(actor: Actor, id: string): Promise<AgreementContext>;
}
export interface CancellationRecord {
  id: string;
  agreementId: string;
  mode: string | null;
  status: string;
  version: number;
  requestedBy: string;
  reason: string;
  createdAt: number;
  resolvedBy: string | null;
  resolvedAt: number | null;
  productAmountCents: number | null;
  productConditions: string | null;
  productDueAt: number | null;
  agreementVersionNumber: number | null;
  agreementLockSnapshot: number | null;
  paymentLockSnapshot: number | null;
  sourceReportVersion: number | null;
  sourceAmountCents: number | null;
  sourcePaymentStatus: string | null;
}
export interface AgreementsRepository extends AgreementReader {
  request(id: string): Promise<RequestRecord | null>;
  requests(actor: string, query: ListQuery): Promise<Page<Record<string, unknown>>>;
  agreements(actor: string, query: ListQuery): Promise<Page<Record<string, unknown>>>;
  versions(id: string): Promise<
    {
      versionNumber: number;
      amountCents: number;
      currency: string;
      conditions: string;
      dueAt: string;
      createdBy: string;
      createdAt: string;
      acceptances: { userId: string; acceptedAt: string }[];
    }[]
  >;
  cancellation(id: string): Promise<CancellationRecord | null>;
  latestCancellation(id: string): Promise<CancellationRecord | null>;
  history(id: string, query: ListQuery): Promise<Page<Record<string, unknown>>>;
}
export interface ListQuery {
  role?: 'buyer' | 'seller';
  status?: string;
  page: number;
  pageSize: number;
}
export interface Page<T> {
  items: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}
