import { z } from 'zod';
export const tutoringSelection = z
  .object({
    availabilityId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    modality: z.enum(['IN_PERSON', 'ONLINE']),
    accessNotBefore: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict();
// Shapes shared by presentation and web, never imported by the domain core.
export const createRequest = z
  .object({
    listingId: z.string().uuid(),
    expectedPriceCents: z.number().int().min(1).max(100000000).optional(),
    tutoringSelection: tutoringSelection.omit({ accessNotBefore: true }).optional(),
  })
  .strict();
export const decideRequest = z
  .object({ expectedVersion: z.number().int().min(1), decision: z.enum(['CONTINUE', 'REJECT']) })
  .strict();
export const createAgreement = z
  .object({
    expectedRequestVersion: z.number().int().min(1),
    amountCents: z.number().int().min(1).max(100000000),
    conditions: z.string().min(10).max(5000),
    dueAt: z.string().datetime({ offset: true }),
    tutoringTerms: tutoringSelection.optional(),
  })
  .strict();
export const proposeVersion = z
  .object({
    expectedVersion: z.number().int().min(1),
    amountCents: z.number().int().min(1).max(100000000),
    conditions: z.string().min(10).max(5000),
    dueAt: z.string().datetime({ offset: true }),
    tutoringTerms: tutoringSelection.optional(),
  })
  .strict();
export const acceptVersion = z
  .object({ expectedVersion: z.number().int().min(1), versionNumber: z.number().int().min(1) })
  .strict();
export const versionCommand = z.object({ expectedVersion: z.number().int().min(1) }).strict();
export const cancelAgreement = z
  .object({
    expectedVersion: z.number().int().min(1),
    mode: z.enum(['UNILATERAL', 'MUTUAL']),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export const decideCancellation = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedCancellationVersion: z.number().int().min(1),
    decision: z.enum(['ACCEPT', 'REJECT']),
  })
  .strict();
export const createPaymentDetails = z
  .object({
    method: z.enum(['YAPE', 'PLIN', 'TRANSFER']),
    holderName: z.string().min(2).max(120),
    destination: z.string().min(3).max(160),
    qrMediaId: z.string().uuid().nullable(),
  })
  .strict();
export const updatePaymentDetails = z
  .object({
    expectedVersion: z.number().int().min(1),
    method: z.enum(['YAPE', 'PLIN', 'TRANSFER']),
    holderName: z.string().min(2).max(120),
    destination: z.string().min(3).max(160),
    qrMediaId: z.string().uuid().nullable(),
  })
  .strict();
export const reportPayment = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedPaymentVersion: z.number().int().min(1),
    expectedReportVersion: z.number().int().min(0),
    paymentDetailsId: z.string().uuid(),
    expectedDetailsVersion: z.number().int().min(1),
    amountCents: z.number().int().min(1).max(100000000),
    paidAt: z.string().datetime({ offset: true }),
    reference: z.string().min(0).max(160).optional(),
    evidenceId: z.string().uuid(),
    clarification: z.string().min(1).max(1000).optional(),
  })
  .strict();
export const reviewPayment = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedPaymentVersion: z.number().int().min(1),
    expectedReportVersion: z.number().int().min(1),
  })
  .strict();
export const observePayment = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedPaymentVersion: z.number().int().min(1),
    expectedReportVersion: z.number().int().min(1),
    reason: z.string().min(1).max(1000),
  })
  .strict();
export const reportRefund = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedPaymentVersion: z.number().int().min(1),
    amountCents: z.number().int().min(1).max(100000000),
    reason: z.string().min(1).max(1000),
    evidenceId: z.string().uuid(),
  })
  .strict();
export const confirmRefund = z
  .object({
    expectedVersion: z.number().int().min(1),
    expectedRefundVersion: z.number().int().min(1),
  })
  .strict();
export const listQuery = z
  .object({
    role: z.enum(['buyer', 'seller']).optional(),
    status: z.string().max(30).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type S2Error = { error: { code: string; message: string; requestId: string; fields?: {} } };
export type S2MutationResult = {
  resource: {
    type: 'REQUEST' | 'AGREEMENT' | 'CANCELLATION' | 'PAYMENT_DETAILS' | 'PAYMENT' | 'REFUND';
    id: string;
  };
  replayed: boolean;
  currentVersion: number;
};
export type S2Pagination = { page: number; pageSize: number; total: number; totalPages: number };
export type S2Request = {
  tutoringSelection?: S2TutoringSelection | null;
  id: string;
  listingId: string;
  listingTitle: string;
  listingType?: 'PRODUCT' | 'SERVICE';
  serviceKind?: string | null;
  buyerId: string;
  sellerId: string;
  status: 'PENDING' | 'CONTINUE' | 'REJECTED';
  version: number;
  createdAt: string;
  resolvedAt: string | null;
  productAmountCents?: number | null;
  productConditions?: string | null;
  productDueAt?: string | null;
  agreementId: string | null;
  allowedActions: (
    | 'DECIDE_REQUEST'
    | 'CREATE_AGREEMENT'
    | 'CREATE_VERSION'
    | 'ACCEPT_VERSION'
    | 'REPORT_PAYMENT'
    | 'CLARIFY_PAYMENT'
    | 'CONFIRM_PAYMENT'
    | 'OBSERVE_PAYMENT'
    | 'REPORT_FULFILLMENT'
    | 'CONFIRM_RECEIPT'
    | 'COMPLETE'
    | 'CANCEL_UNILATERAL'
    | 'PROPOSE_MUTUAL_CANCELLATION'
    | 'DECIDE_MUTUAL_CANCELLATION'
    | 'REPORT_REFUND'
    | 'CONFIRM_REFUND'
  )[];
};
export type S2PaymentSummary = {
  id: string;
  status: 'UNREPORTED' | 'REPORTED' | 'OBSERVED' | 'CONFIRMED';
  version: number;
  currentReportVersion: number;
  confirmedReportVersion: number | null;
  reportedAmountCents: number | null;
  confirmedAmountCents: number | null;
};
export type S2RefundSummary = {
  id: string | null;
  status: 'NONE' | 'REPORTED' | 'REFUNDED' | 'DISPUTED';
  version: number | null;
  amountCents: number | null;
  confirmedAt: string | null;
};
export type S2Cancellation = {
  id: string;
  mode: 'UNILATERAL' | 'MUTUAL' | null;
  status: 'REQUESTED' | 'ACCEPTED' | 'REJECTED';
  version: number;
  requestedBy: string;
  reason: string;
  createdAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  agreementVersionNumber: number | null;
  agreementLockSnapshot: number | null;
  paymentLockSnapshot: number | null;
  sourceReportVersion: number | null;
  sourceAmountCents: number | null;
};
export type S2Agreement = {
  canReview?: boolean;
  tutoringTerms?: S2TutoringTerms | null;
  id: string;
  requestId: string;
  listingId: string;
  listingTitle: string;
  listingType?: 'PRODUCT' | 'SERVICE';
  serviceKind?: string | null;
  buyerId: string;
  sellerId: string;
  status: 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'CANCELLED' | 'COMPLETED';
  version: number;
  currentVersionNumber: number;
  amountCents: number;
  currency: 'PEN';
  dueAt: string;
  deliveryStatus: 'PENDING' | 'FULFILLMENT_REPORTED' | 'RECEIPT_CONFIRMED';
  fulfilledAt: string | null;
  receivedAt: string | null;
  payment: S2PaymentSummary;
  refund: S2RefundSummary;
  cancellation: S2Cancellation | null;
  allowedActions: (
    | 'DECIDE_REQUEST'
    | 'CREATE_AGREEMENT'
    | 'CREATE_VERSION'
    | 'ACCEPT_VERSION'
    | 'REPORT_PAYMENT'
    | 'CLARIFY_PAYMENT'
    | 'CONFIRM_PAYMENT'
    | 'OBSERVE_PAYMENT'
    | 'REPORT_FULFILLMENT'
    | 'CONFIRM_RECEIPT'
    | 'COMPLETE'
    | 'CANCEL_UNILATERAL'
    | 'PROPOSE_MUTUAL_CANCELLATION'
    | 'DECIDE_MUTUAL_CANCELLATION'
    | 'REPORT_REFUND'
    | 'CONFIRM_REFUND'
  )[];
  createdAt: string;
  updatedAt: string;
};
export type S2Version = {
  tutoringTerms?: S2TutoringTerms | null;
  versionNumber: number;
  amountCents: number;
  currency: 'PEN';
  conditions: string;
  dueAt: string;
  createdBy: string;
  createdAt: string;
  acceptances: { userId: string; acceptedAt: string }[];
};
export type S2VersionList = { items: S2Version[] };
export type S2PaymentDetails = {
  id: string;
  method: 'YAPE' | 'PLIN' | 'TRANSFER';
  holderName: string;
  destination: string;
  qrMediaId: string | null;
  active: boolean;
  version: number;
  updatedAt: string;
};
export type S2PaymentDetailsList = { items: S2PaymentDetails[] };
export type S2InstructionsSnapshot = {
  method: 'YAPE' | 'PLIN' | 'TRANSFER';
  holderName: string;
  destination: string;
  qrMediaId: string | null;
};
export type S2PaymentReport = {
  reportVersion: number;
  reporterId: string;
  amountCents: number;
  amountMismatch: boolean;
  method: 'YAPE' | 'PLIN' | 'TRANSFER';
  paidAt: string;
  reference: string | null;
  evidenceId: string;
  clarification: string | null;
  createdAt: string;
  detailsSnapshot: S2InstructionsSnapshot | null;
  legacySnapshotUnavailable: boolean;
};
export type S2Refund = {
  id: string;
  paymentId: string;
  version: number;
  status: 'REPORTED' | 'REFUNDED' | 'DISPUTED';
  amountCents: number;
  reason: string;
  sourceReportVersion: number | null;
  sourcePaymentStatus: 'REPORTED' | 'CONFIRMED' | null;
  evidenceId: string | null;
  reportedBy: string;
  confirmedBy: string | null;
  createdAt: string;
  confirmedAt: string | null;
  legacyEvidenceUnavailable: boolean;
  legacySourceUnavailable: boolean;
};
export type S2PaymentDetail = {
  payment: S2PaymentSummary;
  reports: S2PaymentReport[];
  refund: S2Refund | null;
};
export type S2HistoryItem = {
  id: string;
  action: string;
  actorId: string;
  entityId: string;
  createdAt: string;
  reason: string | null;
  versionNumber: number | null;
};
export type S2RequestPage = { items: S2Request[]; pagination: S2Pagination };
export type S2AgreementPage = { items: S2Agreement[]; pagination: S2Pagination };
export type S2HistoryPage = { items: S2HistoryItem[]; pagination: S2Pagination };
export type S2FinancialMedia = {
  mediaId: string;
  purpose: 'PAYMENT_PROOF' | 'REFUND_PROOF' | 'PAYMENT_QR';
  visibility: 'PRIVATE';
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  sizeBytes: number;
  state: 'STAGED' | 'CLAIMED' | 'ABANDONED';
  previewUrl: string;
};

export type S2TutoringSelection = z.infer<typeof tutoringSelection>;
export type S2TutoringTerms = S2TutoringSelection & { durationMinutes: number };
