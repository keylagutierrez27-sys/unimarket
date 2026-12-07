import type { EvidencePurpose, PaymentStatus } from '../domain/payment';
export interface PaymentRecord {
  id: string;
  agreementId: string;
  receiverId: string;
  status: PaymentStatus;
  version: number;
  currentReportVersion: number;
  confirmedReportVersion: number | null;
  reportedAmountCents: number | null;
  confirmedAmountCents: number | null;
}
export interface DetailsRecord {
  id: string;
  ownerId: string;
  method: string;
  holderName: string;
  destination: string;
  qrMediaId: string | null;
  active: boolean;
  version: number;
  updatedAt: number;
}
export interface RefundRecord {
  id: string;
  paymentId: string;
  version: number;
  status: string;
  amountCents: number;
  reason: string;
  sourceReportVersion: number | null;
  sourcePaymentStatus: string | null;
  evidenceId: string | null;
  reportedBy: string;
  confirmedBy: string | null;
  createdAt: number;
  confirmedAt: number | null;
}
export interface FinancialMediaRecord {
  id: string;
  ownerId: string;
  objectKey: string;
  mime: string;
  size: number;
  state: string;
  purpose: EvidencePurpose;
  agreementId: string | null;
  detailsId: string | null;
  visibility: string;
}
export interface PaymentStatusReader {
  payment(agreementId: string): Promise<PaymentRecord | null>;
}
export interface PaymentsRepository extends PaymentStatusReader {
  paymentById(id: string): Promise<PaymentRecord | null>;
  details(id: string): Promise<DetailsRecord | null>;
  listDetails(owner: string, activeOnly?: boolean): Promise<DetailsRecord[]>;
  reports(paymentId: string): Promise<Record<string, unknown>[]>;
  refund(id: string): Promise<RefundRecord | null>;
  refundForPayment(id: string): Promise<RefundRecord | null>;
  media(id: string): Promise<FinancialMediaRecord | null>;
}
export interface AgreementEvidenceGrantReader {
  hasCurrentGrant(adminId: string, agreementId: string): Promise<boolean>;
}
export interface EvidenceInspector {
  inspect(
    bytes: Uint8Array,
    mime: string,
    purpose: EvidencePurpose,
  ): Promise<{ mime: string; hash: string }>;
}
export interface EvidenceStoragePort {
  putPrivate(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  getPrivate(key: string): Promise<{ bytes: Uint8Array; mime: string } | null>;
}
export interface SensitiveCipher {
  encrypt(value: string): Promise<string>;
  decrypt(value: string): Promise<string>;
}
