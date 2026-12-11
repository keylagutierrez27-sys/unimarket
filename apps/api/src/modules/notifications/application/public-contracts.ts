export interface BusinessEvent {
  id: string;
  type: string;
  aggregateType: string;
  aggregateId: string;
  actorId: string;
  recipients: string[];
  targetPath: string;
  now: number;
}
export interface EmailEnvelope {
  kind: 'BUSINESS_NOTIFICATION';
  to: string;
  targetPath: string;
  eventType: string;
}
