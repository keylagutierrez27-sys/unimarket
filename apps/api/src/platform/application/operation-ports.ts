import type { Actor } from '../domain/actor';
export type OperationAction =
  | 'CREATE_REQUEST'
  | 'DECIDE_REQUEST'
  | 'CREATE_AGREEMENT'
  | 'PROPOSE_VERSION'
  | 'ACCEPT_VERSION'
  | 'FULFILLMENT'
  | 'RECEIPT'
  | 'COMPLETE'
  | 'CANCEL'
  | 'DECIDE_CANCELLATION'
  | 'CREATE_DETAILS'
  | 'UPDATE_DETAILS'
  | 'DEACTIVATE_DETAILS'
  | 'REPORT_PAYMENT'
  | 'CONFIRM_PAYMENT'
  | 'OBSERVE_PAYMENT'
  | 'REPORT_REFUND'
  | 'CONFIRM_REFUND'
  | 'UPLOAD_MEDIA';
export interface OperationCommand {
  action: OperationAction;
  operationId: string;
  actor: Actor;
  key: string;
  hash: string;
  id: string;
  now: number;
  resourceType: string;
  agreementId?: string;
  requestId?: string;
  paymentId?: string;
  detailsId?: string;
  refundId?: string;
  cancellationId?: string;
  mediaId?: string;
  expectedVersion?: number;
  expectedRequestVersion?: number;
  expectedPaymentVersion?: number;
  expectedReportVersion?: number;
  targetVersion?: number;
  data: Record<string, unknown>;
}
export interface MutationResult {
  resource: { type: string; id: string };
  replayed: boolean;
  currentVersion: number;
}
export interface OperationUnitOfWork {
  execute(command: OperationCommand): Promise<MutationResult>;
  replay(
    actor: Actor,
    operation: OperationAction,
    key: string,
    hash: string,
  ): Promise<MutationResult | null>;
}
export interface OperationSecurity {
  id(): string;
  hash(value: string): Promise<string>;
}
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonical(v))
        .join(',') +
      '}'
    );
  return JSON.stringify(value) ?? 'null';
}
