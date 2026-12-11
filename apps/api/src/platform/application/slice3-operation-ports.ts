import type { Actor } from '../domain/actor';
export type Row = Record<string, string | number | null>;
export type Input = Record<string, unknown>;
export interface Lock {
  kind: string;
  id: string;
  version: number;
}
export const slice3MutationOperations = [
  'upsertTutoringOffer',
  'createAvailability',
  'updateAvailability',
  'deactivateAvailability',
  'createAcceptedAgreementReservation',
  'confirmPaidReservation',
  'setSessionAccess',
  'proposeReschedule',
  'decideReschedule',
  'submitCompletedAgreementReview',
  'createIncident',
  'attachPrivateIncidentEvidence',
  'assignIncidentReviewer',
  'revokeIncidentReviewer',
  'startIncidentReview',
  'resolveIncident',
  'readOwnNotification',
  'readAllOwnNotifications',
  'moderateListing',
  'moderateStudentAccount',
  'createCategory',
  'updateCategory',
  'deactivateCategory',
  'retryFailedEmailTask',
] as const;
export type Slice3MutationOperation = (typeof slice3MutationOperations)[number];
export type Slice3Operation =
  | 'listTutoringOffers'
  | 'getTutoringOffer'
  | 'upsertTutoringOffer'
  | 'listPublicFreeAvailability'
  | 'listOwnAvailability'
  | 'createAvailability'
  | 'updateAvailability'
  | 'deactivateAvailability'
  | 'createAcceptedAgreementReservation'
  | 'listOwnReservations'
  | 'getOwnReservation'
  | 'confirmPaidReservation'
  | 'getPaidSessionAccess'
  | 'setSessionAccess'
  | 'listReschedules'
  | 'proposeReschedule'
  | 'decideReschedule'
  | 'listPublicReviews'
  | 'submitCompletedAgreementReview'
  | 'listOwnIncidents'
  | 'createIncident'
  | 'getAuthorizedIncident'
  | 'attachPrivateIncidentEvidence'
  | 'getPrivateIncidentEvidence'
  | 'listAdminIncidentMetadata'
  | 'getAssignedAdminIncident'
  | 'assignIncidentReviewer'
  | 'revokeIncidentReviewer'
  | 'startIncidentReview'
  | 'listIncidentResolutions'
  | 'resolveIncident'
  | 'listOwnNotifications'
  | 'getUnreadCount'
  | 'readOwnNotification'
  | 'readAllOwnNotifications'
  | 'listModerationListings'
  | 'moderateListing'
  | 'listModerationUsers'
  | 'moderateStudentAccount'
  | 'listAdminCategories'
  | 'createCategory'
  | 'updateCategory'
  | 'deactivateCategory'
  | 'listAuditEntries'
  | 'getOperationalDashboard'
  | 'exportOperationalXlsx'
  | 'listEmailTaskMetadata'
  | 'retryFailedEmailTask';
interface S3CommandBase {
  operationId: string;
  actor: Actor;
  key: string;
  hash: string;
  id: string;
  resourceType: string;
  now: number;
  admin: boolean;
  locks: Lock[];
  recipients: string[];
  targetPath: string;
}
export type S3Command = S3CommandBase &
  { [K in Slice3MutationOperation]: { operation: K; data: Input } }[Slice3MutationOperation];

export interface S3Result {
  resource: { type: string; id: string };
  replayed: boolean;
  currentVersion: number;
}
export interface Slice3UnitOfWork {
  execute(c: S3Command): Promise<S3Result>;
  replay(actor: Actor, operation: string, key: string, hash: string): Promise<S3Result | null>;
}
export interface Slice3Repository {
  get(kind: string, id: string): Promise<Row | null>;
  list(
    view: string,
    actor: Actor | null,
    params: Record<string, string>,
    query: Input,
  ): Promise<unknown>;
}
export interface S3Security {
  id(): string;
  hash(s: string): Promise<string>;
  encrypt(s: string): Promise<string>;
  decrypt(s: string): Promise<string>;
}
export interface Call {
  operation: Slice3Operation;
  actor: Actor | null;
  params: Record<string, string>;
  query: Input;
  body: Input;
  key: string;
}
export interface Slice3Operations {
  run(c: Call): Promise<unknown>;
}
export const string = (r: Input, k: string) => String(r[k] ?? '');
export const num = (r: Input, k: string) => Number(r[k] ?? 0);
export const epoch = (r: Input, k: string) => Math.floor(new Date(string(r, k)).getTime() / 1000);
export interface PrivateEvidencePort {
  inspect(bytes: Uint8Array, mime: string): Promise<{ mime: string; hash: string }>;
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(key: string): Promise<{ bytes: Uint8Array; mime: string } | null>;
}
